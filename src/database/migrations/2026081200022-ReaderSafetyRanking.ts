import {MigrationInterface,QueryRunner} from 'typeorm';
export class ReaderSafetyRanking2026081200022 implements MigrationInterface {
 name='ReaderSafetyRanking2026081200022';
 async up(q:QueryRunner){
  await q.query('CREATE TABLE IF NOT EXISTS reader_blocks (blocker_id INT NOT NULL,blocked_id INT NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(blocker_id,blocked_id),INDEX(blocked_id,blocker_id),FOREIGN KEY(blocker_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(blocked_id) REFERENCES users(id) ON DELETE CASCADE)');
  await q.query('CREATE TABLE IF NOT EXISTS reader_reports (id CHAR(36) PRIMARY KEY,reporter_id INT NULL,target_id INT NULL,message_id VARCHAR(36) NULL,reason VARCHAR(32) NOT NULL,details VARCHAR(500) NULL,status VARCHAR(16) NOT NULL DEFAULT \'open\',created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,resolved_at DATETIME NULL,INDEX(status,created_at),INDEX(reporter_id,created_at),FOREIGN KEY(reporter_id) REFERENCES users(id) ON DELETE SET NULL,FOREIGN KEY(target_id) REFERENCES users(id) ON DELETE SET NULL)');
  if(!await q.hasColumn('users','social_suspended'))await q.query('ALTER TABLE users ADD social_suspended TINYINT(1) NOT NULL DEFAULT 0');
  if(!await q.hasColumn('club_messages','moderation_hidden'))await q.query('ALTER TABLE club_messages ADD moderation_hidden TINYINT(1) NOT NULL DEFAULT 0');
  await q.query('CREATE TABLE IF NOT EXISTS ranking_daily (user_id INT NOT NULL,day DATE NOT NULL,pages SMALLINT UNSIGNED NOT NULL,PRIMARY KEY(user_id,day),INDEX(day,user_id),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)');
  await q.query('UPDATE gamification_profiles SET reconciled_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY) WHERE reconciled_at IS NOT NULL');
 }
 async down(q:QueryRunner){
  for(const t of ['ranking_daily','reader_reports','reader_blocks'])await q.query(`DROP TABLE IF EXISTS ${t}`);
  if(await q.hasColumn('club_messages','moderation_hidden'))await q.query('ALTER TABLE club_messages DROP COLUMN moderation_hidden');
  if(await q.hasColumn('users','social_suspended'))await q.query('ALTER TABLE users DROP COLUMN social_suspended');
 }
}
