import { MigrationInterface,QueryRunner } from 'typeorm';
export class ReadingSocialReliability2026081200016 implements MigrationInterface{
 name='ReadingSocialReliability2026081200016';
 async up(q:QueryRunner){
  await q.query('CREATE TABLE IF NOT EXISTS club_goal_completions (goal_id varchar(36) NOT NULL,member_id varchar(36) NOT NULL,completed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),PRIMARY KEY(goal_id,member_id),FOREIGN KEY(goal_id) REFERENCES club_goals(id) ON DELETE CASCADE,FOREIGN KEY(member_id) REFERENCES club_members(id) ON DELETE CASCADE)');
  await q.query("INSERT IGNORE INTO club_goal_completions(goal_id,member_id) SELECT g.id,m.id FROM club_goals g JOIN club_members m ON m.club_id=g.club_id WHERE FIND_IN_SET(CAST(m.user_id AS BINARY),CAST(g.completedUserIds AS BINARY))>0");
  await q.query('CREATE TABLE IF NOT EXISTS club_book_requests (club_id varchar(36) NOT NULL, request_key varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, payload_hash char(64) NOT NULL, book_id varchar(36) NULL, PRIMARY KEY(club_id,request_key),FOREIGN KEY(club_id) REFERENCES clubs(id) ON DELETE CASCADE,FOREIGN KEY(book_id) REFERENCES club_books(id) ON DELETE SET NULL)');
  await q.query('CREATE TABLE IF NOT EXISTS insight_requests (book_id int NOT NULL,request_key varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,payload_hash char(64) NOT NULL,insight_id int NULL,PRIMARY KEY(book_id,request_key),FOREIGN KEY(book_id) REFERENCES books(id) ON DELETE CASCADE,FOREIGN KEY(insight_id) REFERENCES insights(id) ON DELETE SET NULL)');
  if(!(await q.getTable('reading_sessions'))?.indices.some(i=>i.name==='IDX_reading_session_cursor'))await q.query('CREATE INDEX IDX_reading_session_cursor ON reading_sessions(book_id,readAt,id)');
  if(!(await q.getTable('insights'))?.indices.some(i=>i.name==='IDX_insight_cursor'))await q.query('CREATE INDEX IDX_insight_cursor ON insights(book_id,created_at,id)');
  if(!(await q.getTable('club_messages'))?.indices.some(i=>i.name==='IDX_club_message_cursor'))await q.query('CREATE INDEX IDX_club_message_cursor ON club_messages(club_id,created_at,id)');
 }
 async down(q:QueryRunner){
  await q.query('DROP INDEX IDX_club_message_cursor ON club_messages');
  await q.query('DROP INDEX IDX_insight_cursor ON insights');
  await q.query('DROP INDEX IDX_reading_session_cursor ON reading_sessions');
  await q.query('DROP TABLE insight_requests');await q.query('DROP TABLE club_book_requests');await q.query('DROP TABLE club_goal_completions');
 }
}
