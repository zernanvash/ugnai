BEGIN;
-- Local contribution & avatar rendition governance tables (Workboard Task 4).
-- Keep local until owner approves hosted Supabase migration.
CREATE TABLE IF NOT EXISTS renditions (
  id text PRIMARY KEY,
  demo_id text NOT NULL,
  revision integer NOT NULL CHECK(revision > 0),
  presenter_id text NOT NULL,
  rig_version text NOT NULL,
  source_media_id text NOT NULL REFERENCES media(id),
  rendition_media_id text NOT NULL REFERENCES media(id),
  fidelity_status text NOT NULL DEFAULT 'pending' CHECK(fidelity_status IN ('pending', 'passed', 'failed')),
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(demo_id, revision, presenter_id, rig_version),
  FOREIGN KEY(demo_id, revision) REFERENCES demo_versions(demo_id, revision)
);

CREATE TABLE IF NOT EXISTS fidelity_reviews (
  id text PRIMARY KEY,
  rendition_id text NOT NULL REFERENCES renditions(id),
  reviewer text NOT NULL REFERENCES profiles(id),
  outcome text NOT NULL CHECK(outcome IN ('passed', 'failed')),
  notes text NOT NULL,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
