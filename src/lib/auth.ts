import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { assertSameOrigin } from './security';

export const SESSION_COOKIE_NAME = 'wakayama_admin_session';
const SESSION_TTL_SEC = 60 * 60 * 12; // 12 hours

function getAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function getSessionSecret(): string {
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const pw = getAdminPassword();
  if (!pw) return '';
  return crypto.createHash('sha256').update(`wakayama-session:${pw}`).digest('hex');
}

export function isAdminAuthConfigured(): boolean {
  return getAdminPassword().length >= 8;
}

function safeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminPassword();
  if (!expected || expected.length < 8) return false;
  return safeEqualString(candidate, expected);
}

export function createSessionToken(): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error('ADMIN_PASSWORD is not configured');
  }
  const payload = {
    role: 'admin',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const secret = getSessionSecret();
  if (!secret) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  if (!safeEqualString(sig, expectedSig)) return false;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    if (payload.role !== 'admin') return false;
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function isServerRequestAuthenticated(): Promise<boolean> {
  if (!isAdminAuthConfigured()) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function isApiRequestAuthenticated(request: NextRequest): boolean {
  if (!isAdminAuthConfigured()) return false;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function isCronRequestAuthenticated(request: NextRequest): boolean {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (!cronSecret || cronSecret.length < 16) return false;
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice(7).trim();
  return safeEqualString(token, cronSecret);
}

export function requireAdminApi(
  request: NextRequest,
  options?: { allowCron?: boolean }
): NextResponse | null {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: '不正なリクエスト元（CSRF検証エラー）です' }, { status: 403 });
  }

  if (options?.allowCron && isCronRequestAuthenticated(request)) {
    return null;
  }

  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      { error: '管理パスワード（ADMIN_PASSWORD）が未設定のため書き込み操作は無効化されています' },
      { status: 503 }
    );
  }

  if (!isApiRequestAuthenticated(request)) {
    return NextResponse.json({ error: '管理者認証が必要です' }, { status: 401 });
  }

  return null;
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}
