'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';

interface AdminLoginFormProps {
  authConfigured: boolean;
}

export default function AdminLoginForm({ authConfigured }: AdminLoginFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'ログインに失敗しました');
      } else {
        setPassword('');
        router.refresh();
      }
    } catch {
      setError('通信エラーが発生しました');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold">管理者ログイン</h1>
              <p className="text-xs text-slate-500">わかやま議員・首長SNSタイムライン</p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            戻る
          </Link>
        </div>

        {!authConfigured ? (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              環境変数 ADMIN_PASSWORD が未設定です
            </div>
            <p className="leading-relaxed">
              セキュリティ保護のため、<code>ADMIN_PASSWORD</code>（8文字以上）が設定されていない状態では管理画面・書き込みAPIは無効化されています。
            </p>
            <p className="leading-relaxed">
              <code>.env.example</code> を参考に <code>.env.local</code> を作成し、サーバーを再起動してください。
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="admin-password" className="block text-xs font-medium">
                管理パスワード
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="パスワードを入力"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full cursor-pointer rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? '認証中...' : 'ログイン'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
