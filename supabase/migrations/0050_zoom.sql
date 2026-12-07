-- Zoom for classes. Run once in the SQL Editor after 0001-0049.
--
-- 1. Each class can have a Zoom meeting: the join link students and the
--    teacher open (pasted by the teacher, or created by GAINS through the
--    university's Zoom app), and the meeting id GAINS uses to read who
--    joined. A recurring meeting with no fixed time (Zoom type 3) keeps one
--    link for the whole semester.
alter table classes add column if not exists zoom_join_url text;
alter table classes add column if not exists zoom_meeting_id text;

-- 2. Attendance imported from a Zoom participant report is recorded as its
--    own method, so it can be told apart from scans and manual marks.
alter table attendance drop constraint if exists attendance_method_check;
alter table attendance add constraint attendance_method_check
  check (method in ('scan', 'self', 'manual', 'zoom'));
