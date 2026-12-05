-- Per-class attendance grading rules, so schools other than DHVSU can grade
-- attendance their own way (lib/attendance-rules.ts): points per status,
-- transmuted or plain percentage, what a term with no class dates gets,
-- and the Failure-due-to-Absences threshold. Null = the DHVSU class record
-- template's rules (P5/L3/E2/A0, transmuted, empty term at the floor, FA at
-- 20%), so every existing class grades exactly as before.
-- Run this once in the SQL Editor after 0001-0046.
alter table grading_configs add column if not exists attendance_rules jsonb;
