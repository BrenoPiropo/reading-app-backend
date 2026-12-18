import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddReviewCreatedAt2026081200003 implements MigrationInterface {
  name = 'AddReviewCreatedAt2026081200003';
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('reviews', 'created_at'))) {
      await queryRunner.addColumn('reviews', new TableColumn({ name: 'created_at', type: 'datetime', precision: 6, default: 'CURRENT_TIMESTAMP(6)' }));
    }
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('reviews', 'created_at')) await queryRunner.dropColumn('reviews', 'created_at');
  }
}
