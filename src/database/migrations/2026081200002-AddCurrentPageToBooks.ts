import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddCurrentPageToBooks2026081200002 implements MigrationInterface {
  name = 'AddCurrentPageToBooks2026081200002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('books', 'current_page'))) {
      await queryRunner.addColumn(
        'books',
        new TableColumn({
          name: 'current_page',
          type: 'int',
          isNullable: false,
          default: 0,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('books', 'current_page')) {
      await queryRunner.dropColumn('books', 'current_page');
    }
  }
}
