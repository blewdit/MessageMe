export type AppRoute =
  | 'feed'
  | 'reels'
  | 'messages'
  | 'channels'
  | 'search'
  | 'notifications'
  | 'store'
  | 'profile'
  | 'settings'
  | 'admin';

export type FeedScope = 'all' | 'following';
export type FeedSort = 'newest' | 'oldest';
export type UserRole = 'user' | 'admin';

export type AvatarFrameId = 'gold' | 'neon' | 'emerald' | 'fire';
export type ChatThemeId = 'chat_cosmos' | 'chat_emerald' | 'chat_sunset' | 'chat_midnight';
export type UiThemeId = 'ui_aurora' | 'ui_obsidian' | 'ui_rose' | 'ui_cyberblue';
export type StickerPackId = 'stickers_cats' | 'stickers_memes' | 'stickers_neon';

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
  is_pro?: boolean;
  pro_until?: string | null;
  is_verified?: boolean;
  active_frame?: AvatarFrameId | null;
  chat_theme?: ChatThemeId | null;
  ui_theme?: UiThemeId | null;
  supporter_badge?: boolean;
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

export type AuthorSummary = Pick<
  Profile,
  'id' | 'username' | 'full_name' | 'avatar_url' | 'is_verified' | 'active_frame'
>;

export interface EmbeddedPost {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  audio_title: string | null;
  created_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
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
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
    active_frame?: AvatarFrameId | null;
  };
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
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
}

export interface FollowUser {
  id: string;
  username: string | null;
  full_name: string;
  bio: string;
  avatar_url: string | null;
  is_verified?: boolean;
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
    voice_url?: string | null;
    video_note_url?: string | null;
    sticker_id?: string | null;
    sender_id: string;
    created_at: string;
  } | null;
  other_user: Pick<
    Profile,
    | 'id'
    | 'username'
    | 'full_name'
    | 'avatar_url'
    | 'last_seen_at'
    | 'show_last_seen'
    | 'is_verified'
    | 'active_frame'
  >;
  last_message: {
    id: string;
    content: string;
    image_url: string | null;
    audio_url: string | null;
    voice_url?: string | null;
    video_note_url?: string | null;
    sticker_id?: string | null;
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
  voice_url?: string | null;
  voice_duration?: number | null;
  video_note_url?: string | null;
  video_note_duration?: number | null;
  sticker_id?: string | null;
  created_at: string;
  reactions?: MessageReaction[];
}

export type NotificationType = 'follow' | 'like' | 'comment' | 'message' | 'repost' | 'store';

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
  actor: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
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
  is_verified?: boolean;
  pinned_post_id: string | null;
  created_at: string;
  updated_at: string;
  owner: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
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
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
}

export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface CallSession {
  id: string;
  caller_id: string;
  callee_id: string;
  status: CallStatus;
  offer: RTCSessionDescriptionInit | null;
  answer: RTCSessionDescriptionInit | null;
  caller_candidates: RTCIceCandidateInit[];
  callee_candidates: RTCIceCandidateInit[];
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export type CryptoNetworkId = 'TON' | 'USDT_TRC20' | 'USDT_TON' | 'ETH' | 'BTC' | 'SOL';

export interface CryptoWallet {
  network: CryptoNetworkId;
  label: string;
  symbol: string;
  address: string;
  is_enabled: boolean;
  updated_at: string;
}

export type SbpBankId = 'gazprom' | 'tbank' | 'sber';

export interface SbpBankConfig {
  bank_id: SbpBankId;
  bank_name: string;
  phone: string;
  recipient_name: string;
  is_enabled: boolean;
  updated_at: string;
}

export type StoreOrderStatus = 'awaiting_payment' | 'pending_review' | 'approved' | 'rejected';

export type StoreCategory =
  | 'verification'
  | 'chat_theme'
  | 'ui_theme'
  | 'stickers'
  | 'frame'
  | 'donate';

export interface StoreItem {
  id: string;
  title: string;
  subtitle: string;
  category: StoreCategory;
  priceRub: number;
  priceUsd: number;
  badgeText?: string;
  framePreview?: AvatarFrameId;
  chatThemeId?: ChatThemeId;
  uiThemeId?: UiThemeId;
  stickerPackId?: StickerPackId;
  previewGradient?: string;
  features: string[];
}

export interface StoreOrder {
  id: string;
  order_code: string;
  user_id: string;
  item_id: string;
  item_title: string;
  payment_method?: 'sbp' | 'crypto';
  bank_name?: string | null;
  network: CryptoNetworkId | string;
  wallet_address: string;
  amount_usd: number;
  amount_rub?: number | null;
  crypto_amount: string;
  tx_hash: string | null;
  note: string;
  status: StoreOrderStatus;
  admin_comment: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  buyer?: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
}

export interface UserPerk {
  id: string;
  user_id: string;
  perk_id: string;
  granted_by_order_id: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface Reel {
  id: string;
  author_id: string;
  video_url: string;
  caption: string;
  music_title: string;
  views_count: number;
  created_at: string;
  updated_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
    active_frame?: AvatarFrameId | null;
  };
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
}

export interface ReelComment {
  id: string;
  reel_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> & {
    is_verified?: boolean;
  };
}
