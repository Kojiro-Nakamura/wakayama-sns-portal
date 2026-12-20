'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  LogOut,
  Plus,
  RefreshCw,
  Rss,
  Save,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  FeedSource,
  Official,
  PlatformType,
  PostItem,
  SocialLinks,
  SyncResponse,
} from '@/types/portal';
import { PLATFORM_META, formatRelativeDate } from '@/lib/constants';

interface AdminClientProps {
  initialOfficials: Official[];
  initialPosts: PostItem[];
}

export default function AdminClient({
  initialOfficials,
  initialPosts,
}: AdminClientProps) {
  const router = useRouter();
  const [officials, setOfficials] = useState<Official[]>(initialOfficials);
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);
  const [tab, setTab] = useState<'post' | 'officials' | 'sync'>('post');
  const [message, setMessage] = useState<string | null>(null);

  // Manual post form state
  const [postAuthorId, setPostAuthorId] = useState<string>(initialOfficials[0]?.id || '');
  const [postPlatform, setPostPlatform] = useState<PlatformType>('instagram');
  const [postUrl, setPostUrl] = useState<string>('');
  const [postTitle, setPostTitle] = useState<string>('');
  const [postText, setPostText] = useState<string>('');
  const [postTags, setPostTags] = useState<string>('');
  const [submittingPost, setSubmittingPost] = useState<boolean>(false);

  // Official editor state
  const [searchOfficial, setSearchOfficial] = useState<string>('');
  const [selectedOfficialId, setSelectedOfficialId] = useState<string>(
    initialOfficials[0]?.id || ''
  );
  const selectedOfficial = useMemo(
    () => officials.find((o) => o.id === selectedOfficialId) || officials[0],
    [officials, selectedOfficialId]
  );

  const [editSocials, setEditSocials] = useState<SocialLinks>(
    selectedOfficial?.socials || {}
  );
  const [editFeeds, setEditFeeds] = useState<FeedSource[]>(
    selectedOfficial?.feeds || []
  );
  const [newFeedPlatform, setNewFeedPlatform] = useState<PlatformType>('instagram');
  const [newFeedUrl, setNewFeedUrl] = useState<string>('');
  const [newFeedLabel, setNewFeedLabel] = useState<string>('');
  const [savingOfficial, setSavingOfficial] = useState<boolean>(false);

  // Sync state
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncReport, setSyncReport] = useState<SyncResponse | null>(null);

  const officialById = useMemo(
    () => new Map(officials.map((o) => [o.id, o])),
    [officials]
  );

  const filteredOfficialList = useMemo(() => {
    const q = searchOfficial.trim().toLowerCase();
    if (!q) return officials;
    return officials.filter((o) =>
      [o.name, o.kana, o.municipality, o.roleLabel, o.area]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [officials, searchOfficial]);

  const selectOfficialForEdit = (o: Official) => {
    setSelectedOfficialId(o.id);
    setEditSocials({ ...o.socials });
    setEditFeeds(o.feeds.map((f) => ({ ...f })));
    setMessage(null);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPost(true);
    setMessage(null);
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorId: postAuthorId,
          platform: postPlatform,
          url: postUrl,
          title: postTitle,
          text: postText,
          tags: postTags
            .split(/[,、\s]+/)
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || '登録に失敗しました');
      } else {
        setPosts((prev) => [data.post, ...prev]);
        setPostUrl('');
        setPostTitle('');
        setPostText('');
        setPostTags('');
        setMessage('投稿をタイムラインに登録しました。');
      }
    } catch {
      setMessage('通信エラーが発生しました。');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    const res = await fetch(`/api/posts/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== id));
      setMessage('投稿を削除しました。');
    }
  };

  const handleAddFeed = () => {
    if (!newFeedUrl.trim()) return;
    const nextFeed: FeedSource = {
      id: `feed-${Date.now()}`,
      platform: newFeedPlatform,
      url: newFeedUrl.trim(),
      label: newFeedLabel.trim() || `${PLATFORM_META[newFeedPlatform].label} RSS`,
      enabled: true,
    };
    setEditFeeds((prev) => [...prev, nextFeed]);
    setNewFeedUrl('');
    setNewFeedLabel('');
  };

  const handleSaveOfficial = async () => {
    if (!selectedOfficial) return;
    setSavingOfficial(true);
    setMessage(null);
    try {
      const cleanedSocials: SocialLinks = {};
      (['instagram', 'facebook', 'x', 'youtube', 'web'] as PlatformType[]).forEach((k) => {
        const val = editSocials[k]?.trim();
        if (val) cleanedSocials[k] = val;
      });

      const res = await fetch(`/api/officials/${selectedOfficial.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          socials: cleanedSocials,
          feeds: editFeeds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || '保存に失敗しました');
      } else {
        setOfficials((prev) =>
          prev.map((o) => (o.id === selectedOfficial.id ? data.official : o))
        );
        setMessage(`${selectedOfficial.name} のSNS・RSS設定を保存しました。`);
      }
    } catch {
      setMessage('保存時にエラーが発生しました。');
    } finally {
      setSavingOfficial(false);
    }
  };

  const handleRunSync = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = (await res.json()) as SyncResponse & { error?: string };
      if (!res.ok) {
        setMessage(data.error || '同期に失敗しました。');
        return;
      }
      setSyncReport(data);
      const postsRes = await fetch('/api/posts');
      const postsData = (await postsRes.json()) as { posts: PostItem[] };
      setPosts(postsData.posts);
      setMessage(
        `同期完了: ${data.succeededFeeds}/${data.totalFeeds} フィード成功（新規 ${data.totalAdded} 件追加）`
      );
    } catch {
      setMessage('同期リクエストに失敗しました。');
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.refresh();
  };

  const totalEnabledFeeds = officials.reduce(
    (sum, o) => sum + o.feeds.filter((f) => f.enabled).length,
    0
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              タイムラインへ戻る
            </Link>
            <h1 className="text-sm font-bold sm:text-base">管理・データ収集コンソール</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-xs text-slate-500 sm:inline">
              登録議員・首長 {officials.length}名 / 有効RSS {totalEnabledFeeds}件
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              ログアウト
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <nav className="no-scrollbar -mb-px flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'post', label: 'Instagram/FB 投稿を手動登録' },
              { id: 'officials', label: '議員・首長のSNS & RSS設定 (73名)' },
              { id: 'sync', label: 'RSS一括同期 & 自動化ガイド' },
            ].map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`cursor-pointer whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium sm:text-sm ${
                    active
                      ? 'border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {message && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
            {message}
          </div>
        )}

        {/* TAB 1: MANUAL POST REGISTRATION */}
        {tab === 'post' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleCreatePost}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-5"
            >
              <div>
                <h2 className="text-sm font-bold">新規投稿をピックアップ登録</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Instagram・Facebook等の投稿URLと要約を登録すると即座にトップのタイムラインに表示されます。
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">投稿者（知事・県議・市町村長）</label>
                <select
                  value={postAuthorId}
                  onChange={(e) => setPostAuthorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 sm:text-sm"
                >
                  {officials.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}（{o.roleLabel}・{o.municipality}）
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">SNS・媒体</label>
                <select
                  value={postPlatform}
                  onChange={(e) => setPostPlatform(e.target.value as PlatformType)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 sm:text-sm"
                >
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                  <option value="x">X（旧Twitter）</option>
                  <option value="youtube">YouTube</option>
                  <option value="web">公式サイト</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">元の投稿URL *</label>
                <input
                  type="url"
                  required
                  value={postUrl}
                  onChange={(e) => setPostUrl(e.target.value)}
                  placeholder="https://www.instagram.com/p/..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 sm:text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">見出し（任意）</label>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="例：令和8年度 防災訓練の視察報告"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 sm:text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">本文・要約 *</label>
                <textarea
                  required
                  rows={4}
                  value={postText}
                  onChange={(e) => setPostText(e.target.value)}
                  placeholder="投稿の内容や要点..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 sm:text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium">タグ（スペースまたはカンマ区切り）</label>
                <input
                  type="text"
                  value={postTags}
                  onChange={(e) => setPostTags(e.target.value)}
                  placeholder="例：防災 子育て 和歌山市"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 sm:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submittingPost}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                {submittingPost ? '登録中...' : 'タイムラインに登録'}
              </button>
            </form>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <h2 className="text-sm font-bold">登録済み投稿一覧 ({posts.length}件)</h2>
              <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
                {posts.map((post) => {
                  const author = officialById.get(post.authorId);
                  return (
                    <div
                      key={post.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">{author?.name || post.authorId}</span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] ${PLATFORM_META[post.platform].badgeClass}`}
                          >
                            {PLATFORM_META[post.platform].label}
                          </span>
                          <span className="font-mono text-slate-400">
                            {formatRelativeDate(post.publishedAt)}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800">
                            {post.source}
                          </span>
                        </div>
                        {post.title && <p className="font-medium">{post.title}</p>}
                        <p className="line-clamp-2 text-slate-600 dark:text-slate-300">{post.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        aria-label="削除"
                        className="shrink-0 cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: OFFICIALS SNS & RSS EDITOR */}
        {tab === 'officials' && selectedOfficial && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left selector */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchOfficial}
                  onChange={(e) => setSearchOfficial(e.target.value)}
                  placeholder="氏名・市町村で検索..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="max-h-[540px] space-y-1 overflow-y-auto pr-1">
                {filteredOfficialList.map((o) => {
                  const active = o.id === selectedOfficial.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => selectOfficialForEdit(o)}
                      className={`w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-teal-700 text-white'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{o.name}</span>
                        {o.feeds.length > 0 && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                            }`}
                          >
                            RSS {o.feeds.length}
                          </span>
                        )}
                      </div>
                      <div className={`mt-0.5 ${active ? 'text-teal-100' : 'text-slate-500'}`}>
                        {o.roleLabel}・{o.municipality}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right form */}
            <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold">{selectedOfficial.name}</h2>
                  <p className="text-xs text-slate-500">
                    {selectedOfficial.roleLabel}・{selectedOfficial.municipality}（{selectedOfficial.area} / {selectedOfficial.party}）
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveOfficial}
                  disabled={savingOfficial}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingOfficial ? '保存中...' : '変更を保存'}
                </button>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  公式SNS・Webリンク
                </h3>
                {(
                  [
                    ['instagram', 'Instagram URL', 'https://www.instagram.com/username/'],
                    ['facebook', 'Facebook URL', 'https://www.facebook.com/pagename'],
                    ['x', 'X (Twitter) URL', 'https://x.com/username'],
                    ['youtube', 'YouTube チャンネルURL', 'https://www.youtube.com/@channel'],
                    ['web', '公式サイト / ブログURL', 'https://...'],
                  ] as Array<[PlatformType, string, string]>
                ).map(([key, label, placeholder]) => (
                  <div key={key} className="grid grid-cols-1 items-center gap-1 sm:grid-cols-12 sm:gap-3">
                    <label className="text-xs font-medium sm:col-span-4">{label}</label>
                    <input
                      type="url"
                      value={editSocials[key] || ''}
                      onChange={(e) =>
                        setEditSocials((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      placeholder={placeholder}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:bg-white dark:border-slate-700 dark:bg-slate-950 sm:col-span-8"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    自動収集用 RSS / Atom フィード
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    YouTube公式RSS（<code>https://www.youtube.com/feeds/videos.xml?channel_id=...</code>）や、RSS.app 等で変換した Instagram / Facebook のRSS URLを登録できます。
                  </p>
                </div>

                {editFeeds.length > 0 && (
                  <div className="space-y-2">
                    {editFeeds.map((feed) => (
                      <div
                        key={feed.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[11px] ${PLATFORM_META[feed.platform].badgeClass}`}
                            >
                              {PLATFORM_META[feed.platform].label}
                            </span>
                            <span className="font-medium">{feed.label || 'RSSフィード'}</span>
                          </div>
                          <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                            {feed.url}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={feed.enabled}
                              onChange={(e) =>
                                setEditFeeds((prev) =>
                                  prev.map((f) =>
                                    f.id === feed.id ? { ...f, enabled: e.target.checked } : f
                                  )
                                )
                              }
                            />
                            有効
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setEditFeeds((prev) => prev.filter((f) => f.id !== feed.id))
                            }
                            className="cursor-pointer rounded p-1 text-slate-400 hover:text-red-600"
                            aria-label="フィードを削除"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 rounded-lg border border-dashed border-slate-300 p-3 dark:border-slate-700 sm:grid-cols-12">
                  <select
                    value={newFeedPlatform}
                    onChange={(e) => setNewFeedPlatform(e.target.value as PlatformType)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 sm:col-span-3"
                  >
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                    <option value="x">X</option>
                    <option value="youtube">YouTube</option>
                    <option value="web">公式サイト</option>
                  </select>
                  <input
                    type="url"
                    value={newFeedUrl}
                    onChange={(e) => setNewFeedUrl(e.target.value)}
                    placeholder="https://rss.app/feeds/xxxx.xml"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 sm:col-span-6"
                  />
                  <button
                    type="button"
                    onClick={handleAddFeed}
                    className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 sm:col-span-3"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    RSS追加
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: RSS SYNC & AUTOMATION */}
        {tab === 'sync' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="inline-flex items-center gap-2 text-base font-bold">
                  <Rss className="h-4 w-4 text-teal-700" />
                  登録済みRSSフィードの一括同期
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  現在 {totalEnabledFeeds} 件の有効なRSSフィードが登録されています。ボタンを押すと最新記事を取得してタイムラインへ追加します。
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunSync}
                disabled={syncing}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 sm:text-sm"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'フィード取得中...' : '今すぐ一括同期を実行'}
              </button>
            </div>

            {syncReport && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-bold">
                  同期結果（{syncReport.succeededFeeds}/{syncReport.totalFeeds} 成功・新規 {syncReport.totalAdded} 件）
                </h3>
                <div className="space-y-2">
                  {syncReport.results.map((r) => (
                    <div
                      key={r.feedId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {r.status === 'ok' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-red-500" />
                          )}
                          <span className="font-bold">{r.officialName}</span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] ${PLATFORM_META[r.platform].badgeClass}`}
                          >
                            {PLATFORM_META[r.platform].label}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-slate-500">{r.url}</p>
                        {r.error && <p className="mt-1 text-red-600">{r.error}</p>}
                      </div>
                      <span className="font-mono font-semibold">+{r.addedCount}件</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-bold">毎日自動更新するための運用ヒント</h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li>
                  <strong>Instagram / Facebook / X</strong>: RSS.app や FetchRSS 等で対象アカウントのRSS URLを発行し、「議員・首長のSNS & RSS設定」タブに追加するだけで自動取得対象になります。
                </li>
                <li>
                  <strong>YouTube</strong>: チャンネルIDがわかれば <code>https://www.youtube.com/feeds/videos.xml?channel_id=UC...</code> を登録するだけで無料で自動取得できます。
                </li>
                <li>
                  <strong>定期実行</strong>: デプロイ後、GitHub Actions や Vercel Cron から <code>POST /api/sync</code> を1日2〜4回叩くことで、完全自動で日々の更新を一覧化できます。
                </li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
