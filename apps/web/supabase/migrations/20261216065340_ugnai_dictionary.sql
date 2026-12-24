-- Private fields are available only through the trusted server.
set local search_path = public, pg_catalog;

CREATE TABLE profiles (
  id text PRIMARY KEY, display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 60)
);
CREATE TABLE user_roles (
  profile_id text REFERENCES profiles, role text CHECK(role IN ('expert','moderator','admin')),
  PRIMARY KEY(profile_id,role)
);
CREATE TABLE concepts (id text PRIMARY KEY);
CREATE TABLE concept_versions (
  concept_id text REFERENCES concepts, revision integer CHECK(revision>0),
  english text NOT NULL, filipino text NOT NULL, definition text NOT NULL,
  category text NOT NULL, editor text NOT NULL REFERENCES profiles,
  summary text NOT NULL, displayed integer NOT NULL CHECK(displayed IN (0,1)),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(concept_id,revision)
);
CREATE UNIQUE INDEX one_concept ON concept_versions(concept_id) WHERE displayed=1;
CREATE TABLE tags (
  concept_id text, revision integer, tag text,
  PRIMARY KEY(concept_id,revision,tag),
  FOREIGN KEY(concept_id,revision) REFERENCES concept_versions
);
CREATE TABLE media (id text PRIMARY KEY, object_key text UNIQUE NOT NULL);
CREATE TABLE permissions (
  media_id text REFERENCES media, purpose text CHECK(purpose IN ('record','store','publish','train','export')),
  grantor text NOT NULL, terms text NOT NULL, granted_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  withdrawn_at timestamptz, PRIMARY KEY(media_id,purpose,granted_at)
);
CREATE TABLE demonstrations (
  id text PRIMARY KEY, concept_id text NOT NULL REFERENCES concepts,
  contributor text NOT NULL REFERENCES profiles
);
CREATE TABLE demo_versions (
  demo_id text REFERENCES demonstrations, revision integer CHECK(revision>0),
  media_id text NOT NULL REFERENCES media, region text NOT NULL, context text NOT NULL,
  editor text NOT NULL REFERENCES profiles, summary text NOT NULL,
  displayed integer NOT NULL CHECK(displayed IN (0,1)), created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(demo_id,revision)
);
CREATE UNIQUE INDEX one_demo ON demo_versions(demo_id) WHERE displayed=1;
CREATE TABLE reviews (
  id text PRIMARY KEY, concept_id text, demo_id text, revision integer NOT NULL,
  reviewer text NOT NULL REFERENCES profiles,
  decision text NOT NULL CHECK(decision IN ('Under Review','Expert Validated','Needs Correction','Rejected')),
  feedback text NOT NULL, created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK((concept_id IS NULL) <> (demo_id IS NULL)),
  FOREIGN KEY(concept_id,revision) REFERENCES concept_versions,
  FOREIGN KEY(demo_id,revision) REFERENCES demo_versions
);

create unique index active_media_permission on permissions(media_id,purpose)
  where withdrawn_at is null;
create index demonstrations_by_concept on demonstrations(concept_id);
create index reviews_by_demo on reviews(demo_id,revision,created_at desc);

create function public.require_expert_review() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.decision = 'Expert Validated' and not exists (
    select 1 from public.user_roles
    where profile_id = new.reviewer and role = 'expert'
  ) then
    raise exception 'An expert reviewer is required for linguistic validation';
  end if;
  return new;
end;
$$;
revoke execute on function public.require_expert_review() from public, anon, authenticated;
create trigger verify_expert before insert or update on public.reviews
  for each row execute function public.require_expert_review();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.concepts enable row level security;
alter table public.concept_versions enable row level security;
alter table public.tags enable row level security;
alter table public.media enable row level security;
alter table public.permissions enable row level security;
alter table public.demonstrations enable row level security;
alter table public.demo_versions enable row level security;
alter table public.reviews enable row level security;

-- Default deny on raw tables. Only displayed labels and tags are public.
revoke all on public.profiles,
  public.user_roles,
  public.concepts,
  public.concept_versions,
  public.tags,
  public.media,
  public.permissions,
  public.demonstrations,
  public.demo_versions,
  public.reviews
  from public, anon, authenticated;

grant select (concept_id, revision, english, filipino, definition, category, displayed)
  on public.concept_versions to anon, authenticated;
create policy displayed_concepts on public.concept_versions
  for select to anon, authenticated using (displayed = 1);

grant select on public.tags to anon, authenticated;
create policy displayed_tags on public.tags
  for select to anon, authenticated using (exists (
    select 1 from public.concept_versions c
    where c.concept_id = tags.concept_id and c.revision = tags.revision and c.displayed = 1
  ));
