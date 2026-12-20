import dns from 'dns/promises';
import net from 'net';
import type { NextRequest } from 'next/server';

const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 3;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2MB
const DEFAULT_TIMEOUT_MS = 10_000;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  return parsed.toString();
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inIpv4Cidr(ipInt: number, base: string, prefix: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  if (net.isIPv4(normalized)) {
    const num = ipv4ToInt(normalized);
    if (num === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ['0.0.0.0', 8],          // "This" network
      ['10.0.0.0', 8],         // Private-Use (RFC 1918)
      ['100.64.0.0', 10],      // Shared Address Space / CGNAT
      ['127.0.0.0', 8],        // Loopback
      ['169.254.0.0', 16],     // Link-Local / Cloud Metadata
      ['172.16.0.0', 12],      // Private-Use (RFC 1918)
      ['192.0.0.0', 24],       // IETF Protocol Assignments
      ['192.0.2.0', 24],       // TEST-NET-1
      ['192.168.0.0', 16],     // Private-Use (RFC 1918)
      ['198.18.0.0', 15],      // Benchmarking
      ['198.51.100.0', 24],    // TEST-NET-2
      ['203.0.113.0', 24],     // TEST-NET-3
      ['224.0.0.0', 4],        // Multicast
      ['240.0.0.0', 4],        // Reserved / Broadcast
    ];
    return blockedRanges.some(([base, prefix]) => inIpv4Cidr(num, base, prefix));
  }

  if (net.isIPv6(normalized)) {
    if (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb') ||
      normalized.startsWith('ff') ||
      normalized.startsWith('2001:db8:')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export async function assertSafeExternalUrl(raw: string): Promise<URL> {
  const sanitized = sanitizeHttpUrl(raw);
  if (!sanitized) {
    throw new Error('許可されていないURL形式です（http/httpsのみ許可）');
  }
  const parsed = new URL(sanitized);
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');

  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new Error('内部ネットワークまたはローカルホストへのURLは許可されていません');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('プライベートIPまたは予約済みIPへのアクセスは許可されていません');
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('ホスト名の名前解決に失敗しました');
  }

  if (!addresses.length) {
    throw new Error('ホスト名のIPアドレスを取得できませんでした');
  }

  for (const record of addresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('プライベートIPに解決されるURLは許可されていません');
    }
  }

  return parsed;
}

export async function safeFetchText(
  initialUrl: string,
  options?: { timeoutMs?: number; maxBytes?: number }
): Promise<string> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;

  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'WakayamaCivicFeedBot/1.0',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error('リダイレクト先が指定されていません');
        }
        if (hop === MAX_REDIRECTS) {
          throw new Error('リダイレクト回数が上限を超えました');
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTPステータス ${res.status}`);
      }

      const contentLength = res.headers.get('content-length');
      if (contentLength && Number(contentLength) > maxBytes) {
        throw new Error('レスポンスサイズが上限を超えています');
      }

      const reader = res.body?.getReader();
      if (!reader) {
        return await res.text();
      }

      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          if (received > maxBytes) {
            await reader.cancel();
            throw new Error('レスポンスサイズが上限（2MB）を超えました');
          }
          chunks.push(value);
        }
      }

      const combined = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return new TextDecoder('utf-8').decode(combined);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('フィード取得に失敗しました');
}

export function assertSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) {
    // Non-browser / server-to-server clients (e.g. curl/cron) may omit Origin
    return true;
  }
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!host) return false;

  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateBuckets.get(key) || []).filter((t) => t > cutoff);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateBuckets.set(key, timestamps);

  // Prevent unbounded memory growth
  if (rateBuckets.size > 2000) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.every((t) => t <= cutoff)) {
        rateBuckets.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}
