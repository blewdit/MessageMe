-- ============================================================================
-- MessageMe — Миграция v7:
--   1) Верификация пользователей (is_verified), темы чата (chat_theme) и UI (ui_theme)
--   2) Голосовые сообщения, видеосообщения (не круглые) и стикеры в чате
--   3) Оплата по СБП (Газпромбанк, Т-Банк / Тинькофф, Сбербанк) + новые донат-предметы
--   4) Рилсы (вертикальные короткие видео, лайки, комментарии, просмотры)
-- Выполните этот скрипт целиком в Supabase SQL Editor (идемпотентно).
-- ============================================================================

-- 1. Расширение таблицы профилей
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

-- 2. Storage buckets: голосовые, видеосообщения, рилсы
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'voice-notes',
    'voice-notes',
    true,
    10485760,
    ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav']
  ),
  (
    'video-notes',
    'video-notes',
    true,
    26214400,
    ARRAY['video/webm', 'video/mp4', 'video/quicktime']
  ),
  (
    'reels-videos',
    'reels-videos',
    true,
    62914560,
    ARRAY['video/mp4', 'video/webm', 'video/quicktime']
  )
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "storage_public_read" ON storage.objects;
CREATE POLICY "storage_public_read"
  ON storage.objects FOR SELECT TO public
  USING (
    bucket_id IN (
      'avatars', 'covers', 'post-images', 'chat-images', 'audio-files',
      'voice-notes', 'video-notes', 'reels-videos'
    )
  );

DROP POLICY IF EXISTS "storage_authenticated_upload" ON storage.objects;
CREATE POLICY "storage_authenticated_upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN (
      'avatars', 'covers', 'post-images', 'chat-images', 'audio-files',
      'voice-notes', 'video-notes', 'reels-videos'
    )
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "storage_authenticated_delete" ON storage.objects;
CREATE POLICY "storage_authenticated_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id IN (
      'avatars', 'covers', 'post-images', 'chat-images', 'audio-files',
      'voice-notes', 'video-notes', 'reels-videos'
    )
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())
    )
  );

-- 3. Расширение таблицы сообщений: голосовые, видеосообщения и стикеры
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

-- 4. Таблица СБП-банков (Газпромбанк, Т-Банк / Тинькофф, Сбербанк)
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
  ('gazprom', 'Газпромбанк', '', 'crypto_payout', true),
  ('tbank', 'Т-Банк (Тинькофф)', '', 'crypto_payout', true),
  ('sber', 'Сбербанк', '', 'crypto_payout', true)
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

-- 5. Расширение таблицы заказов магазина для СБП (рубли) и донат-оформлений
ALTER TABLE public.store_orders
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'sbp',
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS amount_rub numeric(10, 2);

ALTER TABLE public.store_orders DROP CONSTRAINT IF EXISTS store_orders_amount_usd_check;
ALTER TABLE public.store_orders
  ADD CONSTRAINT store_orders_amount_usd_check CHECK (amount_usd >= 0);

-- 6. Обновлённая функция подтверждения заказа (СБП и Крипто)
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

  ELSE
    INSERT INTO public.user_perks (user_id, perk_id, granted_by_order_id, expires_at)
    VALUES (ord.user_id, 'supporter', ord.id, NULL)
    ON CONFLICT (user_id, perk_id) DO UPDATE SET granted_by_order_id = ord.id;
    UPDATE public.profiles SET supporter_badge = true WHERE id = ord.user_id;
  END IF;

  INSERT INTO public.notifications (user_id, actor_id, type) VALUES (ord.user_id, caller_id, 'store');
END;
$$;

-- 7. RPC для безопасной смены купленных тем, рамок и админ-верификации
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
      UPDATE public.profiles SET active_frame = NULL WHERE id = uid;
      RETURN;
    END IF;
    IF p_value NOT IN ('gold', 'neon', 'emerald', 'fire') THEN
      RAISE EXCEPTION 'Неизвестная рамка аватара';
    END IF;
    SELECT (
      public.is_admin(uid)
      OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = 'frame_' || p_value)
    ) INTO has_access;
    IF NOT has_access THEN
      RAISE EXCEPTION 'Эта рамка ещё не разблокирована';
    END IF;
    UPDATE public.profiles SET active_frame = p_value WHERE id = uid;

  ELSIF p_type = 'chat_theme' THEN
    IF p_value IS NULL OR trim(p_value) = '' THEN
      UPDATE public.profiles SET chat_theme = NULL WHERE id = uid;
      RETURN;
    END IF;
    IF p_value NOT IN ('chat_cosmos', 'chat_emerald', 'chat_sunset', 'chat_midnight') THEN
      RAISE EXCEPTION 'Неизвестное оформление чата';
    END IF;
    SELECT (
      public.is_admin(uid)
      OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = p_value)
    ) INTO has_access;
    IF NOT has_access THEN
      RAISE EXCEPTION 'Это оформление чата ещё не разблокировано';
    END IF;
    UPDATE public.profiles SET chat_theme = p_value WHERE id = uid;

  ELSIF p_type = 'ui_theme' THEN
    IF p_value IS NULL OR trim(p_value) = '' THEN
      UPDATE public.profiles SET ui_theme = NULL WHERE id = uid;
      RETURN;
    END IF;
    IF p_value NOT IN ('ui_aurora', 'ui_obsidian', 'ui_rose', 'ui_cyberblue') THEN
      RAISE EXCEPTION 'Неизвестный донатный интерфейс';
    END IF;
    SELECT (
      public.is_admin(uid)
      OR EXISTS (SELECT 1 FROM public.user_perks WHERE user_id = uid AND perk_id = p_value)
    ) INTO has_access;
    IF NOT has_access THEN
      RAISE EXCEPTION 'Этот интерфейс ещё не разблокирован';
    END IF;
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

-- 8. Рилсы (короткие вертикальные видео)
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
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.reels SET views_count = GREATEST(views_count, 0) + 1 WHERE id = p_reel_id;
END;
$$;

ALTER TABLE public.reels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reel_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reels_select_authenticated" ON public.reels;
CREATE POLICY "reels_select_authenticated"
  ON public.reels FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "reels_insert_own" ON public.reels;
CREATE POLICY "reels_insert_own"
  ON public.reels FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "reels_delete_own_or_admin" ON public.reels;
CREATE POLICY "reels_delete_own_or_admin"
  ON public.reels FOR DELETE TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "reel_likes_select_authenticated" ON public.reel_likes;
CREATE POLICY "reel_likes_select_authenticated"
  ON public.reel_likes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "reel_likes_insert_own" ON public.reel_likes;
CREATE POLICY "reel_likes_insert_own"
  ON public.reel_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "reel_likes_delete_own" ON public.reel_likes;
CREATE POLICY "reel_likes_delete_own"
  ON public.reel_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "reel_comments_select_authenticated" ON public.reel_comments;
CREATE POLICY "reel_comments_select_authenticated"
  ON public.reel_comments FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "reel_comments_insert_own" ON public.reel_comments;
CREATE POLICY "reel_comments_insert_own"
  ON public.reel_comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "reel_comments_delete_own_or_admin" ON public.reel_comments;
CREATE POLICY "reel_comments_delete_own_or_admin"
  ON public.reel_comments FOR DELETE TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reels'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reels;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reel_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reel_comments;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sbp_banks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sbp_banks;
  END IF;
END $$;
