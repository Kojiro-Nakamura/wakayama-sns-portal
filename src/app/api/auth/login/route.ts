import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionToken,
  isAdminAuthConfigured,
  setSessionCookie,
  verifyAdminPassword,
} from '@/lib/auth';
import { assertSameOrigin, checkRateLimit, getClientIp } from '@/lib/security';

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json(
      { error: '不正なリクエスト元（CSRF検証エラー）です' },
      { status: 403 }
    );
  }

  if (!isAdminAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          '管理パスワード（ADMIN_PASSWORD・8文字以上）が環境変数に設定されていません。',
      },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000); // 10 attempts / 15 min
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `試行回数が上限に達しました。${rate.retryAfterSec}秒後に再試行してください。`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSec) },
      }
    );
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: '不正なリクエスト形式です' }, { status: 400 });
  }

  if (typeof body.password !== 'string' || !verifyAdminPassword(body.password)) {
    return NextResponse.json(
      { error: 'パスワードが正しくありません' },
      { status: 401 }
    );
  }

  const token = createSessionToken();
  const response = NextResponse.json({ authenticated: true });
  setSessionCookie(response, token);
  return response;
}
