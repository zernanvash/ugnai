-- Local learning progress schema (SQLite & PostgreSQL compatible).
-- Scoped strictly per authenticated learner_id; retries never double-count completion.

CREATE TABLE IF NOT EXISTS learner_progress (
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
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (learner_id, lesson_id)
);
