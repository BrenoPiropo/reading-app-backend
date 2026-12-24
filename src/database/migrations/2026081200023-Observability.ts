import {MigrationInterface,QueryRunner} from 'typeorm';
export class Observability2026081200023 implements MigrationInterface {
 name='Observability2026081200023';
 async up(q:QueryRunner){
  await q.query('CREATE TABLE IF NOT EXISTS ops_samples (minute DATETIME PRIMARY KEY, snapshot JSON NOT NULL)');
  await q.query('CREATE TABLE IF NOT EXISTS ops_errors (request_id CHAR(36) PRIMARY KEY, created_at DATETIME NOT NULL, event JSON NOT NULL, INDEX(created_at))');
  await q.query('CREATE TABLE IF NOT EXISTS ops_mobile_events (event_id CHAR(36) PRIMARY KEY, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, kind VARCHAR(24) NOT NULL, screen VARCHAR(32) NOT NULL, duration_ms INT NULL, INDEX(created_at), INDEX(kind,created_at))');
 }
 async down(q:QueryRunner){await q.query('DROP TABLE IF EXISTS ops_errors');await q.query('DROP TABLE IF EXISTS ops_mobile_events');await q.query('DROP TABLE IF EXISTS ops_samples');}
}
