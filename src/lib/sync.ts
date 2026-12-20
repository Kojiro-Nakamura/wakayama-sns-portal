import crypto from 'crypto';
import Parser from 'rss-parser';
import { getOfficials, mergePosts } from './store';
import { safeFetchText, sanitizeHttpUrl } from './security';
import type { PostItem, SyncFeedResult, SyncResponse } from '@/types/portal';

type CustomItem = {
  title?: string;
  link?: string;
  pubDate?: string;
  isoDate?: string;
  contentSnippet?: string;
  content?: string;
  'media:thumbnail'?: { $?: { url?: string } };
  'media:content'?: { $?: { url?: string } };
  enclosure?: { url?: string };
};

const parser = new Parser<Record<string, unknown>, CustomItem>({
  customFields: {
    item: ['media:thumbnail', 'media:content'],
  },
});

function extractHashtags(text: string): string[] {
  const matches = text.match(/[#＃][^\s#＃、。,.!！?？]+/g) || [];
  const cleaned = matches
    .map((m) => m.slice(1).trim())
    .filter((t) => t.length >= 2 && t.length <= 24);
  return Array.from(new Set(cleaned)).slice(0, 5);
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSafeImageUrl(item: CustomItem): string | undefined {
  let raw: string | undefined;
  if (item['media:thumbnail']?.$?.url) raw = item['media:thumbnail'].$.url;
  else if (item['media:content']?.$?.url) raw = item['media:content'].$.url;
  else if (item.enclosure?.url && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(item.enclosure.url)) {
    raw = item.enclosure.url;
  } else {
    const html = item.content || '';
    const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    raw = imgMatch?.[1];
  }
  return sanitizeHttpUrl(raw) ?? undefined;
}

function parseSafeDate(isoDate?: string, pubDate?: string): string {
  const candidate = isoDate || pubDate;
  if (candidate) {
    const d = new Date(candidate);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }
  return new Date().toISOString();
}

function toSafeClientError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError') return '取得がタイムアウトしました';
    const knownSafePrefixes = [
      '許可されていないURL',
      '内部ネットワーク',
      'プライベートIP',
      'ホスト名の',
      'リダイレクト',
      'HTTPステータス',
      'レスポンスサイズ',
    ];
    if (knownSafePrefixes.some((prefix) => err.message.startsWith(prefix))) {
      return err.message;
    }
  }
  return 'フィードの取得または解析に失敗しました';
}

export async function syncAllFeeds(targetOfficialId?: string): Promise<SyncResponse> {
  const officials = await getOfficials();
  const results: SyncFeedResult[] = [];
  let totalAdded = 0;

  const targets = targetOfficialId
    ? officials.filter((o) => o.id === targetOfficialId)
    : officials;

  for (const official of targets) {
    const enabledFeeds = official.feeds.filter((f) => f.enabled && f.url.trim());
    for (const feed of enabledFeeds) {
      try {
        const xml = await safeFetchText(feed.url);
        const parsed = await parser.parseString(xml);
        const items = (parsed.items || []).slice(0, 15);
        const fallbackFeedUrl = sanitizeHttpUrl(feed.url);

        const mapped: PostItem[] = [];
        for (const item of items) {
          const safeUrl = sanitizeHttpUrl(item.link) || fallbackFeedUrl;
          if (!safeUrl || (!item.link && !item.title)) continue;

          const rawText =
            item.contentSnippet || stripHtml(item.content || '') || item.title || '';
          const text = rawText.slice(0, 500);
          const publishedAt = parseSafeDate(item.isoDate, item.pubDate);

          const extractedTags = extractHashtags(`${item.title || ''} ${text}`);
          const tags =
            extractedTags.length > 0
              ? extractedTags
              : [official.municipality.replace(/選挙区$/, ''), official.area];

          const hash = crypto
            .createHash('sha1')
            .update(`${official.id}:${feed.platform}:${safeUrl}`)
            .digest('hex')
            .slice(0, 12);

          mapped.push({
            id: `rss-${hash}`,
            authorId: official.id,
            platform: feed.platform,
            title: item.title?.trim().slice(0, 200) || undefined,
            text,
            url: safeUrl,
            imageUrl: extractSafeImageUrl(item),
            publishedAt,
            tags,
            source: 'rss',
          });
        }

        const addedCount = await mergePosts(mapped);
        totalAdded += addedCount;
        results.push({
          officialId: official.id,
          officialName: official.name,
          feedId: feed.id,
          platform: feed.platform,
          url: feed.url,
          status: 'ok',
          addedCount,
        });
      } catch (err) {
        console.error(`[sync] failed for feed ${feed.id}:`, err);
        results.push({
          officialId: official.id,
          officialName: official.name,
          feedId: feed.id,
          platform: feed.platform,
          url: feed.url,
          status: 'error',
          addedCount: 0,
          error: toSafeClientError(err),
        });
      }
    }
  }

  return {
    syncedAt: new Date().toISOString(),
    totalFeeds: results.length,
    succeededFeeds: results.filter((r) => r.status === 'ok').length,
    totalAdded,
    results,
  };
}
