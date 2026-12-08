-- School color palette (Admin -> Appearance). Run once in the SQL Editor
-- after 0001-0052.
--
-- One row for the whole GAINS install: the palette every page uses
-- (teacher app, student portal, printed cards). 'navy-gold' is the GAINS
-- default; 'custom' uses primary_color + accent_color (#rrggbb). Presets and
-- the colors derived from them live in lib/palettes.ts.
create table if not exists school_settings (
  id boolean primary key default true check (id),
  palette text not null default 'navy-gold',
  primary_color text check (primary_color is null or primary_color ~* '^#[0-9a-f]{6}$'),
  accent_color text check (accent_color is null or accent_color ~* '^#[0-9a-f]{6}$'),
  updated_at timestamptz default now(),
  updated_by uuid references teachers(id) on delete set null
);

-- Read by the server for every page (lib/school-palette.ts) and written by
-- admins through app/api/admin/palette, both with the service role: RLS on,
-- no policies.
alter table school_settings enable row level security;
