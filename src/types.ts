export type CategoryTab =
  | 'For You'
  | 'Education'
  | 'Entertainment'
  | 'News'
  | 'Music'
  | 'Tech';

export type BottomNavTab = 'home' | 'discover' | 'upload' | 'inbox' | 'profile';

export interface Creator {
  id: string;
  handle: string;
  displayName: string;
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
  creator: Creator;
  caption: string;
  hashtags: string[];
  categories: Exclude<CategoryTab, 'For You'>[];
  audioTitle: string;
  postedAt: string;
  likes: number;
  commentsCount: number;
  bookmarks: number;
  shares: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  comments: CommentItem[];
  isUserUpload?: boolean;
  isRemote?: boolean;
}

export interface InboxNotification {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'mention';
  actorHandle: string;
  actorName: string;
  actorColor: string;
  message: string;
  timestamp: string;
  unread: boolean;
  videoId?: string;
  posterUrl?: string;
}

export interface DirectThread {
  id: string;
  creatorHandle: string;
  creatorName: string;
  creatorColor: string;
  lastActive: string;
  unread: boolean;
  messages: {
    id: string;
    sender: 'them' | 'me';
    text: string;
    time: string;
  }[];
}
