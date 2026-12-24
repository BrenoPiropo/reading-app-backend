import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReadingGoals2026081200018 implements MigrationInterface {
  name='ReadingGoals2026081200018';
  async up(q:QueryRunner){
    if(!await q.hasColumn('users','weekly_goal_pages'))await q.query('ALTER TABLE users ADD weekly_goal_pages INT UNSIGNED NULL');
    if(!await q.hasColumn('users','monthly_goal_pages'))await q.query('ALTER TABLE users ADD monthly_goal_pages INT UNSIGNED NULL');
  }
  async down(q:QueryRunner){
    if(await q.hasColumn('users','monthly_goal_pages'))await q.query('ALTER TABLE users DROP COLUMN monthly_goal_pages');
    if(await q.hasColumn('users','weekly_goal_pages'))await q.query('ALTER TABLE users DROP COLUMN weekly_goal_pages');
  }
}
