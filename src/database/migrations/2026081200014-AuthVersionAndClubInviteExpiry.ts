import { MigrationInterface, QueryRunner } from 'typeorm';
export class AuthVersionAndClubInviteExpiry2026081200014 implements MigrationInterface {
  name = 'AuthVersionAndClubInviteExpiry2026081200014';
  async up(q: QueryRunner) {
    await q.query('ALTER TABLE users ADD auth_version INT UNSIGNED NOT NULL DEFAULT 0');
    await q.query('ALTER TABLE clubs ADD invite_expires_at DATETIME NULL');
    await q.query('UPDATE clubs SET inviteCode = NULL WHERE visibility = "PUBLIC"');
    await q.query('UPDATE clubs SET inviteCode = NULL, invite_expires_at = NULL WHERE visibility = "PRIVATE"');
  }
  async down(q: QueryRunner) {
    await q.query('ALTER TABLE clubs DROP COLUMN invite_expires_at');
    await q.query('ALTER TABLE users DROP COLUMN auth_version');
  }
}
