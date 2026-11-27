export type RoleType = 'governor' | 'assembly' | 'mayor';
export type AreaType = '紀北' | '紀中' | '紀南';
export type PlatformType = 'instagram' | 'facebook' | 'x' | 'youtube' | 'web';

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  x?: string;
  youtube?: string;
  web?: string;
}

export interface FeedSource {
  id: string;
  platform: PlatformType;
  url: string;
  label?: string;
  enabled: boolean;
}

export interface Official {
  id: string;
  name: string;
  kana: string;
  role: RoleType;
  roleLabel: string;
  area: AreaType;
  municipality: string;
  party: string;
  terms?: number;
  socials: SocialLinks;
  feeds: FeedSource[];
}

export interface PostItem {
  id: string;
  authorId: string;
  platform: PlatformType;
  title?: string;
  text: string;
  url: string;
  imageUrl?: string;
  publishedAt: string; // ISO 8601
  tags: string[];
  source: 'rss' | 'manual' | 'seed';
}

export interface SyncFeedResult {
  officialId: string;
  officialName: string;
  feedId: string;
  platform: PlatformType;
  url: string;
  status: 'ok' | 'error';
  addedCount: number;
  error?: string;
}

export interface SyncResponse {
  syncedAt: string;
  totalFeeds: number;
  succeededFeeds: number;
  totalAdded: number;
  results: SyncFeedResult[];
}
