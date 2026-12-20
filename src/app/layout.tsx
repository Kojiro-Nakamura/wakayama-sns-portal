import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'わかやま議員・首長SNSタイムライン | 和歌山県政・市町村発信ポータル',
  description:
    '和歌山県知事・和歌山県議会議員（42名）・県内30市町村長のInstagram・Facebook・X・YouTube・公式サイトの最新発信を一覧でチェックできる地域ポータルサイト。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
