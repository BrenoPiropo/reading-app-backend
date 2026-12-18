import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class EnrichAndSeedPublicClubs2026081200004 implements MigrationInterface {
  name = 'EnrichAndSeedPublicClubs2026081200004';

  async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasColumn('clubs', 'genre'))) await q.addColumn('clubs', new TableColumn({ name: 'genre', type: 'varchar', length: '80', default: "'Literatura'" }));
    if (!(await q.hasColumn('clubs', 'description'))) await q.addColumn('clubs', new TableColumn({ name: 'description', type: 'text', isNullable: true }));
    if (!(await q.hasColumn('clubs', 'current_book'))) await q.addColumn('clubs', new TableColumn({ name: 'current_book', type: 'varchar', length: '180', isNullable: true }));
    await q.query(`INSERT INTO clubs (id,name,genre,description,current_book,coverUrl,visibility,created_at,updated_at) VALUES
      ('10000000-0000-4000-8000-000000000001','Poeira Estelar','Astronomia','Explorando o cosmos, buracos negros e a origem do universo através da literatura científica.','Astrofísica para Apressados','https://covers.openlibrary.org/b/isbn/9788551002490-L.jpg','PUBLIC',NOW(6),NOW(6)),
      ('10000000-0000-4000-8000-000000000002','Macondo & Além','Realismo Mágico','Debates profundos sobre o fantástico no cotidiano, lendo os grandes mestres do realismo mágico.','Cem Anos de Solidão','https://covers.openlibrary.org/b/isbn/9788501012074-L.jpg','PUBLIC',NOW(6),NOW(6)),
      ('10000000-0000-4000-8000-000000000003','Páginas do Brasil','Romance Nacional','Um espaço para celebrar e debater os melhores romances clássicos e contemporâneos da literatura brasileira.','Torto Arado','https://covers.openlibrary.org/b/isbn/9786580309313-L.jpg','PUBLIC',NOW(6),NOW(6))
      ON DUPLICATE KEY UPDATE name=VALUES(name),genre=VALUES(genre),description=VALUES(description),current_book=VALUES(current_book),coverUrl=VALUES(coverUrl),visibility='PUBLIC'`);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM clubs WHERE id IN ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003')`);
    if (await q.hasColumn('clubs','current_book')) await q.dropColumn('clubs','current_book');
    if (await q.hasColumn('clubs','description')) await q.dropColumn('clubs','description');
    if (await q.hasColumn('clubs','genre')) await q.dropColumn('clubs','genre');
  }
}
