export type AppRoute =
  | 'feed'
  | 'messages'
  | 'channels'
  | 'search'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'admin';

export type FeedScope = 'all' | 'following';
export type FeedSort = 'newest' | 'oldest';
export type UserRole = 'user' | 'admin';

export interface Profile {
  id: string;
  username: string | null;
  full_name: string;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  onboarding_completed: boolean;
  role: UserRole;
  is_banned: boolean;
  ban_reason: string | null;
  banned_at: string | null;
  notify_likes: boolean;
  notify_comments: boolean;
  notify_follows: boolean;
  notify_messages: boolean;
  last_seen_at?: string | null;
  show_last_seen?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SavedAccount {
  userId: string;
  email: string;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string;
  savedAt: number;
}

export interface ProfileStats {
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing: boolean;
}

export interface EmbeddedPost {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  created_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface Post {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  repost_of_id: string | null;
  repost_of: EmbeddedPost | null;
  created_at: string;
  updated_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
  likes_count: number;
  comments_count: number;
  reposts_count: number;
  liked_by_me: boolean;
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface FollowUser {
  id: string;
  username: string | null;
  full_name: string;
  bio: string;
  avatar_url: string | null;
  is_following: boolean;
}

export interface ConversationPreview {
  id: string;
  updated_at: string;
  pinned_message_id?: string | null;
  pinned_message?: {
    id: string;
    content: string;
    image_url: string | null;
    audio_url: string | null;
    sender_id: string;
    created_at: string;
  } | null;
  other_user: Pick<
    Profile,
    'id' | 'username' | 'full_name' | 'avatar_url' | 'last_seen_at' | 'show_last_seen'
  >;
  last_message: {
    id: string;
    content: string;
    image_url: string | null;
    audio_url: string | null;
    sender_id: string;
    created_at: string;
  } | null;
  unread_count: number;
  my_last_read_at: string;
  other_last_read_at?: string | null;
}

export interface MessageReaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  created_at: string;
  reactions?: MessageReaction[];
}

export type NotificationType = 'follow' | 'like' | 'comment' | 'message' | 'repost';

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  conversation_id: string | null;
  is_read: boolean;
  created_at: string;
  actor: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}

export interface LiveVisualNotification {
  id: string;
  type: NotificationType;
  actorId: string;
  actorName: string;
  actorAvatar: string | null;
  actorUsername: string | null;
  title: string;
  body: string;
  postId?: string | null;
  conversationId?: string | null;
}

export interface Channel {
  id: string;
  owner_id: string;
  title: string;
  handle: string;
  description: string;
  avatar_url: string | null;
  cover_url: string | null;
  allow_comments: boolean;
  pinned_post_id: string | null;
  created_at: string;
  updated_at: string;
  owner: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
  subscribers_count: number;
  is_subscribed: boolean;
  last_post: {
    id: string;
    content: string;
    image_url: string | null;
    audio_url: string | null;
    created_at: string;
  } | null;
}

export interface ChannelPostReaction {
  id: string;
  post_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ChannelPost {
  id: string;
  channel_id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  views_count: number;
  created_at: string;
  updated_at: string;
  comments_count: number;
  reactions: ChannelPostReaction[];
}

export interface ChannelPostComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;
}
