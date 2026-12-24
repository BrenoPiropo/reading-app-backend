import { MigrationInterface, QueryRunner } from 'typeorm';

export class ClubLeaderFeatures2026081200019 implements MigrationInterface {
  name='ClubLeaderFeatures2026081200019';
  async up(q:QueryRunner){
    if(!await q.hasColumn('club_goals','goal_type'))await q.query('ALTER TABLE club_goals ADD goal_type VARCHAR(16) NULL');
    if(!await q.hasColumn('club_goals','goal_amount'))await q.query('ALTER TABLE club_goals ADD goal_amount INT NULL');
    if(!await q.hasColumn('club_goals','start_date'))await q.query('ALTER TABLE club_goals ADD start_date VARCHAR(10) NULL');
    await q.query('CREATE TABLE IF NOT EXISTS club_covers (club_id VARCHAR(36) NOT NULL PRIMARY KEY, image MEDIUMBLOB NOT NULL, FOREIGN KEY(club_id) REFERENCES clubs(id) ON DELETE CASCADE)');
  }
  async down(q:QueryRunner){
    await q.query("UPDATE clubs SET coverUrl=NULL WHERE coverUrl LIKE '/clubs/%/cover?v=%'");
    await q.query('DROP TABLE IF EXISTS club_covers');
    for(const col of ['start_date','goal_amount','goal_type'])if(await q.hasColumn('club_goals',col))await q.query(`ALTER TABLE club_goals DROP COLUMN ${col}`);
  }
}
