import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/security';
import { syncAllFeeds } from '@/lib/sync';

export async function POST(request: NextRequest) {
  const authError = requireAdminApi(request, { allowCron: true });
  if (authError) return authError;

  const ip = getClientIp(request);
  const rate = checkRateLimit(`sync:${ip}`, 3, 60 * 1000); // max 3 syncs per minute
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `同期リクエストが集中しています。${rate.retryAfterSec}秒後に再試行してください。` },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
    );
  }

  let officialId: string | undefined;
  try {
    const body = (await request.json()) as { officialId?: unknown };
    if (typeof body.officialId === 'string' && body.officialId.trim()) {
      officialId = body.officialId.trim().slice(0, 64);
    }
  } catch {
    // Empty body means sync all feeds
  }

  const report = await syncAllFeeds(officialId);
  return NextResponse.json(report);
}
