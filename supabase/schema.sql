-- FormCheck Supabase Schema
-- Paste this into Supabase Dashboard -> SQL Editor -> New Query -> Run

-- 1. Error logs (tracks both server API errors and browser/iPhone client errors)
create table if not exists public.error_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null,                 -- 'client' | 'api_analyze' | 'api_status'
  severity text not null default 'error', -- 'error' | 'warning' | 'info'
  error_code text,                      -- e.g. 'HTTP_413', 'HTTP_504', 'JSON_PARSE_ERROR'
  message text not null,
  context jsonb default '{}'::jsonb     -- fileName, fileSizeMb, mimeType, userAgent, httpStatus, etc.
);

-- 2. Saved form analyses (foundation for your future Daily Workout Log!)
create table if not exists public.form_analyses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exercise_id text not null,
  exercise_name text not null,
  overall_score integer not null,
  verdict text not null,
  estimated_reps integer,
  mode text not null default 'live',
  model_used text,
  video_file_name text,
  joint_check jsonb default '{}'::jsonb,
  corrections jsonb default '[]'::jsonb,
  summary text,
  next_session_focus text
);

-- 3. User feedback loop (Good/Bad ratings + notes to improve prompts & rubric)
create table if not exists public.analysis_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  analysis_id text,
  exercise_id text not null,
  exercise_name text not null,
  overall_score integer not null,
  rating text not null check (rating in ('good', 'bad')),
  reason_tags jsonb default '[]'::jsonb,
  note text,
  model_used text,
  video_file_name text
);

-- Helpful indexes for fast sorting in /logs
create index if not exists idx_error_logs_created_at on public.error_logs (created_at desc);
create index if not exists idx_form_analyses_created_at on public.form_analyses (created_at desc);
create index if not exists idx_analysis_feedback_created_at on public.analysis_feedback (created_at desc);

-- Note: Your Next.js server routes use SUPABASE_SERVICE_ROLE_KEY (server-only),
-- which safely bypasses RLS while keeping these tables locked from public browser access.
alter table public.error_logs enable row level security;
alter table public.form_analyses enable row level security;
alter table public.analysis_feedback enable row level security;

grant all privileges on table public.error_logs to service_role;
grant all privileges on table public.form_analyses to service_role;
grant all privileges on table public.analysis_feedback to service_role;
