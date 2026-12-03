-- ============================================================================
-- MessageMe v2 Migration — Обновление существующей базы данных Supabase
-- Выполните этот скрипт в Supabase SQL Editor (безопасно для повторного запуска)
-- ============================================================================

-- 1. Роли, баны и админ-доступ в profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS is_banned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ban_reason text,
  ADD COLUMN IF NOT EXISTS banned_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_role_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check CHECK (role IN ('user', 'admin'));
  END IF;
END $$;

-- Назначаем владельца администратором (по email из аккаунта)
UPDATE public.profiles p
SET role = 'admin'
FROM auth.users u
WHERE p.id = u.id
  AND lower(u.email) = 'twiinkmoi@gmail.com';

-- Обновляем триггер создания профиля, чтобы владелец всегда получал роль admin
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

-- 2. MP3 аудио и репосты в posts
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_title text,
  ADD COLUMN IF NOT EXISTS repost_of_id uuid REFERENCES public.posts(id) ON DELETE CASCADE;

ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_content_or_image;
ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_content_or_media;
ALTER TABLE public.posts
  ADD CONSTRAINT posts_content_or_media CHECK (
    char_length(trim(content)) > 0
    OR image_url IS NOT NULL
    OR audio_url IS NOT NULL
    OR repost_of_id IS NOT NULL
  );

CREATE INDEX IF NOT EXISTS idx_posts_repost_of ON public.posts (repost_of_id);

-- 3. MP3 аудио в messages
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_title text;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_content_or_image;
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_content_or_media;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_content_or_media CHECK (
    char_length(trim(content)) > 0
    OR image_url IS NOT NULL
    OR audio_url IS NOT NULL
  );

-- 4. Тип уведомления 'repost'
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('follow', 'like', 'comment', 'message', 'repost'));

-- Триггер уведомления при репосте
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

-- 5. Функции проверки прав администратора и блокировки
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

-- 6. Админ-RPC функции (серверная проверка прав)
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
  SET
    is_banned = true,
    ban_reason = NULLIF(trim(COALESCE(reason, '')), ''),
    banned_at = now()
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

  UPDATE public.profiles
  SET role = new_role
  WHERE id = target_user_id;
END;
$$;

-- 7. Обновление RLS-политик с учётом банов и прав администратора
DROP POLICY IF EXISTS "posts_insert_own" ON public.posts;
CREATE POLICY "posts_insert_own"
  ON public.posts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
CREATE POLICY "posts_update_own"
  ON public.posts FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "posts_delete_own" ON public.posts;
CREATE POLICY "posts_delete_own"
  ON public.posts FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "likes_insert_own" ON public.likes;
CREATE POLICY "likes_insert_own"
  ON public.likes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "comments_insert_own" ON public.comments;
CREATE POLICY "comments_insert_own"
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "comments_delete_own" ON public.comments;
CREATE POLICY "comments_delete_own"
  ON public.comments FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = author_id AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "follows_insert_own" ON public.follows;
CREATE POLICY "follows_insert_own"
  ON public.follows FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = follower_id AND public.is_not_banned(auth.uid()));

DROP POLICY IF EXISTS "messages_insert_member" ON public.messages;
CREATE POLICY "messages_insert_member"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND public.is_not_banned(auth.uid())
    AND public.is_conversation_member(conversation_id, auth.uid())
  );

-- Запрет пользователю менять себе role или is_banned через обычный UPDATE profiles
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id AND public.is_not_banned(auth.uid()))
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_banned = (SELECT p.is_banned FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 8. Storage bucket для MP3 аудиофайлов
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'audio-files',
  'audio-files',
  true,
  15728640,
  ARRAY['audio/mpeg', 'audio/mp3']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "storage_public_read" ON storage.objects;
CREATE POLICY "storage_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files'));

DROP POLICY IF EXISTS "storage_authenticated_upload" ON storage.objects;
CREATE POLICY "storage_authenticated_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files')
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.is_not_banned(auth.uid())
  );

DROP POLICY IF EXISTS "storage_authenticated_delete" ON storage.objects;
CREATE POLICY "storage_authenticated_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('avatars', 'covers', 'post-images', 'chat-images', 'audio-files')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())
    )
  );
