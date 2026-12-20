import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/auth';
import { sanitizeHttpUrl } from '@/lib/security';
import { addPost, getOfficials, getPosts } from '@/lib/store';
import type { PlatformType, PostItem } from '@/types/portal';

const VALID_PLATFORMS: PlatformType[] = ['instagram', 'facebook', 'x', 'youtube', 'web'];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const role = searchParams.get('role') || 'all';
  const area = searchParams.get('area') || 'all';
  const platform = searchParams.get('platform') || 'all';
  const authorId = (searchParams.get('authorId') || '').slice(0, 64);
  const q = (searchParams.get('q') || '').trim().slice(0, 100).toLowerCase();

  const [posts, officials] = await Promise.all([getPosts(), getOfficials()]);
  const byId = new Map(officials.map((o) => [o.id, o]));

  const filtered = posts.filter((post) => {
    const author = byId.get(post.authorId);
    if (!author) return false;
    if (authorId && post.authorId !== authorId) return false;
    if (role !== 'all' && author.role !== role) return false;
    if (area !== 'all' && author.area !== area) return false;
    if (platform !== 'all' && post.platform !== platform) return false;
    if (q) {
      const hay = [
        author.name,
        author.kana,
        author.roleLabel,
        author.municipality,
        author.area,
        author.party,
        post.title || '',
        post.text,
        ...post.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({ posts: filtered, total: posts.length });
}

export async function POST(request: NextRequest) {
  const authError = requireAdminApi(request);
  if (authError) return authError;

  let body: {
    authorId?: unknown;
    platform?: unknown;
    title?: unknown;
    text?: unknown;
    url?: unknown;
    imageUrl?: unknown;
    publishedAt?: unknown;
    tags?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: '不正なJSON形式です' }, { status: 400 });
  }

  if (typeof body.authorId !== 'string' || !body.authorId.trim()) {
    return NextResponse.json({ error: '投稿者は必須です' }, { status: 400 });
  }
  const officials = await getOfficials();
  const validAuthor = officials.some((o) => o.id === body.authorId);
  if (!validAuthor) {
    return NextResponse.json({ error: '指定された投稿者が存在しません' }, { status: 400 });
  }

  if (typeof body.text !== 'string' || !body.text.trim()) {
    return NextResponse.json({ error: '本文は必須です' }, { status: 400 });
  }
  if (body.text.trim().length > 2000) {
    return NextResponse.json({ error: '本文は2000文字以内で入力してください' }, { status: 400 });
  }

  const safeUrl = sanitizeHttpUrl(body.url);
  if (!safeUrl) {
    return NextResponse.json(
      { error: 'URLが不正です（http:// または https:// で始まる有効なURLを指定してください）' },
      { status: 400 }
    );
  }

  let safeImageUrl: string | undefined;
  if (body.imageUrl !== undefined && body.imageUrl !== null && body.imageUrl !== '') {
    const parsedImg = sanitizeHttpUrl(body.imageUrl);
    if (!parsedImg) {
      return NextResponse.json({ error: '画像URLの形式が不正です' }, { status: 400 });
    }
    safeImageUrl = parsedImg;
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : undefined;

  let publishedAt = new Date().toISOString();
  if (typeof body.publishedAt === 'string' && body.publishedAt.trim()) {
    const d = new Date(body.publishedAt);
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ error: '投稿日時の形式が不正です' }, { status: 400 });
    }
    publishedAt = d.toISOString();
  }

  const platform: PlatformType =
    typeof body.platform === 'string' && VALID_PLATFORMS.includes(body.platform as PlatformType)
      ? (body.platform as PlatformType)
      : 'instagram';

  const tags = Array.isArray(body.tags)
    ? Array.from(
        new Set(
          body.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.replace(/^#/, '').trim().slice(0, 30))
            .filter(Boolean)
        )
      ).slice(0, 10)
    : [];

  const newPost: PostItem = {
    id: `manual-${crypto.randomBytes(6).toString('hex')}`,
    authorId: body.authorId,
    platform,
    title,
    text: body.text.trim(),
    url: safeUrl,
    imageUrl: safeImageUrl,
    publishedAt,
    tags,
    source: 'manual',
  };

  await addPost(newPost);
  return NextResponse.json({ post: newPost }, { status: 201 });
}
