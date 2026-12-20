import { MigrationInterface, QueryRunner } from 'typeorm';
export class AccountSessions2026081200017 implements MigrationInterface {
 name='AccountSessions2026081200017';
 async up(q:QueryRunner){
  if(!(await q.hasColumn('users','email_verified_at'))) await q.query('ALTER TABLE users ADD email_verified_at DATETIME NULL');
  await q.query('CREATE TABLE IF NOT EXISTS auth_sessions (id CHAR(36) PRIMARY KEY,user_id INT NOT NULL,auth_version INT UNSIGNED NOT NULL,expires_at DATETIME NOT NULL,revoked_at DATETIME NULL,INDEX(user_id),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)');
  if(!(await q.hasColumn('push_tokens','auth_session_id'))) await q.query('ALTER TABLE push_tokens ADD auth_session_id CHAR(36) NULL');
  await q.query('CREATE TABLE IF NOT EXISTS refresh_credentials (hash CHAR(64) PRIMARY KEY,session_id CHAR(36) NOT NULL,used_at DATETIME NULL,FOREIGN KEY(session_id) REFERENCES auth_sessions(id) ON DELETE CASCADE)');
  await q.query("CREATE TABLE IF NOT EXISTS account_tokens (hash CHAR(64) PRIMARY KEY,user_id INT NOT NULL,purpose ENUM('reset','verify') NOT NULL,email VARCHAR(255) NOT NULL,auth_version INT UNSIGNED NOT NULL,expires_at DATETIME NOT NULL,INDEX(user_id,purpose),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)");
 }
 async down(q:QueryRunner){
  await q.query('ALTER TABLE push_tokens DROP COLUMN auth_session_id');
  await q.query('DROP TABLE account_tokens');await q.query('DROP TABLE refresh_credentials');await q.query('DROP TABLE auth_sessions');await q.query('ALTER TABLE users DROP COLUMN email_verified_at');
 }
}
