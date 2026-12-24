import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReaderProfiles2026081200021 implements MigrationInterface {
  name='ReaderProfiles2026081200021';
  async up(q:QueryRunner){
    if(!await q.hasColumn('users','bio'))await q.query('ALTER TABLE users ADD bio VARCHAR(250) NULL');
    if(!await q.hasColumn('users','avatar_url'))await q.query('ALTER TABLE users ADD avatar_url VARCHAR(255) NULL');
    if(!await q.hasColumn('users','reading_profile_public'))await q.query('ALTER TABLE users ADD reading_profile_public TINYINT(1) NOT NULL DEFAULT 0');
    await q.query('CREATE TABLE IF NOT EXISTS user_avatars (user_id INT NOT NULL PRIMARY KEY, image MEDIUMBLOB NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)');
  }
  async down(q:QueryRunner){
    await q.query('DROP TABLE IF EXISTS user_avatars');
    for(const col of ['avatar_url','bio','reading_profile_public'])if(await q.hasColumn('users',col))await q.query(`ALTER TABLE users DROP COLUMN ${col}`);
  }
}
