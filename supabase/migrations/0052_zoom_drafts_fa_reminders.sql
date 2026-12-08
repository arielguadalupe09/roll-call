-- Automatic Zoom attendance and FA reminders. Run once in the SQL Editor
-- after 0001-0051.

-- 1. A Zoom class that ended and is waiting for the teacher to review its
--    attendance. Written by Zoom's "meeting ended" webhook
--    (app/api/zoom/webhook, service role); the teacher sees a notification
--    and reviews it in the class's Attendance page, which marks it done.
create table if not exists zoom_attendance_drafts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  meeting_uuid text not null unique,
  date date not null,
  started_at timestamptz,
  ended_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'reviewed')),
  created_at timestamptz default now()
);
create index if not exists zoom_attendance_drafts_class_idx on zoom_attendance_drafts (class_id, status);

alter table zoom_attendance_drafts enable row level security;
drop policy if exists "teacher manages own zoom drafts" on zoom_attendance_drafts;
create policy "teacher manages own zoom drafts" on zoom_attendance_drafts
  for all using (class_id in (select id from classes where teacher_id = auth.uid()))
  with check (class_id in (select id from classes where teacher_id = auth.uid()));

-- 2. "You're close to the absence limit" emails a teacher sent from the
--    class page, so the page can show "Reminded Dec 8" and not send the
--    same student two in a row.
create table if not exists fa_reminders (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  sent_at timestamptz default now(),
  status text not null default 'sent' check (status in ('sent', 'logged', 'failed'))
);
create index if not exists fa_reminders_student_idx on fa_reminders (student_id, sent_at desc);

alter table fa_reminders enable row level security;
drop policy if exists "teacher manages own fa reminders" on fa_reminders;
create policy "teacher manages own fa reminders" on fa_reminders
  for all using (class_id in (select id from classes where teacher_id = auth.uid()))
  with check (class_id in (select id from classes where teacher_id = auth.uid()));
