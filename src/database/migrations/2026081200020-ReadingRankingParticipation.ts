import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReadingRankingParticipation2026081200020 implements MigrationInterface {
  name='ReadingRankingParticipation2026081200020';
  async up(q:QueryRunner){
    if(!await q.hasColumn('users','reading_ranking_enabled'))await q.query('ALTER TABLE users ADD reading_ranking_enabled TINYINT(1) NOT NULL DEFAULT 0');
    if(!(await q.getTable('users'))?.indices.some(i=>i.name==='IDX_reading_ranking_enabled'))await q.query('CREATE INDEX IDX_reading_ranking_enabled ON users(reading_ranking_enabled)');
  }
  async down(q:QueryRunner){
    if((await q.getTable('users'))?.indices.some(i=>i.name==='IDX_reading_ranking_enabled'))await q.query('DROP INDEX IDX_reading_ranking_enabled ON users');
    if(await q.hasColumn('users','reading_ranking_enabled'))await q.query('ALTER TABLE users DROP COLUMN reading_ranking_enabled');
  }
}
