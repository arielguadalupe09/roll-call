-- Room code, excuse letters, question bank and weekly digest. Run once in
-- the SQL Editor after 0001-0048.

-- 1. Room code for self check-in (optional, per session). While it's on, a
--    student checking in from /student must also give the 6-digit code shown
--    on the teacher's screen. The code is derived from the session's private
--    token and changes every 30 seconds (lib/room-code.ts), so there is
--    nothing else to store.
alter table sessions add column if not exists require_room_code boolean not null default false;

-- 2. Excuse letters. A student submits a reason (and optionally a photo of
--    a medical certificate, etc.) for an absence from /student; the teacher
--    approves it, which sets that day's attendance to 'excused'. Students
--    write through the service-role API (app/api/student/excuse/route.ts),
--    teachers through RLS.
create table if not exists absence_excuses (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  date date not null,
  reason text not null,
  file_path text,
  file_name text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz default now(),
  reviewed_at timestamptz,
  unique (student_id, date)
);
create index if not exists absence_excuses_class_idx on absence_excuses (class_id, status);

alter table absence_excuses enable row level security;
drop policy if exists "teacher manages own excuses" on absence_excuses;
create policy "teacher manages own excuses" on absence_excuses
  for all using (class_id in (select id from classes where teacher_id = auth.uid()))
  with check (class_id in (select id from classes where teacher_id = auth.uid()));

-- Path convention: {class_id}/{student_id}/{filename}
insert into storage.buckets (id, name, public)
values ('excuse-letters', 'excuse-letters', false)
on conflict (id) do nothing;

drop policy if exists "teacher reads own excuse files" on storage.objects;
create policy "teacher reads own excuse files" on storage.objects
  for select using (
    bucket_id = 'excuse-letters'
    and (storage.foldername(name))[1]::uuid in (select id from classes where teacher_id = auth.uid())
  );

-- 3. Question bank: items a teacher keeps from item analysis (normally the
--    "Retain" ones) to reuse in later exams. Owned by the teacher, not a
--    class, so it outlives the semester.
create table if not exists question_bank (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references teachers(id) on delete cascade,
  subject text,
  question text not null default '',
  choices text[] not null default '{}',
  answer text,
  notes text,
  source_exam_id uuid references major_exams(id) on delete set null,
  source_item int,
  difficulty numeric,
  discrimination numeric,
  created_at timestamptz default now()
);
create index if not exists question_bank_teacher_idx on question_bank (teacher_id, subject);

alter table question_bank enable row level security;
drop policy if exists "teacher manages own question bank" on question_bank;
create policy "teacher manages own question bank" on question_bank
  for all using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

-- 4. Weekly digest email (Monday, app/api/cron/data-audit/route.ts). On by
--    default; a teacher can turn it off in Profile.
alter table teachers add column if not exists weekly_digest boolean not null default true;
