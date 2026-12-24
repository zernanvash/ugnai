BEGIN;
CREATE TABLE IF NOT EXISTS profiles (
  id text PRIMARY KEY, display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 60)
);
CREATE TABLE IF NOT EXISTS user_roles (
  profile_id text REFERENCES profiles, role text CHECK(role IN ('expert','moderator','admin')),
  PRIMARY KEY(profile_id,role)
);
CREATE TABLE IF NOT EXISTS concepts (id text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS concept_versions (
  concept_id text REFERENCES concepts, revision integer CHECK(revision>0),
  english text NOT NULL, filipino text NOT NULL, definition text NOT NULL,
  category text NOT NULL, editor text NOT NULL REFERENCES profiles,
  summary text NOT NULL, displayed integer NOT NULL CHECK(displayed IN (0,1)),
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(concept_id,revision)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_concept ON concept_versions(concept_id) WHERE displayed=1;
CREATE TABLE IF NOT EXISTS tags (
  concept_id text, revision integer, tag text,
  PRIMARY KEY(concept_id,revision,tag),
  FOREIGN KEY(concept_id,revision) REFERENCES concept_versions
);
CREATE TABLE IF NOT EXISTS media (id text PRIMARY KEY, object_key text UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS permissions (
  media_id text REFERENCES media, purpose text CHECK(purpose IN ('record','store','publish','train','export')),
  grantor text NOT NULL, terms text NOT NULL, granted_at timestamp DEFAULT CURRENT_TIMESTAMP,
  withdrawn_at timestamp, PRIMARY KEY(media_id,purpose,granted_at)
);
CREATE TABLE IF NOT EXISTS demonstrations (
  id text PRIMARY KEY, concept_id text NOT NULL REFERENCES concepts,
  contributor text NOT NULL REFERENCES profiles
);
CREATE TABLE IF NOT EXISTS demo_versions (
  demo_id text REFERENCES demonstrations, revision integer CHECK(revision>0),
  media_id text NOT NULL REFERENCES media, region text NOT NULL, context text NOT NULL,
  editor text NOT NULL REFERENCES profiles, summary text NOT NULL,
  displayed integer NOT NULL CHECK(displayed IN (0,1)), created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(demo_id,revision)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_demo ON demo_versions(demo_id) WHERE displayed=1;
CREATE TABLE IF NOT EXISTS reviews (
  id text PRIMARY KEY, concept_id text, demo_id text, revision integer NOT NULL,
  reviewer text NOT NULL REFERENCES profiles,
  decision text NOT NULL CHECK(decision IN ('Under Review','Expert Validated','Needs Correction','Rejected')),
  feedback text NOT NULL, created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  CHECK((concept_id IS NULL) <> (demo_id IS NULL)),
  FOREIGN KEY(concept_id,revision) REFERENCES concept_versions,
  FOREIGN KEY(demo_id,revision) REFERENCES demo_versions
);
COMMIT;
