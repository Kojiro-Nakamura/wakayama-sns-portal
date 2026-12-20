import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/auth';
import { assertSafeExternalUrl, sanitizeHttpUrl } from '@/lib/security';
import { updateOfficial } from '@/lib/store';
import type { FeedSource, PlatformType, SocialLinks } from '@/types/portal';

const VALID_PLATFORMS: PlatformType[] = ['instagram', 'facebook', 'x', 'youtube', 'web'];
const MAX_FEEDS_PER_OFFICIAL = 10;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminApi(request);
  if (authError) return authError;

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: '不正なIDです' }, { status: 400 });
  }

  let body: { socials?: unknown; feeds?: unknown; party?: unknown };
  try {
    body = (await request.json()) as {
      socials?: unknown;
      feeds?: unknown;
      party?: unknown;
    };
  } catch {
    return NextResponse.json({ error: '不正なJSON形式です' }, { status: 400 });
  }

  let validatedSocials: SocialLinks | undefined;
  if (body.socials !== undefined) {
    if (typeof body.socials !== 'object' || body.socials === null || Array.isArray(body.socials)) {
      return NextResponse.json({ error: 'socialsの形式が不正です' }, { status: 400 });
    }
    const rawSocials = body.socials as Record<string, unknown>;
    const nextSocials: SocialLinks = {};
    for (const key of VALID_PLATFORMS) {
      const val = rawSocials[key];
      if (val === undefined || val === null || val === '') continue;
      const safe = sanitizeHttpUrl(val);
      if (!safe) {
        return NextResponse.json(
          { error: `${key} のURLが不正です（http/httpsのみ許可）` },
          { status: 400 }
        );
      }
      nextSocials[key] = safe;
    }
    validatedSocials = nextSocials;
  }

  let validatedFeeds: FeedSource[] | undefined;
  if (body.feeds !== undefined) {
    if (!Array.isArray(body.feeds)) {
      return NextResponse.json({ error: 'feedsは配列である必要があります' }, { status: 400 });
    }
    if (body.feeds.length > MAX_FEEDS_PER_OFFICIAL) {
      return NextResponse.json(
        { error: `RSSフィードは1名あたり最大${MAX_FEEDS_PER_OFFICIAL}件までです` },
        { status: 400 }
      );
    }

    const nextFeeds: FeedSource[] = [];
    for (const item of body.feeds) {
      if (typeof item !== 'object' || item === null) {
        return NextResponse.json({ error: 'RSSフィード項目が不正です' }, { status: 400 });
      }
      const f = item as Record<string, unknown>;
      const platform = f.platform as PlatformType;
      if (!VALID_PLATFORMS.includes(platform)) {
        return NextResponse.json({ error: 'RSSフィードの媒体種別が不正です' }, { status: 400 });
      }
      if (typeof f.url !== 'string') {
        return NextResponse.json({ error: 'RSSフィードのURLが不正です' }, { status: 400 });
      }
      try {
        const safeUrl = await assertSafeExternalUrl(f.url);
        nextFeeds.push({
          id:
            typeof f.id === 'string' && f.id.trim().length > 0
              ? f.id.trim().slice(0, 64)
              : `feed-${Date.now()}-${nextFeeds.length}`,
          platform,
          url: safeUrl.toString(),
          label: typeof f.label === 'string' ? f.label.trim().slice(0, 80) : undefined,
          enabled: Boolean(f.enabled),
        });
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? `RSS URLエラー: ${err.message}`
                : '許可されていないRSS URLです',
          },
          { status: 400 }
        );
      }
    }
    validatedFeeds = nextFeeds;
  }

  let validatedParty: string | undefined;
  if (body.party !== undefined) {
    if (typeof body.party !== 'string' || body.party.trim().length > 60) {
      return NextResponse.json({ error: '所属・会派の値が不正です' }, { status: 400 });
    }
    validatedParty = body.party.trim();
  }

  const updated = await updateOfficial(id, (current) => ({
    ...current,
    party: validatedParty !== undefined ? validatedParty : current.party,
    socials: validatedSocials !== undefined ? validatedSocials : current.socials,
    feeds: validatedFeeds !== undefined ? validatedFeeds : current.feeds,
  }));

  if (!updated) {
    return NextResponse.json({ error: '対象者が見つかりません' }, { status: 404 });
  }

  return NextResponse.json({ official: updated });
}
