import type { AreaType, PlatformType, RoleType } from '@/types/portal';

export const PLATFORM_META: Record<
  PlatformType,
  { label: string; short: string; badgeClass: string }
> = {
  instagram: {
    label: 'Instagram',
    short: 'IG',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/50 dark:text-pink-300 dark:border-pink-800',
  },
  facebook: {
    label: 'Facebook',
    short: 'FB',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  x: {
    label: 'X',
    short: 'X',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  },
  youtube: {
    label: 'YouTube',
    short: 'YT',
    badgeClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
  },
  web: {
    label: '公式サイト',
    short: 'Web',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
};

export const ROLE_OPTIONS: Array<{ value: 'all' | RoleType; label: string }> = [
  { value: 'all', label: 'すべて' },
  { value: 'governor', label: '県知事' },
  { value: 'assembly', label: '県議会議員' },
  { value: 'mayor', label: '市町村長' },
];

export const AREA_META: Array<{ key: AreaType; label: string; description: string }> = [
  {
    key: '紀北',
    label: '紀北エリア',
    description: '和歌山市・海南市・紀美野町・紀の川市・岩出市・橋本市・かつらぎ町・九度山町・高野町',
  },
  {
    key: '紀中',
    label: '紀中エリア',
    description: '有田市・湯浅町・広川町・有田川町・御坊市・美浜町・日高町・由良町・印南町・みなべ町・日高川町',
  },
  {
    key: '紀南',
    label: '紀南エリア',
    description: '田辺市・白浜町・上富田町・すさみ町・新宮市・那智勝浦町・太地町・古座川町・北山村・串本町',
  },
];

const AVATAR_PALETTE = [
  '#0f766e',
  '#0369a1',
  '#1d4ed8',
  '#4338ca',
  '#047857',
  '#b45309',
  '#be185d',
  '#0e7490',
];

export function getAvatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
  }
  return name.slice(0, 2);
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin >= 0 && diffMin < 60) return `${Math.max(1, diffMin)}分前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour >= 0 && diffHour < 24) return `${diffHour}時間前`;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}
