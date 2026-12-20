import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json(
      { error: '不正なリクエスト元（CSRF検証エラー）です' },
      { status: 403 }
    );
  }
  const response = NextResponse.json({ authenticated: false });
  clearSessionCookie(response);
  return response;
}
