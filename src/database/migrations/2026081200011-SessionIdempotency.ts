import { MigrationInterface, QueryRunner } from 'typeorm';

export class SessionIdempotency2026081200011 implements MigrationInterface {
  name = 'SessionIdempotency2026081200011';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE session_requests (
      book_id int NOT NULL,
      request_key varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      payload_hash char(64) NOT NULL,
      session_id int NULL,
      PRIMARY KEY (book_id, request_key),
      UNIQUE KEY IDX_session_request_session (session_id),
      CONSTRAINT FK_session_request_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      CONSTRAINT FK_session_request_session FOREIGN KEY (session_id) REFERENCES reading_sessions(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`);
    // Preserve manual progress for books without recorded sessions.
    await q.query(`UPDATE books b INNER JOIN
      (SELECT book_id, MAX(end_page) AS last_page FROM reading_sessions GROUP BY book_id) s ON s.book_id = b.id
      SET b.current_page = s.last_page, b.status = CASE
        WHEN b.total_pages > 0 AND s.last_page >= b.total_pages THEN 'finished'
        WHEN s.last_page = 0 THEN 'to_read'
        WHEN b.status = 'paused' THEN 'paused'
        ELSE 'reading' END`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE session_requests');
    // Corrected progress is intentionally not reverted.
  }
}
