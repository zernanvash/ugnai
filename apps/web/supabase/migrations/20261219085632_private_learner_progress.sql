-- Only the server resolves the learner identity and accesses progress.
CREATE TABLE IF NOT EXISTS public.learner_progress (
  learner_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'explore',
  current_step INTEGER NOT NULL DEFAULT 0,
  explored_concept_ids TEXT NOT NULL DEFAULT '[]',
  missed_concept_ids TEXT NOT NULL DEFAULT '[]',
  best_score INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  completions_count INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  practice_json TEXT,
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
  PRIMARY KEY (learner_id, lesson_id)
);

ALTER TABLE public.learner_progress ADD COLUMN IF NOT EXISTS practice_json text;
ALTER TABLE public.learner_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.learner_progress FROM PUBLIC, anon, authenticated;
