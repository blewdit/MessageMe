-- ============================================================================
-- MessageMe v4 Migration — Telegram-каналы (каналы, посты, реакции, комментарии, просмотры)
-- Выполните этот скрипт в Supabase SQL Editor (безопасно для повторного запуска)
-- ============================================================================

-- 1. Таблица каналов
CREATE TABLE IF NOT EXISTS public.channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 80),
  handle text NOT NULL CHECK (handle ~ '^[a-zA-Z0-9_]{3,30}$'),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 400),
  avatar_url text,
  cover_url text,
  allow_comments boolean NOT NULL DEFAULT true,
  pinned_post_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_channels_handle_lower ON public.channels (lower(handle));
CREATE INDEX IF NOT EXISTS idx_channels_owner ON public.channels (owner_id);
CREATE INDEX IF NOT EXISTS idx_channels_created_at ON public.channels (created_at DESC);

-- 2. Подписчики каналов
CREATE TABLE IF NOT EXISTS public.channel_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channel_subscribers_unique UNIQUE (channel_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_channel_subscribers_channel ON public.channel_subscribers (channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_subscribers_user ON public.channel_subscribers (user_id);

-- 3. Публикации внутри каналов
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

-- Добавляем внешний ключ для закреплённого поста (безопасно при повторном запуске)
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

-- 4. Уникальные просмотры постов канала
CREATE TABLE IF NOT EXISTS public.channel_post_views (
  post_id uuid NOT NULL REFERENCES public.channel_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

-- 5. Реакции на посты каналов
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

-- 6. Комментарии к постам каналов
CREATE TABLE IF NOT EXISTS public.channel_post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.channel_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) > 0 AND char_length(content) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channel_post_comments_post_created ON public.channel_post_comments (post_id, created_at ASC);

-- 7. Триггеры и RPC
DROP TRIGGER IF EXISTS trg_channels_updated_at ON public.channels;
CREATE TRIGGER trg_channels_updated_at
  BEFORE UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_channel_posts_updated_at ON public.channel_posts;
CREATE TRIGGER trg_channel_posts_updated_at
  BEFORE UPDATE ON public.channel_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Автоматическая подписка создателя на свой канал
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

-- Обновление updated_at канала при публикации нового поста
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

-- Пакетный учёт просмотров постов канала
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

-- 8. Row Level Security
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
CREATE POLICY "channels_update_owner"
  ON public.channels FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id AND public.is_not_banned(auth.uid()))
  WITH CHECK (auth.uid() = owner_id AND public.is_not_banned(auth.uid()));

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

-- 9. Realtime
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
