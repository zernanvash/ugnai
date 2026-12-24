-- Run as the server database owner on local Supabase after applying the migration.
BEGIN;
DO $$
DECLARE
  client_role text;
  action text;
  learner text := gen_random_uuid()::text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.learner_progress'::regclass)
    OR EXISTS (SELECT FROM pg_policy WHERE polrelid='public.learner_progress'::regclass)
  THEN RAISE EXCEPTION 'Expected RLS with no direct client policies';
  END IF;
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    FOREACH action IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      IF has_table_privilege(client_role, 'public.learner_progress', action)
      THEN RAISE EXCEPTION '% has unexpected % access', client_role, action;
      END IF;
    END LOOP;
  END LOOP;
  INSERT INTO public.learner_progress (learner_id, lesson_id) VALUES (learner,'people');
  UPDATE public.learner_progress SET practice_json='{}' WHERE learner_id=learner;
  IF NOT EXISTS (SELECT FROM public.learner_progress WHERE learner_id=learner AND practice_json='{}')
  THEN RAISE EXCEPTION 'Server read/write failed';
  END IF;
  DELETE FROM public.learner_progress WHERE learner_id=learner;
END $$;
ROLLBACK;
