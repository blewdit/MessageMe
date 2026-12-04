-- ============================================================================
-- MessageMe — Полная схема базы данных Supabase, RLS-политики, Storage и Realtime
-- Выполните этот скрипт целиком в Supabase SQL Editor
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ТАБЛИЦЫ
-- ----------------------------------------------------------------------------

-- Профили пользователей
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE,
  full_name text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  avatar_url text,
  cover_url text,
  onboarding_completed boolean NOT NULL DEFAULT false,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_banned boolean NOT NULL DEFAULT false,
  ban_reason text,
  banned_at timestamptz,
  notify_likes boolean NOT NULL DEFAULT true,
  notify_comments boolean NOT NULL DEFAULT true,
  notify_follows boolean NOT NULL DEFAULT true,
  notify_messages boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  show_last_seen boolean NOT NULL DEFAULT true,
  is_pro boolean NOT NULL DEFAULT false,
  pro_until timestamptz,
  active_frame text,
  supporter_badge boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT username_format CHECK (
    username IS NULL OR username ~ '^[a-zA-Z0-9_]{3,24}$'
  ),
  CONSTRAINT full_name_length CHECK (char_length(full_name) <= 80),
  CONSTRAINT bio_length CHECK (char_length(bio) <= 300)
);

-- Публикации (включая фото, MP3 и репосты)
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  image_url text,
  audio_url text,
  audio_title text,
  repost_of_id uuid REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT posts_content_or_media CHECK (
    char_length(trim(content)) > 0
    OR image_url IS NOT NULL
    OR audio_url IS NOT NULL
    OR repost_of_id IS NOT NULL
  ),
  CONSTRAINT posts_content_length CHECK (char_length(content) <= 2000)
);

-- Лайки
CREATE TABLE IF NOT EXISTS public.likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT likes_unique_user_post UNIQUE (post_id, user_id)
);

-- Комментарии
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comments_content_non_empty CHECK (
    char_length(trim(content)) > 0 AND char_length(content) <= 1000
  )
);

-- Подписки
CREATE TABLE IF NOT EXISTS public.follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT follows_unique_pair UNIQUE (follower_id, following_id),
  CONSTRAINT follows_no_self_follow CHECK (follower_id <> following_id)
);

-- Диалоги
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pinned_message_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Участники диалогов
CREATE TABLE IF NOT EXISTS public.conversation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversation_members_unique UNIQUE (conversation_id, user_id)
);

-- Личные сообщения (включая фото и MP3)
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  image_url text,
  audio_url text,
  audio_title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_content_or_media CHECK (
    char_length(trim(content)) > 0 OR image_url IS NOT NULL OR audio_url IS NOT NULL
  ),
  CONSTRAINT messages_content_length CHECK (char_length(content) <= 4000)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'conversations_pinned_message_fkey'
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_pinned_message_fkey
      FOREIGN KEY (pinned_message_id) REFERENCES public.messages(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Скрытие сообщений «Удалить у себя»
CREATE TABLE IF NOT EXISTS public.message_hidden (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

-- Реакции (эмоции) на сообщения
CREATE TABLE IF NOT EXISTS public.message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(trim(emoji)) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_reactions_unique UNIQUE (message_id, user_id, emoji)
);

-- Уведомления
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('follow', 'like', 'comment', 'message', 'repost', 'store')),
  post_id uuid REFERENCES public.posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES public.comments(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. ИНДЕКСЫ
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (lower(username));
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author_created ON public.posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_repost_of ON public.posts (repost_of_id);
CREATE INDEX IF NOT EXISTS idx_likes_post_id ON public.likes (post_id);
CREATE INDEX IF NOT EXISTS idx_likes_user_id ON public.likes (user_id);
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON public.comments (post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_follows_follower ON public.follows (follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON public.follows (following_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_user ON public.conversation_members (user_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_conv ON public.conversation_members (conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON public.messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications (user_id, is_read) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_message_reactions_msg ON public.message_reactions (message_id);
CREATE INDEX IF NOT EXISTS idx_message_reactions_user ON public.message_reactions (user_id);

-- ----------------------------------------------------------------------------
-- 3. ФУНКЦИИ И ТРИГГЕРЫ
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_posts_updated_at ON public.posts;
CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, onboarding_completed, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    false,
    CASE WHEN lower(NEW.email) = 'twiinkmoi@gmail.com' THEN 'admin' ELSE 'user' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.is_admin(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = uid AND role = 'admin' AND is_banned = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_not_banned(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = uid AND is_banned = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_member(conv_id uuid, uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_members
    WHERE conversation_id = conv_id AND user_id = uid
  );
$$;

CREATE OR REPLACE FUNCTION public.get_or_create_direct_conversation(target_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_uid uuid := auth.uid();
  existing_conv_id uuid;
  new_conv_id uuid;
BEGIN
  IF current_uid IS NULL THEN
    RAISE EXCEPTION 'Необходима авторизация';
  END IF;

  IF NOT public.is_not_banned(current_uid) THEN
    RAISE EXCEPTION 'Аккаунт заблокирован';
  END IF;

  IF target_user_id IS NULL OR target_user_id = current_uid THEN
    RAISE EXCEPTION 'Некорректный собеседник';
  END IF;

  SELECT cm1.conversation_id INTO existing_conv_id
  FROM public.conversation_members cm1
  JOIN public.conversation_members cm2
    ON cm1.conversation_id = cm2.conversation_id
  WHERE cm1.user_id = current_uid
    AND cm2.user_id = target_user_id
    AND (
      SELECT count(*) FROM public.conversation_members cm3
      WHERE cm3.conversation_id = cm1.conversation_id
    ) = 2
  LIMIT 1;

  IF existing_conv_id IS NOT NULL THEN
    RETURN existing_conv_id;
  END IF;

  INSERT INTO public.conversations DEFAULT VALUES
  RETURNING id INTO new_conv_id;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (new_conv_id, current_uid), (new_conv_id, target_user_id);

  RETURN new_conv_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_ban_user(target_user_id uuid, reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := auth.uid();
  target_role text;
BEGIN
  IF NOT public.is_admin(caller_id) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;
  IF target_user_id = caller_id THEN
    RAISE EXCEPTION 'Нельзя заблокировать самого себя';
  END IF;
  SELECT role INTO target_role FROM public.profiles WHERE id = target_user_id;
  IF target_role IS NULL THEN
    RAISE EXCEPTION 'Пользователь не найден';
  END IF;
  IF target_role = 'admin' THEN
    RAISE EXCEPTION 'Нельзя заблокировать другого администратора';
  END IF;

  UPDATE public.profiles
  SET is_banned = true, ban_reason = NULLIF(trim(COALESCE(reason, '')), ''), banned_at = now()
  WHERE id = target_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_unban_user(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;
  UPDATE public.profiles
  SET is_banned = false, ban_reason = NULL, banned_at = NULL
  WHERE id = target_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(target_user_id uuid, new_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := auth.uid();
BEGIN
  IF NOT public.is_admin(caller_id) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;
  IF new_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Некорректная роль';
  END IF;
  IF target_user_id = caller_id AND new_role <> 'admin' THEN
    RAISE EXCEPTION 'Нельзя снять права администратора с самого себя';
  END IF;
  UPDATE public.profiles SET role = new_role WHERE id = target_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recipient record;
BEGIN
  UPDATE public.conversations SET updated_at = NEW.created_at WHERE id = NEW.conversation_id;

  UPDATE public.conversation_members
  SET last_read_at = NEW.created_at
  WHERE conversation_id = NEW.conversation_id AND user_id = NEW.sender_id;

  FOR recipient IN
    SELECT cm.user_id, p.notify_messages
    FROM public.conversation_members cm
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.conversation_id = NEW.conversation_id
      AND cm.user_id <> NEW.sender_id
  LOOP
    IF recipient.notify_messages THEN
      INSERT INTO public.notifications (user_id, actor_id, type, conversation_id)
      VALUES (recipient.user_id, NEW.sender_id, 'message', NEW.conversation_id);
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_message ON public.messages;
CREATE TRIGGER trg_on_new_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_message();

CREATE OR REPLACE FUNCTION public.handle_new_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  post_owner uuid;
  should_notify boolean;
BEGIN
  SELECT author_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NULL OR post_owner = NEW.user_id THEN
    RETURN NEW;
  END IF;
  SELECT notify_likes INTO should_notify FROM public.profiles WHERE id = post_owner;
  IF COALESCE(should_notify, true) THEN
    INSERT INTO public.notifications (user_id, actor_id, type, post_id)
    VALUES (post_owner, NEW.user_id, 'like', NEW.post_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_like ON public.likes;
CREATE TRIGGER trg_on_new_like
  AFTER INSERT ON public.likes
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_like();

CREATE OR REPLACE FUNCTION public.handle_new_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  post_owner uuid;
  should_notify boolean;
BEGIN
  SELECT author_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NULL OR post_owner = NEW.author_id THEN
    RETURN NEW;
  END IF;
  SELECT notify_comments INTO should_notify FROM public.profiles WHERE id = post_owner;
  IF COALESCE(should_notify, true) THEN
    INSERT INTO public.notifications (user_id, actor_id, type, post_id, comment_id)
    VALUES (post_owner, NEW.author_id, 'comment', NEW.post_id, NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_comment ON public.comments;
CREATE TRIGGER trg_on_new_comment
  AFTER INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_comment();

CREATE OR REPLACE FUNCTION public.handle_new_follow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  should_notify boolean;
BEGIN
  SELECT notify_follows INTO should_notify FROM public.profiles WHERE id = NEW.following_id;
  IF COALESCE(should_notify, true) THEN
    INSERT INTO public.notifications (user_id, actor_id, type)
    VALUES (NEW.following_id, NEW.follower_id, 'follow');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_follow ON public.follows;
CREATE TRIGGER trg_on_new_follow
  AFTER INSERT ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_follow();

CREATE OR REPLACE FUNCTION public.handle_new_repost()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  orig_owner uuid;
BEGIN
  IF NEW.repost_of_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT author_id INTO orig_owner FROM public.posts WHERE id = NEW.repost_of_id;
  IF orig_owner IS NULL OR orig_owner = NEW.author_id THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.notifications (user_id, actor_id, type, post_id)
  VALUES (orig_owner, NEW.author_id, 'repost', NEW.repost_of_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_repost ON public.posts;
CREATE TRIGGER trg_on_new_repost
  AFTER INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_repost();

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id AND public.is_not_banned(auth.uid()))
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_banned = (SELECT p.is_banned FROM public.profiles p WHERE p.id = auth.uid())
    AND is_pro = (SELECT p.is_pro FROM public.profiles p WHERE p.id = auth.uid())
    AND pro_until IS NOT DISTINCT FROM (SELECT p.pro_until FROM public.profiles p WHERE p.id = auth.uid())
    AND supporter_badge = (SELECT p.supporter_badge FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "posts_select_authenticated" ON public.posts;
CREATE POLICY "posts_select_authenticated"
  ON public.posts FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "posts_insert_own" ON public.posts;
CREATE POLICY "posts_insert_own"
  ON public.posts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
CREATE POLICY "posts_update_own"
  ON public.posts FOR UPDATE TO authenticated
  USING (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "posts_delete_own" ON public.posts;
CREATE POLICY "posts_delete_own"
  ON public.posts FOR DELETE TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "likes_select_authenticated" ON public.likes;
CREATE POLICY "likes_select_authenticated"
  ON public.likes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "likes_insert_own" ON public.likes;
CREATE POLICY "likes_insert_own"
  ON public.likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "likes_delete_own" ON public.likes;
CREATE POLICY "likes_delete_own"
  ON public.likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_select_authenticated" ON public.comments;
CREATE POLICY "comments_select_authenticated"
  ON public.comments FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "comments_insert_own" ON public.comments;
CREATE POLICY "comments_insert_own"
  ON public.comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "comments_delete_own" ON public.comments;
CREATE POLICY "comments_delete_own"
  ON public.comments FOR DELETE TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "follows_select_authenticated" ON public.follows;
CREATE POLICY "follows_select_authenticated"
  ON public.follows FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "follows_insert_own" ON public.follows;
CREATE POLICY "follows_insert_own"
  ON public.follows FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = follower_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "follows_delete_own" ON public.follows;
CREATE POLICY "follows_delete_own"
  ON public.follows FOR DELETE TO authenticated USING (auth.uid() = follower_id);

ALTER TABLE public.message_hidden ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conversations_select_member" ON public.conversations;
CREATE POLICY "conversations_select_member"
  ON public.conversations FOR SELECT TO authenticated
  USING (public.is_conversation_member(id, auth.uid()));

DROP POLICY IF EXISTS "conversations_update_member" ON public.conversations;
CREATE POLICY "conversations_update_member"
  ON public.conversations FOR UPDATE TO authenticated
  USING (
    public.is_conversation_member(id, auth.uid())
    AND public.is_not_banned(auth.uid())
  )
  WITH CHECK (
    public.is_conversation_member(id, auth.uid())
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "conv_members_select_member" ON public.conversation_members;
CREATE POLICY "conv_members_select_member"
  ON public.conversation_members FOR SELECT TO authenticated
  USING (public.is_conversation_member(conversation_id, auth.uid()));

DROP POLICY IF EXISTS "conv_members_update_own" ON public.conversation_members;
CREATE POLICY "conv_members_update_own"
  ON public.conversation_members FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "messages_select_member" ON public.messages;
CREATE POLICY "messages_select_member"
  ON public.messages FOR SELECT TO authenticated
  USING (
    public.is_conversation_member(conversation_id, auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.message_hidden mh
      WHERE mh.message_id = id AND mh.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "messages_insert_member" ON public.messages;
CREATE POLICY "messages_insert_member"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND public.is_not_banned(auth.uid())
    AND public.is_conversation_member(conversation_id, auth.uid())
  );

DROP POLICY IF EXISTS "messages_delete_member" ON public.messages;
CREATE POLICY "messages_delete_member"
  ON public.messages FOR DELETE TO authenticated
  USING (
    (public.is_conversation_member(conversation_id, auth.uid()) AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "message_hidden_select_own" ON public.message_hidden;
CREATE POLICY "message_hidden_select_own"
  ON public.message_hidden FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "message_hidden_insert_own" ON public.message_hidden;
CREATE POLICY "message_hidden_insert_own"
  ON public.message_hidden FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id
        AND public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "message_hidden_delete_own" ON public.message_hidden;
CREATE POLICY "message_hidden_delete_own"
  ON public.message_hidden FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.conversations REPLICA IDENTITY FULL;
ALTER TABLE public.conversation_members REPLICA IDENTITY FULL;
ALTER TABLE public.message_reactions REPLICA IDENTITY FULL;

DROP POLICY IF EXISTS "message_reactions_select_member" ON public.message_reactions;
CREATE POLICY "message_reactions_select_member"
  ON public.message_reactions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id
        AND public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "message_reactions_insert_member" ON public.message_reactions;
CREATE POLICY "message_reactions_insert_member"
  ON public.message_reactions FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_not_banned(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id
        AND public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "message_reactions_delete_own" ON public.message_reactions;
CREATE POLICY "message_reactions_delete_own"
  ON public.message_reactions FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own"
  ON public.notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. SUPABASE STORAGE BUCKETS И ПОЛИТИКИ
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('covers', 'covers', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('post-images', 'post-images', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('chat-images', 'chat-images', true, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('audio-files', 'audio-files', true, 15728640, ARRAY['audio/mpeg', 'audio/mp3'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "storage_public_read" ON storage.objects;
CREATE POLICY "storage_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files'));

DROP POLICY IF EXISTS "storage_authenticated_upload" ON storage.objects;
CREATE POLICY "storage_authenticated_upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files')
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "storage_authenticated_delete" ON storage.objects;
CREATE POLICY "storage_authenticated_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 6. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'posts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.posts;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'message_reactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'conversations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'conversation_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_members;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. TELEGRAM-КАНАЛЫ (КАНАЛЫ, ПОСТЫ, ПРОСМОТРЫ, РЕАКЦИИ, КОММЕНТАРИИ)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 80),
  handle text NOT NULL CHECK (handle ~ '^[a-zA-Z0-9_]{3,30}$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  avatar_url text,
  cover_url text,
  allow_comments boolean NOT NULL DEFAULT true,
  is_verified boolean NOT NULL DEFAULT false,
  pinned_post_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_channels_handle_lower ON public.channels (lower(handle));
CREATE INDEX IF NOT EXISTS idx_channels_owner ON public.channels (owner_id);
CREATE INDEX IF NOT EXISTS idx_channels_created_at ON public.channels (created_at DESC);

CREATE TABLE IF NOT EXISTS public.channel_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channel_subscribers_unique UNIQUE (channel_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_channel_subscribers_channel ON public.channel_subscribers (channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_subscribers_user ON public.channel_subscribers (user_id);

CREATE TABLE IF NOT EXISTS public.channel_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 4000),
  image_url text,
  audio_url text,
  audio_title text,
  views_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channel_posts_content_or_media CHECK (
    char_length(trim(content)) > 0 OR image_url IS NOT NULL OR audio_url IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_channel_posts_channel_created ON public.channel_posts (channel_id, created_at ASC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'channels_pinned_post_fkey'
  ) THEN
    ALTER TABLE public.channels
      ADD CONSTRAINT channels_pinned_post_fkey
      FOREIGN KEY (pinned_post_id) REFERENCES public.channel_posts(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.channel_post_views (
  post_id uuid NOT NULL REFERENCES public.channel_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.channel_post_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.channel_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(trim(emoji)) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channel_post_reactions_unique UNIQUE (post_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_channel_post_reactions_post ON public.channel_post_reactions (post_id);
ALTER TABLE public.channel_post_reactions REPLICA IDENTITY FULL;

CREATE TABLE IF NOT EXISTS public.channel_post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.channel_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) > 0 AND char_length(content) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channel_post_comments_post_created ON public.channel_post_comments (post_id, created_at ASC);

DROP TRIGGER IF EXISTS trg_channels_updated_at ON public.channels;
CREATE TRIGGER trg_channels_updated_at
  BEFORE UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_channel_posts_updated_at ON public.channel_posts;
CREATE TRIGGER trg_channel_posts_updated_at
  BEFORE UPDATE ON public.channel_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_channel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.channel_subscribers (channel_id, user_id)
  VALUES (NEW.id, NEW.owner_id)
  ON CONFLICT (channel_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_channel ON public.channels;
CREATE TRIGGER trg_on_new_channel
  AFTER INSERT ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_channel();

CREATE OR REPLACE FUNCTION public.handle_new_channel_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.channels SET updated_at = NEW.created_at WHERE id = NEW.channel_id;
  INSERT INTO public.channel_post_views (post_id, user_id)
  VALUES (NEW.id, NEW.author_id)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_new_channel_post ON public.channel_posts;
CREATE TRIGGER trg_on_new_channel_post
  AFTER INSERT ON public.channel_posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_channel_post();

CREATE OR REPLACE FUNCTION public.record_channel_post_views(p_post_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  pid uuid;
BEGIN
  IF uid IS NULL OR p_post_ids IS NULL THEN
    RETURN;
  END IF;

  FOREACH pid IN ARRAY p_post_ids LOOP
    INSERT INTO public.channel_post_views (post_id, user_id)
    VALUES (pid, uid)
    ON CONFLICT DO NOTHING;

    IF FOUND THEN
      UPDATE public.channel_posts
      SET views_count = GREATEST(views_count, 0) + 1
      WHERE id = pid;
    END IF;
  END LOOP;
END;
$$;

ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_post_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_post_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_post_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "channels_select_authenticated" ON public.channels;
CREATE POLICY "channels_select_authenticated"
  ON public.channels FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "channels_insert_owner" ON public.channels;
CREATE POLICY "channels_insert_owner"
  ON public.channels FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "channels_update_owner" ON public.channels;
DROP POLICY IF EXISTS "channels_update_owner_or_admin" ON public.channels;
CREATE POLICY "channels_update_owner_or_admin"
  ON public.channels FOR UPDATE TO authenticated
  USING (
    (auth.uid() = owner_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  )
  WITH CHECK (
    (
      (auth.uid() = owner_id AND public.is_not_banned(auth.uid()))
      AND is_verified = (SELECT c.is_verified FROM public.channels c WHERE c.id = id)
    )
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "channels_delete_owner_or_admin" ON public.channels;
CREATE POLICY "channels_delete_owner_or_admin"
  ON public.channels FOR DELETE TO authenticated
  USING (
    (auth.uid() = owner_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "channel_subscribers_select_authenticated" ON public.channel_subscribers;
CREATE POLICY "channel_subscribers_select_authenticated"
  ON public.channel_subscribers FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "channel_subscribers_insert_own" ON public.channel_subscribers;
CREATE POLICY "channel_subscribers_insert_own"
  ON public.channel_subscribers FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "channel_subscribers_delete_own" ON public.channel_subscribers;
CREATE POLICY "channel_subscribers_delete_own"
  ON public.channel_subscribers FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "channel_posts_select_authenticated" ON public.channel_posts;
CREATE POLICY "channel_posts_select_authenticated"
  ON public.channel_posts FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "channel_posts_insert_owner" ON public.channel_posts;
CREATE POLICY "channel_posts_insert_owner"
  ON public.channel_posts FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND public.is_not_banned(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = channel_id AND c.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "channel_posts_update_owner" ON public.channel_posts;
CREATE POLICY "channel_posts_update_owner"
  ON public.channel_posts FOR UPDATE TO authenticated
  USING (
    auth.uid() = author_id
    AND public.is_not_banned(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = channel_id AND c.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = author_id
    AND public.is_not_banned(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = channel_id AND c.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "channel_posts_delete_owner_or_admin" ON public.channel_posts;
CREATE POLICY "channel_posts_delete_owner_or_admin"
  ON public.channel_posts FOR DELETE TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "channel_post_views_select_authenticated" ON public.channel_post_views;
CREATE POLICY "channel_post_views_select_authenticated"
  ON public.channel_post_views FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "channel_post_views_insert_own" ON public.channel_post_views;
CREATE POLICY "channel_post_views_insert_own"
  ON public.channel_post_views FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "channel_post_reactions_select_authenticated" ON public.channel_post_reactions;
CREATE POLICY "channel_post_reactions_select_authenticated"
  ON public.channel_post_reactions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "channel_post_reactions_insert_own" ON public.channel_post_reactions;
CREATE POLICY "channel_post_reactions_insert_own"
  ON public.channel_post_reactions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "channel_post_reactions_delete_own" ON public.channel_post_reactions;
CREATE POLICY "channel_post_reactions_delete_own"
  ON public.channel_post_reactions FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "channel_post_comments_select_authenticated" ON public.channel_post_comments;
CREATE POLICY "channel_post_comments_select_authenticated"
  ON public.channel_post_comments FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "channel_post_comments_insert_allowed" ON public.channel_post_comments;
CREATE POLICY "channel_post_comments_insert_allowed"
  ON public.channel_post_comments FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND public.is_not_banned(auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.channel_posts cp
      JOIN public.channels c ON c.id = cp.channel_id
      WHERE cp.id = post_id AND c.allow_comments = true
    )
  );

DROP POLICY IF EXISTS "channel_post_comments_delete_allowed" ON public.channel_post_comments;
CREATE POLICY "channel_post_comments_delete_allowed"
  ON public.channel_post_comments FOR DELETE TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR EXISTS (
      SELECT 1
      FROM public.channel_posts cp
      JOIN public.channels c ON c.id = cp.channel_id
      WHERE cp.id = post_id AND c.owner_id = auth.uid()
    )
    OR public.is_admin(auth.uid())
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'channels'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.channels;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'channel_posts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.channel_posts;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'channel_post_reactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.channel_post_reactions;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'channel_post_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.channel_post_comments;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 8. АУДИОЗВОНКИ МЕЖДУ ДРУЗЬЯМИ И МАГАЗИН ДОНАТОВ С КРИПТОКОШЕЛЬКОМ
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.are_friends(u1 uuid, u2 uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u1 IS NOT NULL
    AND u2 IS NOT NULL
    AND u1 <> u2
    AND EXISTS (SELECT 1 FROM public.follows WHERE follower_id = u1 AND following_id = u2)
    AND EXISTS (SELECT 1 FROM public.follows WHERE follower_id = u2 AND following_id = u1);
$$;

CREATE TABLE IF NOT EXISTS public.call_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  callee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'active', 'ended', 'declined', 'missed')),
  offer jsonb,
  answer jsonb,
  caller_candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  callee_candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT call_sessions_diff_users CHECK (caller_id <> callee_id)
);

CREATE INDEX IF NOT EXISTS idx_call_sessions_caller ON public.call_sessions (caller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_callee ON public.call_sessions (callee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON public.call_sessions (status);

DROP TRIGGER IF EXISTS trg_call_sessions_updated_at ON public.call_sessions;
CREATE TRIGGER trg_call_sessions_updated_at
  BEFORE UPDATE ON public.call_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.call_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "call_sessions_select_participant" ON public.call_sessions;
CREATE POLICY "call_sessions_select_participant"
  ON public.call_sessions FOR SELECT TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id);

DROP POLICY IF EXISTS "call_sessions_insert_friend" ON public.call_sessions;
CREATE POLICY "call_sessions_insert_friend"
  ON public.call_sessions FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = caller_id
    AND public.is_not_banned(auth.uid())
    AND public.are_friends(caller_id, callee_id)
  );

DROP POLICY IF EXISTS "call_sessions_update_participant" ON public.call_sessions;
CREATE POLICY "call_sessions_update_participant"
  ON public.call_sessions FOR UPDATE TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id)
  WITH CHECK (auth.uid() = caller_id OR auth.uid() = callee_id);

CREATE OR REPLACE FUNCTION public.append_call_ice_candidate(
  p_call_id uuid,
  p_role text,
  p_candidate jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  rec record;
BEGIN
  IF uid IS NULL OR p_candidate IS NULL THEN
    RETURN;
  END IF;
  SELECT caller_id, callee_id INTO rec FROM public.call_sessions WHERE id = p_call_id;
  IF rec IS NULL THEN
    RETURN;
  END IF;
  IF p_role = 'caller' AND rec.caller_id = uid THEN
    UPDATE public.call_sessions
    SET caller_candidates = COALESCE(caller_candidates, '[]'::jsonb) || jsonb_build_array(p_candidate)
    WHERE id = p_call_id;
  ELSIF p_role = 'callee' AND rec.callee_id = uid THEN
    UPDATE public.call_sessions
    SET callee_candidates = COALESCE(callee_candidates, '[]'::jsonb) || jsonb_build_array(p_candidate)
    WHERE id = p_call_id;
  END IF;
END;
$$;

ALTER TABLE public.call_sessions REPLICA IDENTITY FULL;

CREATE TABLE IF NOT EXISTS public.crypto_wallets (
  network text PRIMARY KEY,
  label text NOT NULL,
  symbol text NOT NULL,
  address text NOT NULL DEFAULT '',
  is_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_crypto_wallets_updated_at ON public.crypto_wallets;
CREATE TRIGGER trg_crypto_wallets_updated_at
  BEFORE UPDATE ON public.crypto_wallets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.crypto_wallets (network, label, symbol, address, is_enabled)
VALUES
  ('TON', 'TON (Tonkeeper / Telegram Wallet)', 'TON', '', false),
  ('USDT_TRC20', 'USDT (Сеть TRC-20 / Tron)', 'USDT', '', false),
  ('USDT_TON', 'USDT (Сеть TON)', 'USDT', '', false),
  ('ETH', 'Ethereum (ERC-20 / ETH)', 'ETH', '', false),
  ('BTC', 'Bitcoin (BTC)', 'BTC', '', false),
  ('SOL', 'Solana (SOL)', 'SOL', '', false)
ON CONFLICT (network) DO NOTHING;

ALTER TABLE public.crypto_wallets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crypto_wallets_select_authenticated" ON public.crypto_wallets;
CREATE POLICY "crypto_wallets_select_authenticated"
  ON public.crypto_wallets FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "crypto_wallets_admin_all" ON public.crypto_wallets;
CREATE POLICY "crypto_wallets_admin_all"
  ON public.crypto_wallets FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.store_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  item_title text NOT NULL,
  network text NOT NULL,
  wallet_address text NOT NULL,
  amount_usd numeric(10, 2) NOT NULL CHECK (amount_usd > 0),
  crypto_amount text NOT NULL,
  tx_hash text,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  status text NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN ('awaiting_payment', 'pending_review', 'approved', 'rejected')),
  admin_comment text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_orders_user ON public.store_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_orders_status ON public.store_orders (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_store_orders_updated_at ON public.store_orders;
CREATE TRIGGER trg_store_orders_updated_at
  BEFORE UPDATE ON public.store_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.store_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "store_orders_select_own_or_admin" ON public.store_orders;
CREATE POLICY "store_orders_select_own_or_admin"
  ON public.store_orders FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "store_orders_insert_own" ON public.store_orders;
CREATE POLICY "store_orders_insert_own"
  ON public.store_orders FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'awaiting_payment'
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "store_orders_update_submit_tx" ON public.store_orders;
CREATE POLICY "store_orders_update_submit_tx"
  ON public.store_orders FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND status IN ('awaiting_payment', 'pending_review'))
  WITH CHECK (auth.uid() = user_id AND status = 'pending_review' AND reviewed_by IS NULL);

CREATE TABLE IF NOT EXISTS public.user_perks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  perk_id text NOT NULL,
  granted_by_order_id uuid REFERENCES public.store_orders(id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_perks_unique UNIQUE (user_id, perk_id)
);

CREATE INDEX IF NOT EXISTS idx_user_perks_user ON public.user_perks (user_id);

ALTER TABLE public.user_perks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_perks_select_authenticated" ON public.user_perks;
CREATE POLICY "user_perks_select_authenticated"
  ON public.user_perks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "user_perks_admin_write" ON public.user_perks;
CREATE POLICY "user_perks_admin_write"
  ON public.user_perks FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.admin_review_store_order(
  p_order_id uuid,
  p_approve boolean,
  p_comment text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := auth.uid();
  ord record;
  frame_name text;
  next_pro_until timestamptz;
BEGIN
  IF NOT public.is_admin(caller_id) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;

  SELECT * INTO ord FROM public.store_orders WHERE id = p_order_id FOR UPDATE;
  IF ord IS NULL THEN
    RAISE EXCEPTION 'Заказ не найден';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.store_orders
    SET status = 'rejected',
        admin_comment = NULLIF(trim(COALESCE(p_comment, '')), ''),
        reviewed_by = caller_id,
        reviewed_at = now()
    WHERE id = p_order_id;
    INSERT INTO public.notifications (user_id, actor_id, type) VALUES (ord.user_id, caller_id, 'store');
    RETURN;
  END IF;

  UPDATE public.store_orders
  SET status = 'approved',
      admin_comment = NULLIF(trim(COALESCE(p_comment, '')), ''),
      reviewed_by = caller_id,
      reviewed_at = now()
  WHERE id = p_order_id;

  IF ord.item_id = 'pro_30d' THEN
    next_pro_until := now() + interval '30 days';
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'pro_30d', ord.id, next_pro_until)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET expires_at = GREATEST(COALESCE(user_perks.expires_at, now()), now()) + interval '30 days',
                  granted_by_order_id = ord.id;
    UPDATE public.profiles
    SET is_pro = true,
        pro_until = GREATEST(COALESCE(pro_until, now()), now()) + interval '30 days',
        supporter_badge = true
    WHERE id = ord.user_id;
  ELSIF ord.item_id = 'pro_forever' THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'pro_forever', ord.id, NULL)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET expires_at = NULL, granted_by_order_id = ord.id;
    UPDATE public.profiles SET is_pro = true, pro_until = NULL, supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id IN ('frame_gold', 'frame_neon', 'frame_emerald', 'frame_fire') THEN
    frame_name := replace(ord.item_id, 'frame_', '');
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, ord.item_id, ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET active_frame = frame_name, supporter_badge = true WHERE id = ord.user_id;
  ELSE
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'supporter', ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET supporter_badge = true WHERE id = ord.user_id;
  END IF;

  INSERT INTO public.notifications (user_id, actor_id, type) VALUES (ord.user_id, caller_id, 'store');
END;
$$;

CREATE OR REPLACE FUNCTION public.equip_avatar_frame(p_frame text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  has_access boolean := false;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Необходима авторизация';
  END IF;
  IF p_frame IS NULL OR trim(p_frame) = '' THEN
    UPDATE public.profiles SET active_frame = NULL WHERE id = uid;
    RETURN;
  END IF;
  IF p_frame NOT IN ('gold', 'neon', 'emerald', 'fire') THEN
    RAISE EXCEPTION 'Неизвестная рамка аватара';
  END IF;
  SELECT (
    public.is_admin(uid)
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = uid AND is_pro = true AND (pro_until IS NULL OR pro_until > now()))
    OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = 'frame_' || p_frame)
  ) INTO has_access;
  IF NOT has_access THEN
    RAISE EXCEPTION 'Эта рамка ещё не разблокирована';
  END IF;
  UPDATE public.profiles SET active_frame = p_frame WHERE id = uid;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'call_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.call_sessions;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'store_orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.store_orders;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 9. ВЕРИФИКАЦИЯ, ТЕМЫ, СБП, ГОЛОСОВЫЕ/ВИДЕОСООБЩЕНИЯ, СТИКЕРЫ И РИЛСЫ (v7)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS chat_theme text,
  ADD COLUMN IF NOT EXISTS ui_theme text;

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id AND public.is_not_banned(auth.uid()))
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_banned = (SELECT p.is_banned FROM public.profiles p WHERE p.id = auth.uid())
    AND is_pro = (SELECT p.is_pro FROM public.profiles p WHERE p.id = auth.uid())
    AND pro_until IS NOT DISTINCT FROM (SELECT p.pro_until FROM public.profiles p WHERE p.id = auth.uid())
    AND supporter_badge = (SELECT p.supporter_badge FROM public.profiles p WHERE p.id = auth.uid())
    AND is_verified = (SELECT p.is_verified FROM public.profiles p WHERE p.id = auth.uid())
    AND chat_theme IS NOT DISTINCT FROM (SELECT p.chat_theme FROM public.profiles p WHERE p.id = auth.uid())
    AND ui_theme IS NOT DISTINCT FROM (SELECT p.ui_theme FROM public.profiles p WHERE p.id = auth.uid())
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('voice-notes', 'voice-notes', true, 10485760, ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav']),
  ('video-notes', 'video-notes', true, 26214400, ARRAY['video/webm', 'video/mp4', 'video/quicktime']),
  ('reels-videos', 'reels-videos', true, 62914560, ARRAY['video/mp4', 'video/webm', 'video/quicktime'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "storage_public_read" ON storage.objects;
CREATE POLICY "storage_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files', 'voice-notes', 'video-notes', 'reels-videos'));

DROP POLICY IF EXISTS "storage_authenticated_upload" ON storage.objects;
CREATE POLICY "storage_authenticated_upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files', 'voice-notes', 'video-notes', 'reels-videos')
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "storage_authenticated_delete" ON storage.objects;
CREATE POLICY "storage_authenticated_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files', 'voice-notes', 'video-notes', 'reels-videos')
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin(auth.uid()))
  );

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS voice_url text,
  ADD COLUMN IF NOT EXISTS voice_duration integer,
  ADD COLUMN IF NOT EXISTS video_note_url text,
  ADD COLUMN IF NOT EXISTS video_note_duration integer,
  ADD COLUMN IF NOT EXISTS sticker_id text;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_content_or_media;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_content_or_media CHECK (
    char_length(trim(content)) > 0
    OR image_url IS NOT NULL
    OR audio_url IS NOT NULL
    OR voice_url IS NOT NULL
    OR video_note_url IS NOT NULL
    OR sticker_id IS NOT NULL
  );

CREATE TABLE IF NOT EXISTS public.sbp_banks (
  bank_id text PRIMARY KEY,
  bank_name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  recipient_name text NOT NULL DEFAULT '',
  is_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_sbp_banks_updated_at ON public.sbp_banks;
CREATE TRIGGER trg_sbp_banks_updated_at
  BEFORE UPDATE ON public.sbp_banks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.sbp_banks (bank_id, bank_name, phone, recipient_name, is_enabled)
VALUES
  ('gazprom', 'Газпромбанк', '', '', false),
  ('tbank', 'Т-Банк (Тинькофф)', '', '', false),
  ('sber', 'Сбербанк', '', '', false)
ON CONFLICT (bank_id) DO NOTHING;

ALTER TABLE public.sbp_banks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sbp_banks_select_authenticated" ON public.sbp_banks;
CREATE POLICY "sbp_banks_select_authenticated"
  ON public.sbp_banks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sbp_banks_admin_all" ON public.sbp_banks;
CREATE POLICY "sbp_banks_admin_all"
  ON public.sbp_banks FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

ALTER TABLE public.store_orders
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'sbp',
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS amount_rub numeric(10, 2);

ALTER TABLE public.store_orders DROP CONSTRAINT IF EXISTS store_orders_amount_usd_check;
ALTER TABLE public.store_orders
  ADD CONSTRAINT store_orders_amount_usd_check CHECK (amount_usd >= 0);

CREATE OR REPLACE FUNCTION public.admin_review_store_order(
  p_order_id uuid,
  p_approve boolean,
  p_comment text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_id uuid := auth.uid();
  ord record;
  frame_name text;
  next_pro_until timestamptz;
BEGIN
  IF NOT public.is_admin(caller_id) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;

  SELECT * INTO ord FROM public.store_orders WHERE id = p_order_id FOR UPDATE;
  IF ord IS NULL THEN
    RAISE EXCEPTION 'Заказ не найден';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.store_orders
    SET status = 'rejected',
        admin_comment = NULLIF(trim(COALESCE(p_comment, '')), ''),
        reviewed_by = caller_id,
        reviewed_at = now()
    WHERE id = p_order_id;
    INSERT INTO public.notifications (user_id, actor_id, type) VALUES (ord.user_id, caller_id, 'store');
    RETURN;
  END IF;

  UPDATE public.store_orders
  SET status = 'approved',
      admin_comment = NULLIF(trim(COALESCE(p_comment, '')), ''),
      reviewed_by = caller_id,
      reviewed_at = now()
  WHERE id = p_order_id;

  IF ord.item_id = 'verify_account' THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'verify_account', ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET is_verified = true, supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id IN ('chat_cosmos', 'chat_emerald', 'chat_sunset', 'chat_midnight') THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, ord.item_id, ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET chat_theme = ord.item_id, supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id IN ('ui_aurora', 'ui_obsidian', 'ui_rose', 'ui_cyberblue') THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, ord.item_id, ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET ui_theme = ord.item_id, supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id IN ('stickers_cats', 'stickers_memes', 'stickers_neon') THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, ord.item_id, ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id IN ('frame_gold', 'frame_neon', 'frame_emerald', 'frame_fire') THEN
    frame_name := replace(ord.item_id, 'frame_', '');
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, ord.item_id, ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET active_frame = frame_name, supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id = 'pro_30d' THEN
    next_pro_until := now() + interval '30 days';
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'pro_30d', ord.id, next_pro_until)
    ON CONFLICT (user_id, perk_id)
    DO UPDATE SET expires_at = GREATEST(COALESCE(user_perks.expires_at, now()), now()) + interval '30 days',
                  granted_by_order_id = ord.id;
    UPDATE public.profiles SET is_pro = true, pro_until = GREATEST(COALESCE(pro_until, now()), now()) + interval '30 days', supporter_badge = true WHERE id = ord.user_id;
  ELSIF ord.item_id = 'pro_forever' THEN
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'pro_forever', ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET expires_at = NULL, granted_by_order_id = ord.id;
    UPDATE public.profiles SET is_pro = true, pro_until = NULL, supporter_badge = true WHERE id = ord.user_id;
  ELSE
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'supporter', ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET supporter_badge = true WHERE id = ord.user_id;
  END IF;

  INSERT INTO public.notifications (user_id, actor_id, type) VALUES (ord.user_id, caller_id, 'store');
END;
$$;

CREATE OR REPLACE FUNCTION public.equip_user_cosmetic(p_type text, p_value text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  has_access boolean := false;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Необходима авторизация';
  END IF;
  IF p_type = 'frame' THEN
    IF p_value IS NULL OR trim(p_value) = '' THEN
      UPDATE public.profiles SET active_frame = NULL WHERE id = uid; RETURN;
    END IF;
    IF p_value NOT IN ('gold', 'neon', 'emerald', 'fire') THEN RAISE EXCEPTION 'Неизвестная рамка аватара'; END IF;
    SELECT (public.is_admin(uid) OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = 'frame_' || p_value)) INTO has_access;
    IF NOT has_access THEN RAISE EXCEPTION 'Эта рамка ещё не разблокирована'; END IF;
    UPDATE public.profiles SET active_frame = p_value WHERE id = uid;
  ELSIF p_type = 'chat_theme' THEN
    IF p_value IS NULL OR trim(p_value) = '' THEN
      UPDATE public.profiles SET chat_theme = NULL WHERE id = uid; RETURN;
    END IF;
    IF p_value NOT IN ('chat_cosmos', 'chat_emerald', 'chat_sunset', 'chat_midnight') THEN RAISE EXCEPTION 'Неизвестное оформление чата'; END IF;
    SELECT (public.is_admin(uid) OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = p_value)) INTO has_access;
    IF NOT has_access THEN RAISE EXCEPTION 'Это оформление чата ещё не разблокировано'; END IF;
    UPDATE public.profiles SET chat_theme = p_value WHERE id = uid;
  ELSIF p_type = 'ui_theme' THEN
    IF p_value IS NULL OR trim(p_value) = '' THEN
      UPDATE public.profiles SET ui_theme = NULL WHERE id = uid; RETURN;
    END IF;
    IF p_value NOT IN ('ui_aurora', 'ui_obsidian', 'ui_rose', 'ui_cyberblue') THEN RAISE EXCEPTION 'Неизвестный интерфейс'; END IF;
    SELECT (public.is_admin(uid) OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = p_value)) INTO has_access;
    IF NOT has_access THEN RAISE EXCEPTION 'Этот интерфейс ещё не разблокирован'; END IF;
    UPDATE public.profiles SET ui_theme = p_value WHERE id = uid;
  ELSE
    RAISE EXCEPTION 'Некорректный тип оформления';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_verified(target_user_id uuid, p_verified boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Доступ запрещён: требуются права администратора';
  END IF;
  UPDATE public.profiles SET is_verified = p_verified WHERE id = target_user_id;
END;
$$;

CREATE TABLE IF NOT EXISTS public.reels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  video_url text NOT NULL,
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  music_title text NOT NULL DEFAULT 'Оригинальный звук' CHECK (char_length(music_title) <= 120),
  views_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reels_created_at ON public.reels (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reels_author ON public.reels (author_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_reels_updated_at ON public.reels;
CREATE TRIGGER trg_reels_updated_at
  BEFORE UPDATE ON public.reels
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.reel_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reel_id uuid NOT NULL REFERENCES public.reels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reel_likes_unique UNIQUE (reel_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reel_likes_reel ON public.reel_likes (reel_id);

CREATE TABLE IF NOT EXISTS public.reel_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reel_id uuid NOT NULL REFERENCES public.reels(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) > 0 AND char_length(content) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reel_comments_reel_created ON public.reel_comments (reel_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.increment_reel_views(p_reel_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  UPDATE public.reels SET views_count = GREATEST(views_count, 0) + 1 WHERE id = p_reel_id;
END;
$$;

ALTER TABLE public.reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reels_select_authenticated" ON public.reels;
CREATE POLICY "reels_select_authenticated" ON public.reels FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "reels_insert_own" ON public.reels;
CREATE POLICY "reels_insert_own" ON public.reels FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));
DROP POLICY IF EXISTS "reels_delete_own_or_admin" ON public.reels;
CREATE POLICY "reels_delete_own_or_admin" ON public.reels FOR DELETE TO authenticated USING ((auth.uid() = author_id AND public.is_not_banned(auth.uid())) OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "reel_likes_select_authenticated" ON public.reel_likes;
CREATE POLICY "reel_likes_select_authenticated" ON public.reel_likes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "reel_likes_insert_own" ON public.reel_likes;
CREATE POLICY "reel_likes_insert_own" ON public.reel_likes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.is_not_banned(auth.uid()));
DROP POLICY IF EXISTS "reel_likes_delete_own" ON public.reel_likes;
CREATE POLICY "reel_likes_delete_own" ON public.reel_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "reel_comments_select_authenticated" ON public.reel_comments;
CREATE POLICY "reel_comments_select_authenticated" ON public.reel_comments FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "reel_comments_insert_own" ON public.reel_comments;
CREATE POLICY "reel_comments_insert_own" ON public.reel_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));
DROP POLICY IF EXISTS "reel_comments_delete_own_or_admin" ON public.reel_comments;
CREATE POLICY "reel_comments_delete_own_or_admin" ON public.reel_comments FOR DELETE TO authenticated USING ((auth.uid() = author_id AND public.is_not_banned(auth.uid())) OR public.is_admin(auth.uid()));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reels') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reels;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reel_comments') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reel_comments;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sbp_banks') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sbp_banks;
  END IF;
END $$;



