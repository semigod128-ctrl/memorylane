import type { Timestamp } from 'firebase/firestore';

export type NavTab = 'home' | 'memories' | 'groups' | 'recaps' | 'profile';
export type AlbumCategory = 'trip' | 'party' | 'birthday' | 'college' | 'everyday' | 'ai-curated';
export type ReactionEmoji = 'heart' | 'laugh' | 'sparkle' | 'nostalgia' | 'toast';
export type RecapPeriodType = 'weekly' | 'monthly' | 'yearly' | 'wrapped';
export type SecretOccasion = 'birthday' | 'anniversary' | 'graduation' | 'farewell' | 'surprise';
export type IntegrationType = 'private_dns' | 'webhook' | 'calendar_ics' | 'backup_vault';

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  photoURL: string;
  bio: string;
  updatedAt?: Timestamp;
}

export interface UserPrivateAccount {
  email: string;
  privateDnsResolver: string;
  notificationsEnabled: boolean;
  updatedAt?: Timestamp;
}

export interface UserGroupRef {
  groupId: string;
  groupName: string;
  role: 'owner' | 'member';
  joinedAt?: Timestamp;
}

export interface UserFavorite {
  memoryId: string;
  groupId: string;
  title: string;
  mediaUrl: string;
  capturedDate: string;
  savedAt?: Timestamp;
}

export interface FriendGroup {
  id: string;
  name: string;
  description: string;
  coverImage: string;
  ownerId: string;
  inviteCode: string;
  privateDnsHost: string;
  dnsVerified: boolean;
  memberCount: number;
  memoryCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroupMember {
  userId: string;
  displayName: string;
  photoURL: string;
  role: 'owner' | 'member';
  inviteCode: string;
  joinedAt?: Timestamp;
}

export interface Album {
  id: string;
  groupId: string;
  title: string;
  description: string;
  category: AlbumCategory;
  coverImage: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemoryItem {
  id: string;
  groupId: string;
  albumId: string;
  albumTitle: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  mediaUrl: string;
  mediaType: 'photo' | 'video';
  aspectRatio: 'landscape' | 'portrait' | 'square';
  title: string;
  caption: string;
  location: string;
  capturedDate: string;
  monthDay: string;
  year: number;
  tags: string[];
  taggedFriends: string[];
  reactionCount: number;
  commentCount: number;
  isThrowbackShared: boolean;
  aiCaptionGenerated: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemoryComment {
  id: string;
  memoryId: string;
  authorId: string;
  authorName: string;
  text: string;
  isReminisce: boolean;
  createdAt?: Timestamp;
}

export interface MemoryReaction {
  userId: string;
  userName: string;
  emoji: ReactionEmoji;
  createdAt?: Timestamp;
}

export interface SecretCollection {
  id: string;
  groupId: string;
  title: string;
  recipientName: string;
  recipientUserId: string;
  occasion: SecretOccasion;
  revealDate: string;
  isRevealed: boolean;
  coverImage: string;
  notePrompt: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SecretEntry {
  id: string;
  authorId: string;
  authorName: string;
  message: string;
  mediaUrl: string;
  createdAt?: Timestamp;
}

export interface RecapDoc {
  id: string;
  groupId: string;
  periodType: RecapPeriodType;
  periodLabel: string;
  title: string;
  subtitle: string;
  narrative: string;
  highlightMemoryIds: string[];
  topQuote: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroupIntegration {
  id: string;
  groupId: string;
  type: IntegrationType;
  name: string;
  endpoint: string;
  dnsHostname: string;
  dnsRecordType: 'CNAME' | 'TXT' | 'A' | 'SRV' | 'NONE';
  dnsRecordValue: string;
  enabled: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiRecapResult {
  title: string;
  subtitle: string;
  narrative: string;
  topQuote: string;
  highlightMemoryIds: string[];
  superlatives: Array<{
    label: string;
    winner: string;
    note: string;
  }>;
}
