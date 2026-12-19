import { MigrationInterface, QueryRunner } from 'typeorm';

export class PrivacyDefaults2026081200010 implements MigrationInterface {
  name = 'PrivacyDefaults2026081200010';

  async up(q: QueryRunner): Promise<void> {
    // Existing content never acquires consent automatically.
    await q.query('ALTER TABLE insights ADD is_public tinyint NOT NULL DEFAULT 0, ADD INDEX IDX_insights_public_created (is_public, created_at)');
    await q.query('ALTER TABLE reviews ADD is_public tinyint NOT NULL DEFAULT 0, ADD INDEX IDX_reviews_public_created (is_public, created_at)');
    await q.query('ALTER TABLE users ADD public_profile tinyint NOT NULL DEFAULT 0');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE users DROP COLUMN public_profile');
    await q.query('ALTER TABLE reviews DROP INDEX IDX_reviews_public_created, DROP COLUMN is_public');
    await q.query('ALTER TABLE insights DROP INDEX IDX_insights_public_created, DROP COLUMN is_public');
  }
}
