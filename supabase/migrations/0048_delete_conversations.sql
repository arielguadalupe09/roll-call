-- Deleting conversations from Messages. Run once in the SQL Editor after
-- 0001-0047.
--
-- * "Delete conversation" (any chat) is per teacher, like most chat apps:
--   it sets the teacher's own conversation_participants.cleared_at, and
--   their view then hides every message up to that moment (and the chat
--   itself until someone writes again). The other side keeps everything.
--   The existing "participant updates own read state" policy already lets
--   a teacher update their own row.
-- * "Leave group" deletes the teacher's own participant row.
-- * "Delete group for everyone" deletes the conversation (its creator
--   only); messages, participants and reactions cascade.

alter table conversation_participants add column if not exists cleared_at timestamptz;

drop policy if exists "participant leaves conversation" on conversation_participants;
create policy "participant leaves conversation" on conversation_participants
  for delete using (teacher_id = auth.uid());

drop policy if exists "creator deletes conversation" on conversations;
create policy "creator deletes conversation" on conversations
  for delete using (created_by = auth.uid());
