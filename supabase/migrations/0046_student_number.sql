-- One QR code for every subject: the student's school-issued student
-- number, stored on each of their class rows (students rows are per-class
-- enrollments, possibly under different teachers). The scanner and the
-- student portal resolve either the per-class random `code` (still globally
-- unique, so already-printed cards keep working) or this number, which in
-- the portal stands for every subject the student is enrolled in.
-- Stored normalized: uppercase letters and digits only (lib/student-lookup.ts).
-- Run this once in the SQL Editor after 0001-0045.
alter table students add column if not exists student_number text;

-- A number belongs to one student per class; the same number across
-- classes is the same person.
create unique index if not exists students_class_student_number_uniq
  on students (class_id, student_number) where student_number is not null;
create index if not exists students_student_number_idx
  on students (student_number) where student_number is not null;

notify pgrst, 'reload schema';
