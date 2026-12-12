-- Realtime for notifications.
--
-- The notification bell (src/components/layout/notifications-bell.tsx) and
-- /notifications subscribe to postgres_changes on public.notifications, but
-- the table was never added to the supabase_realtime publication (only
-- messages and conversations were, in 20261029100100_support_messaging.sql),
-- so those subscriptions never fire and the bell only updates on reload.
--
-- Realtime applies RLS to postgres_changes, so subscribers only receive rows
-- that notifications_select_own (user_id = auth.uid()) lets them read; the
-- clients also filter by user_id.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;
