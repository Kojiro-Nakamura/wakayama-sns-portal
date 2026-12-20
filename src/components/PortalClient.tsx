'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  ExternalLink,
  Filter,
  MapPin,
  RefreshCw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type {
  AreaType,
  Official,
  PlatformType,
  PostItem,
  RoleType,
  SyncResponse,
} from '@/types/portal';
import {
  AREA_META,
  PLATFORM_META,
  ROLE_OPTIONS,
  formatRelativeDate,
  getAvatarColor,
  getInitials,
} from '@/lib/constants';
import { safeHref } from '@/lib/url';

const BOOKMARK_STORAGE_KEY = 'wakayama_civic_bookmarks';
const BOOKMARK_EVENT = 'wakayama-bookmarks-change';
const EMPTY_BOOKMARKS: string[] = [];
let cachedBookmarkRaw: string | null = null;
let cachedBookmarkList: string[] = EMPTY_BOOKMARKS;

function subscribeBookmarks(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(BOOKMARK_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(BOOKMARK_EVENT, handler);
  };
}

function getBookmarksSnapshot(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
    if (raw === cachedBookmarkRaw) return cachedBookmarkList;
    cachedBookmarkRaw = raw;
    const parsed = raw ? JSON.parse(raw) : [];
    cachedBookmarkList = Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : EMPTY_BOOKMARKS;
    return cachedBookmarkList;
  } catch {
    return EMPTY_BOOKMARKS;
  }
}

function getServerBookmarksSnapshot(): string[] {
  return EMPTY_BOOKMARKS;
}

interface PortalClientProps {
  initialOfficials: Official[];
  initialPosts: PostItem[];
  isAdmin?: boolean;
}

const PLATFORMS: Array<'all' | PlatformType> = [
  'all',
  'instagram',
  'facebook',
  'x',
  'youtube',
  'web',
];

export default function PortalClient({
  initialOfficials,
  initialPosts,
  isAdmin = false,
}: PortalClientProps) {
  const [officials] = useState<Official[]>(initialOfficials);
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);

  const [tab, setTab] = useState<'feed' | 'directory' | 'areas'>('feed');
  const [role, setRole] = useState<'all' | RoleType>('all');
  const [area, setArea] = useState<'all' | AreaType>('all');
  const [platform, setPlatform] = useState<'all' | PlatformType>('all');
  const [party, setParty] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [authorId, setAuthorId] = useState<string | null>(null);
  const [bookmarksOnly, setBookmarksOnly] = useState<boolean>(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const bookmarks = useSyncExternalStore(
    subscribeBookmarks,
    getBookmarksSnapshot,
    getServerBookmarksSnapshot
  );
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  const toggleBookmark = (postId: string) => {
    const next = bookmarks.includes(postId)
      ? bookmarks.filter((id) => id !== postId)
      : [...bookmarks, postId];
    try {
      localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(BOOKMARK_EVENT));
    } catch {
      // ignore storage errors
    }
  };

  const officialById = useMemo(
    () => new Map(officials.map((o) => [o.id, o])),
    [officials]
  );

  const partyOptions = useMemo(() => {
    const set = new Set<string>();
    officials.forEach((o) => {
      if (o.role === 'assembly' && o.party) set.add(o.party);
    });
    return Array.from(set).sort();
  }, [officials]);

  const trendingTags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) =>
      p.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1))
    );
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([tag]) => tag);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      const author = officialById.get(post.authorId);
      if (!author) return false;
      if (authorId && post.authorId !== authorId) return false;
      if (role !== 'all' && author.role !== role) return false;
      if (area !== 'all' && author.area !== area) return false;
      if (platform !== 'all' && post.platform !== platform) return false;
      if (party !== 'all' && author.party !== party) return false;
      if (bookmarksOnly && !bookmarks.includes(post.id)) return false;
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
  }, [posts, officialById, authorId, role, area, platform, party, bookmarksOnly, bookmarks, query]);

  const filteredOfficials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return officials.filter((o) => {
      if (role !== 'all' && o.role !== role) return false;
      if (area !== 'all' && o.area !== area) return false;
      if (platform !== 'all' && !o.socials[platform]) return false;
      if (party !== 'all' && o.party !== party) return false;
      if (q) {
        const hay = [o.name, o.kana, o.roleLabel, o.municipality, o.area, o.party]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [officials, role, area, platform, party, query]);

  const postCountByOfficial = useMemo(() => {
    const map = new Map<string, number>();
    posts.forEach((p) => map.set(p.authorId, (map.get(p.authorId) || 0) + 1));
    return map;
  }, [posts]);

  const hasActiveFilters =
    role !== 'all' ||
    area !== 'all' ||
    platform !== 'all' ||
    party !== 'all' ||
    query.trim() !== '' ||
    authorId !== null ||
    bookmarksOnly;

  const resetFilters = () => {
    setRole('all');
    setArea('all');
    setPlatform('all');
    setParty('all');
    setQuery('');
    setAuthorId(null);
    setBookmarksOnly(false);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = (await res.json()) as SyncResponse & { error?: string };
      if (!res.ok) {
        setSyncBanner(data.error || 'RSS同期を実行するには管理者ログインが必要です。');
        return;
      }
      const postsRes = await fetch('/api/posts');
      const postsData = (await postsRes.json()) as { posts: PostItem[] };
      setPosts(postsData.posts);
      setSyncBanner(
        `RSS同期完了: ${data.succeededFeeds}/${data.totalFeeds} フィード成功（新規 ${data.totalAdded} 件追加）`
      );
    } catch {
      setSyncBanner('RSS同期に失敗しました。ネットワーク環境またはフィードURLを確認してください。');
    } finally {
      setSyncing(false);
    }
  };

  const activeAuthor = authorId ? officialById.get(authorId) : null;
  const modalAuthor = selectedPost ? officialById.get(selectedPost.authorId) : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex h-15 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-sm font-bold text-white shadow-sm">
                和
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold tracking-tight sm:text-base">
                  わかやま議員・首長SNSタイムライン
                </h1>
                <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
                  和歌山県知事・県議会議員42名・県内30市町村長（全{officials.length}名）の発信ポータル
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{syncing ? '同期中...' : 'RSS同期'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setBookmarksOnly((v) => !v);
                  setTab('feed');
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  bookmarksOnly
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">保存</span>
                <span className="font-mono tabular-nums">{bookmarks.length}</span>
              </button>

              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">管理・登録</span>
              </Link>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="no-scrollbar -mb-px flex items-center gap-1 overflow-x-auto" aria-label="表示切替">
            {[
              { id: 'feed', label: `最新タイムライン (${posts.length})` },
              { id: 'directory', label: `議員・首長名簿 (${officials.length}名)` },
              { id: 'areas', label: 'エリア別（紀北・紀中・紀南）' },
            ].map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`cursor-pointer whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                    active
                      ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
        {/* Sync Status Banner */}
        {syncBanner && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
            <span>{syncBanner}</span>
            <button
              type="button"
              onClick={() => setSyncBanner(null)}
              className="cursor-pointer rounded p-1 hover:bg-teal-100 dark:hover:bg-teal-900"
              aria-label="通知を閉じる"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Search & Filters */}
        {tab !== 'areas' && (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-4">
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="氏名・読み・市町村・選挙区・会派・キーワードで検索（例：和歌山市、白浜、DX）"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:hidden"
              >
                <Filter className="h-3.5 w-3.5" />
                絞込
              </button>
            </div>

            <div className={`${mobileFiltersOpen ? 'flex' : 'hidden'} flex-col gap-3 pt-1 sm:flex`}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                  {ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRole(opt.value)}
                      className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        role === opt.value
                          ? 'bg-teal-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value as 'all' | AreaType)}
                  aria-label="エリア選択"
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="all">全エリア（和歌山県全域）</option>
                  <option value="紀北">紀北エリア</option>
                  <option value="紀中">紀中エリア</option>
                  <option value="紀南">紀南エリア</option>
                </select>

                <select
                  value={party}
                  onChange={(e) => setParty(e.target.value)}
                  aria-label="会派フィルタ"
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="all">全会派・所属</option>
                  {partyOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  <span className="shrink-0 text-xs text-slate-500">SNS:</span>
                  {PLATFORMS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlatform(p)}
                      className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        platform === p
                          ? 'bg-slate-900 text-white dark:bg-teal-600'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {p === 'all' ? 'すべて' : PLATFORM_META[p].label}
                    </button>
                  ))}
                </div>

                {trendingTags.length > 0 && (
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                    <span className="shrink-0 text-xs text-slate-500">話題:</span>
                    {trendingTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setQuery(tag);
                          setTab('feed');
                        }}
                        className="cursor-pointer whitespace-nowrap rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {activeAuthor && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:bg-teal-950/60 dark:text-teal-200">
                <span className="font-medium">
                  絞り込み中: {activeAuthor.name}（{activeAuthor.roleLabel}・{activeAuthor.municipality}）
                </span>
                <button
                  type="button"
                  onClick={() => setAuthorId(null)}
                  className="cursor-pointer font-medium text-teal-700 hover:underline dark:text-teal-300"
                >
                  解除
                </button>
              </div>
            )}
          </section>
        )}

        {/* TAB 1: TIMELINE FEED */}
        {tab === 'feed' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {filteredPosts.length}件の投稿を表示中（全{posts.length}件）
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="cursor-pointer text-teal-700 hover:underline dark:text-teal-400"
                >
                  条件をすべてリセット
                </button>
              )}
            </div>

            {filteredPosts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-medium">該当する投稿がありません</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  検索条件を変えるか、
                  <Link href="/admin" className="mx-1 text-teal-700 underline dark:text-teal-400">
                    管理・登録画面
                  </Link>
                  からRSSフィード設定やInstagram/Facebook投稿の手動登録を行えます。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredPosts.map((post) => {
                  const author = officialById.get(post.authorId);
                  if (!author) return null;
                  const plat = PLATFORM_META[post.platform];
                  const saved = bookmarks.includes(post.id);

                  return (
                    <article
                      key={post.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setAuthorId(author.id)}
                            className="group flex min-w-0 cursor-pointer items-center gap-2.5 text-left"
                          >
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundColor: getAvatarColor(author.id) }}
                            >
                              {getInitials(author.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold group-hover:text-teal-700 dark:group-hover:text-teal-400">
                                {author.name}
                              </div>
                              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {author.roleLabel}・{author.municipality}
                              </div>
                            </div>
                          </button>

                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium ${plat.badgeClass}`}
                          >
                            {plat.label}
                          </span>
                        </div>

                        <div
                          onClick={() => setSelectedPost(post)}
                          className="cursor-pointer space-y-1.5"
                        >
                          {post.title && (
                            <h2 className="line-clamp-2 text-sm font-semibold leading-snug">
                              {post.title}
                            </h2>
                          )}
                          <p className="line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
                            {post.text}
                          </p>
                        </div>

                        {post.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {post.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setQuery(tag)}
                                className="cursor-pointer rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <span className="font-mono tabular-nums">
                          {formatRelativeDate(post.publishedAt)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleBookmark(post.id)}
                            aria-label="ブックマーク"
                            className={`cursor-pointer rounded-md p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                              saved ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
                            }`}
                          >
                            <Bookmark
                              className="h-4 w-4"
                              fill={saved ? 'currentColor' : 'none'}
                            />
                          </button>
                          <a
                            href={safeHref(post.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            元ページ
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: DIRECTORY (ALL 73 OFFICIALS) */}
        {tab === 'directory' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                {filteredOfficials.length}名を表示中（全{officials.length}名）
              </span>
              <Link href="/admin" className="text-teal-700 hover:underline dark:text-teal-400">
                SNS・RSSアカウントを追加・編集する →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredOfficials.map((person) => {
                const count = postCountByOfficial.get(person.id) || 0;
                const socialEntries = Object.entries(person.socials).filter(([, u]) => Boolean(u)) as Array<
                  [PlatformType, string]
                >;

                return (
                  <div
                    key={person.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: getAvatarColor(person.id) }}
                      >
                        {getInitials(person.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-bold">{person.name}</h3>
                          <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {person.area}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {person.roleLabel}・{person.municipality}
                        </p>
                        {person.role === 'assembly' && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            {person.party}
                            {person.terms ? ` / 当選${person.terms}回` : ''}
                          </p>
                        )}

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {socialEntries.map(([key, url]) => (
                            <a
                              key={key}
                              href={safeHref(url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium hover:opacity-80 ${PLATFORM_META[key].badgeClass}`}
                            >
                              {PLATFORM_META[key].label}
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400">
                        RSS連携: {person.feeds.filter((f) => f.enabled).length}件
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthorId(person.id);
                          setTab('feed');
                        }}
                        className="cursor-pointer font-medium text-teal-700 hover:underline dark:text-teal-400"
                      >
                        投稿を見る ({count}) →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: AREAS */}
        {tab === 'areas' && (
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {AREA_META.map((a) => {
              const areaOfficials = officials.filter((o) => o.area === a.key);
              const areaPosts = posts.filter((p) => officialById.get(p.authorId)?.area === a.key);
              const mayors = areaOfficials.filter((o) => o.role === 'mayor');
              const assembly = areaOfficials.filter((o) => o.role === 'assembly');

              return (
                <div
                  key={a.key}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="inline-flex items-center gap-1.5 text-base font-bold">
                        <MapPin className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                        {a.label}
                      </h2>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs tabular-nums dark:bg-slate-800">
                        {areaOfficials.length}名
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {a.description}
                    </p>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
                        <div className="text-slate-500 dark:text-slate-400">市町村長</div>
                        <div className="mt-0.5 font-mono text-sm font-bold">{mayors.length}名</div>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
                        <div className="text-slate-500 dark:text-slate-400">県議会議員</div>
                        <div className="mt-0.5 font-mono text-sm font-bold">{assembly.length}名</div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        最新の発信
                      </p>
                      {areaPosts.length === 0 ? (
                        <p className="text-xs text-slate-400">まだ投稿が登録されていません</p>
                      ) : (
                        areaPosts.slice(0, 3).map((post) => {
                          const author = officialById.get(post.authorId);
                          if (!author) return null;
                          return (
                            <button
                              key={post.id}
                              type="button"
                              onClick={() => setSelectedPost(post)}
                              className="w-full cursor-pointer rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-left transition-colors hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800/60"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="truncate font-semibold">{author.name}</span>
                                <span className="shrink-0 text-slate-400">
                                  {PLATFORM_META[post.platform].short}・{formatRelativeDate(post.publishedAt)}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-300">
                                {post.title || post.text}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setArea(a.key);
                        setTab('directory');
                      }}
                      className="cursor-pointer text-slate-600 hover:underline dark:text-slate-300"
                    >
                      名簿を見る
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setArea(a.key);
                        setTab('feed');
                      }}
                      className="cursor-pointer font-medium text-teal-700 hover:underline dark:text-teal-400"
                    >
                      {a.key}のタイムラインを見る →
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>

      {/* Post Detail Modal */}
      {selectedPost && modalAuthor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedPost(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: getAvatarColor(modalAuthor.id) }}
                >
                  {getInitials(modalAuthor.name)}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold">{modalAuthor.name}</h2>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {modalAuthor.roleLabel}・{modalAuthor.municipality}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="閉じる"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`rounded-md border px-2.5 py-0.5 font-medium ${PLATFORM_META[selectedPost.platform].badgeClass}`}
                >
                  {PLATFORM_META[selectedPost.platform].label}
                </span>
                <span className="font-mono text-slate-500">
                  {formatRelativeDate(selectedPost.publishedAt)}
                </span>
              </div>

              {selectedPost.title && (
                <h3 className="text-base font-bold leading-snug">{selectedPost.title}</h3>
              )}

              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {selectedPost.text}
              </p>

              {selectedPost.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedPost.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAuthorId(modalAuthor.id);
                    setSelectedPost(null);
                    setTab('feed');
                  }}
                  className="cursor-pointer text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                >
                  この人の投稿一覧を見る
                </button>
                <a
                  href={safeHref(selectedPost.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
                >
                  元の投稿を開く
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
