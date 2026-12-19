import { MigrationInterface, QueryRunner } from 'typeorm';
import { manualBookKey } from '../../books/book-identity';

export class BookEditionIdentity2026081200012 implements MigrationInterface {
  name = 'BookEditionIdentity2026081200012';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE books ADD isbn varchar(13) NULL, ADD edition_key varchar(32) NULL,
      ADD manual_key char(64) NULL, ADD UNIQUE INDEX UQ_books_user_isbn (users_Id, isbn),
      ADD UNIQUE INDEX UQ_books_user_edition (users_Id, edition_key),
      ADD UNIQUE INDEX UQ_books_user_manual (users_Id, manual_key)`);
    // Preserve all historical records and relations. The first matching manual record
    // reserves its identity; pre-existing duplicates stay unkeyed for human review.
    let cursor = 0;
    while (true) {
      const rows = await q.query('SELECT id,title,author,total_pages,users_Id FROM books WHERE id > ? ORDER BY id LIMIT 250', [cursor]);
      if (!rows.length) break;
      for (const row of rows) {
        cursor = row.id;
        if (row.total_pages <= 0 || !row.title.trim() || !row.author.trim()) continue;
        const key = manualBookKey(row.title, row.author, Number(row.total_pages));
        const [existing] = await q.query('SELECT id FROM books WHERE users_Id=? AND manual_key=? LIMIT 1', [row.users_Id, key]);
        if (!existing) await q.query('UPDATE books SET manual_key=? WHERE id=?', [key, row.id]);
      }
    }
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE books DROP INDEX UQ_books_user_isbn, DROP INDEX UQ_books_user_edition, DROP INDEX UQ_books_user_manual, DROP COLUMN isbn, DROP COLUMN edition_key, DROP COLUMN manual_key');
  }
}
