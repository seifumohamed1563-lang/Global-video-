export type CategoryTab =
  | 'For You'
  | 'Education'
  | 'Entertainment'
  | 'News'
  | 'Music'
  | 'Tech';

export type BottomNavTab = 'home' | 'discover' | 'live' | 'upload' | 'inbox' | 'profile';

export interface Creator {
  id: string;
  handle: string;
  displayName: string;
  fullName?: string;
  country?: string;
  gender?: string;
  dateOfBirth?: string;
  phone?: string;
  email?: string;
  isRegistered?: boolean;
  bio: string;
  avatarUrl?: string;
  avatarColor: string;
  verified: boolean;
  followers: number;
  following: number;
}

export interface CommentItem {
  id: string;
  authorHandle: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
}

export interface VideoItem {
  id: string;
  videoUrl: string;
  posterUrl: string;
  username?: string;
  Profile?: string | null;
  creator: Creator;
  caption: string;
  hashtags: string[];
  categories: Exclude<CategoryTab, 'For You'>[];
  audioTitle: string;
  postedAt: string;
  createdAtIso?: string;
  likes: number;
  commentsCount: number;
  bookmarks: number;
  shares: number;
  reposts: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  repostedByMe?: boolean;
  comments: CommentItem[];
  isUserUpload?: boolean;
  isRemote?: boolean;
}

export interface SharedVideoPreview {
  videoId: string;
  videoUrl: string;
  posterUrl: string;
  caption: string;
  creatorHandle: string;
  creatorName: string;
  audioTitle: string;
}

export interface DirectMessage {
  id: string;
  sender: 'them' | 'me';
  senderId?: string;
  senderHandle?: string;
  senderName?: string;
  text: string;
  time: string;
  audioUrl?: string;
  audioDurationSec?: number;
  status?: 'sent' | 'read';
  readAt?: string;
  sharedVideo?: SharedVideoPreview;
}

export type NotificationType =
  | 'like'
  | 'comment'
  | 'repost'
  | 'share'
  | 'follow'
  | 'message'
  | 'mention';

export interface InboxNotification {
  id: string;
  type: NotificationType;
  actorId?: string;
  actorHandle: string;
  actorName: string;
  actorColor: string;
  message: string;
  timestamp: string;
  unread: boolean;
  videoId?: string;
  commentId?: string;
  threadId?: string;
  posterUrl?: string;
}

export interface DirectThread {
  id: string;
  recipientId?: string;
  creatorHandle: string;
  creatorName: string;
  creatorColor: string;
  lastActive: string;
  unread: boolean;
  unreadCount?: number;
  isOnline?: boolean;
  isTyping?: boolean;
  messages: DirectMessage[];
}

export interface LiveChatMessage {
  id: string;
  streamId: string;
  authorId: string;
  authorHandle: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: string;
}

export interface LiveStreamRoom {
  id: string;
  hostId: string;
  hostSocketId?: string;
  hostHandle: string;
  hostName: string;
  hostColor: string;
  title: string;
  viewerCount: number;
  likesCount: number;
  startedAt: string;
  status: 'live' | 'ended';
}

export interface LiveFloatingHeart {
  id: string;
  color: string;
  xOffset: number;
}
