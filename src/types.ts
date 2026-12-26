export interface HoldOnCollection {
  id: string;
  name: string;
  emoji?: string;
  color: string;
  colorHex?: string;
  createdAt: number;
  updatedAt: number;
}

export interface HoldOnTag {
  id: string;
  name: string;
  createdAt: number;
}

export interface HoldOnImageRef {
  id: string;
  dataUrl: string;
  createdAt: number;
}

export interface HoldOnItem {
  id: string;
  url: string;
  title: string;
  description: string;
  imageUrl: string;
  imageUrls?: string[];
  imageRefIds?: string[];
  platform: string;
  domain: string;
  collectionId: string | null;
  note: string;
  isRead: boolean; // Retained strictly for Android HoldOn JSON v2 compatibility
  isArchived: boolean;
  createdAt: number;
  updatedAt: number;
  reminderAt: number | null;
  ocrText: string;
  normalizedUrl: string;
  tagIds: string[];
}

export interface HoldOnBackupCollectionV2 {
  id: string;
  name: string;
  emoji: string;
  colorHex: string;
  createdAt: number;
}

export interface HoldOnBackupV2 {
  app: 'HoldOn';
  version: 2;
  exportedAt: number;
  collections: HoldOnBackupCollectionV2[];
  tags: HoldOnTag[];
  items: HoldOnItem[];
}

export interface ThemePalette {
  primary: string;
  secondary: string;
  background: string;
}

export type ActiveTab = 'home' | 'collections' | 'settings';
export type StatusFilter = 'all' | 'archived';
export type SortOption = 'newest' | 'oldest';

export interface FilterState {
  query: string;
  status: StatusFilter;
  sort: SortOption;
  platform: string | null; // single select
  collectionId: string | null | 'uncategorized'; // single select; null = any, 'uncategorized' = item.collectionId === null
  tagIds: string[]; // multi-select AND intersection
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'default' | 'accent' | 'danger';
}
