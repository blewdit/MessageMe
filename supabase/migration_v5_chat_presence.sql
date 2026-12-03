-- ============================================================================
-- MessageMe v5 Migration — Статус «в сети / был(а) в сети», удаление сообщений
-- (у себя или у обоих), закрепление сообщений в чате, галочки прочтения
-- Выполните этот скрипт в Supabase SQL Editor (безопасно для повторного запуска)
-- ============================================================================

-- 1. Статус онлайн и время последнего визита в профиле
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz,
  ADD COLUMN IF NOT EXISTS show_last_seen boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_profiles_last_seen ON public.profiles (last_seen_at DESC);

-- 2. Закреплённое сообщение в диалоге
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS pinned_message_id uuid;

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

-- 3. Скрытие сообщений «Удалить у себя» + удаление «У обоих»
CREATE TABLE IF NOT EXISTS public.message_hidden (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_message_hidden_user ON public.message_hidden (user_id, message_id);

ALTER TABLE public.message_hidden ENABLE ROW LEVEL SECURITY;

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

-- Исключаем скрытые пользователем сообщения из выборки messages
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

-- Удаление сообщения у обоих участников диалога
DROP POLICY IF EXISTS "messages_delete_member" ON public.messages;
CREATE POLICY "messages_delete_member"
  ON public.messages FOR DELETE TO authenticated
  USING (
    (public.is_conversation_member(conversation_id, auth.uid()) AND public.is_not_banned(auth.uid()))
    OR public.is_admin(auth.uid())
  );

-- 4. REPLICA IDENTITY FULL и Realtime для статусов, прочтений и закреплений
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.conversations REPLICA IDENTITY FULL;
ALTER TABLE public.conversation_members REPLICA IDENTITY FULL;

DO $$
BEGIN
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
