-- "Connect Zoom": each teacher links their own Zoom account through the
-- university's Zoom General (user-managed OAuth) app. Run once in the SQL
-- Editor after 0001-0050.
--
-- The tokens are secrets: RLS is on with no policies at all, so no browser
-- session can read or write this table, not even the teacher's own. Only
-- the server (service role, app/api/zoom/*) touches it; the teacher sees
-- just "Connected as ..." through the app.
create table if not exists zoom_connections (
  teacher_id uuid primary key references teachers(id) on delete cascade,
  zoom_user_id text not null,
  zoom_email text,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  scope text,
  connected_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table zoom_connections enable row level security;
