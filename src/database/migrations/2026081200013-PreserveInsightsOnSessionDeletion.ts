import { MigrationInterface, QueryRunner } from 'typeorm';

export class PreserveInsightsOnSessionDeletion2026081200013 implements MigrationInterface {
  name = 'PreserveInsightsOnSessionDeletion2026081200013';

  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE insights DROP FOREIGN KEY FK_insights_session, ADD CONSTRAINT FK_insights_session_set_null FOREIGN KEY (session_id) REFERENCES reading_sessions(id) ON DELETE SET NULL');
  }

  async down(q: QueryRunner): Promise<void> {
    // Restores the old destructive policy; previously detached notes stay detached.
    await q.query('ALTER TABLE insights DROP FOREIGN KEY FK_insights_session_set_null, ADD CONSTRAINT FK_insights_session FOREIGN KEY (session_id) REFERENCES reading_sessions(id) ON DELETE CASCADE');
  }
}
