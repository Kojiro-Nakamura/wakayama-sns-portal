import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/auth';
import { deletePost } from '@/lib/store';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminApi(request);
  if (authError) return authError;

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: '不正なIDです' }, { status: 400 });
  }

  const ok = await deletePost(id);
  if (!ok) {
    return NextResponse.json({ error: '投稿が見つかりません' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
