import { MigrationInterface, QueryRunner } from 'typeorm';
export class GamificationAndPushReliability2026081200015 implements MigrationInterface {
  name = 'GamificationAndPushReliability2026081200015';
  async up(q: QueryRunner) {
    await q.query('ALTER TABLE gamification_profiles ADD stats JSON NULL, ADD reconciled_at DATETIME(6) NULL, ADD INDEX IDX_gamification_reconcile (reconciled_at)');
    await q.query("ALTER TABLE users ADD time_zone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo'");
    await q.query("ALTER TABLE club_meetings ADD time_zone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo'");
    await q.query('ALTER TABLE push_tokens ADD installation_hash CHAR(64) NULL, ADD auth_version INT UNSIGNED NULL, ADD expires_at DATETIME NULL, ADD binding_version INT UNSIGNED NOT NULL DEFAULT 0, ADD UNIQUE INDEX UQ_push_installation (installation_hash)');
    await q.query('UPDATE push_tokens SET is_active=0');
    await q.query("ALTER TABLE notification_jobs ADD lease_owner VARCHAR(36) NULL, ADD lease_until DATETIME NULL, ADD INDEX IDX_notification_lease (status,lease_until)");
    await q.query("UPDATE notification_jobs SET status='cancelled',last_error='Legacy job cancelled during migration' WHERE status IN ('pending','processing')");
    await q.query("CREATE TABLE notification_deliveries (id VARCHAR(36) PRIMARY KEY,job_id VARCHAR(36) NOT NULL,token_id INT NOT NULL,binding_version INT UNSIGNED NOT NULL,status ENUM('pending','ticket','sent','failed','cancelled') NOT NULL DEFAULT 'pending',attempts INT UNSIGNED NOT NULL DEFAULT 0,receipt_checks INT UNSIGNED NOT NULL DEFAULT 0,ticket_id VARCHAR(100) NULL,next_at DATETIME NOT NULL,last_error VARCHAR(100) NULL,updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE KEY UQ_delivery_binding(job_id,token_id,binding_version), INDEX IDX_delivery_due(job_id,status,next_at), FOREIGN KEY(job_id) REFERENCES notification_jobs(id) ON DELETE CASCADE, FOREIGN KEY(token_id) REFERENCES push_tokens(id) ON DELETE CASCADE)");
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE notification_deliveries');
    await q.query('ALTER TABLE notification_jobs DROP INDEX IDX_notification_lease,DROP lease_owner,DROP lease_until');
    await q.query('ALTER TABLE push_tokens DROP INDEX UQ_push_installation,DROP installation_hash,DROP auth_version,DROP expires_at,DROP binding_version');
    await q.query('ALTER TABLE club_meetings DROP time_zone');
    await q.query('ALTER TABLE users DROP time_zone');
    await q.query('ALTER TABLE gamification_profiles DROP INDEX IDX_gamification_reconcile,DROP stats,DROP reconciled_at');
  }
}
