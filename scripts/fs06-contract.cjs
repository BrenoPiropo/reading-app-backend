const assert = require('node:assert/strict');

// Run only on a disposable integration database. A test trigger forces an UPDATE error.
async function verifyAtomicSessions(request, { bookA, bookB, tokenA, tokenB }, conn) {
  const [[db]] = await conn.query('SELECT DATABASE() AS db');
  assert.match(db.db, /^readingapp_fs(?:01_ci|06_[a-z0-9]+)$/);
  const route = '/books/' + bookA.id;
  const list = () => request('/sessions/book/' + bookA.id, 200, 'GET', undefined, tokenA);
  const streak = token => request('/sessions/streak', 200, 'GET', undefined, token);
  const post = (endPage, readAt, key, status = 201) => request('/sessions', status, 'POST',
    { bookId: bookA.id, startPage: 1, endPage, readAt, durationMinutes: 10 }, tokenA, { 'Idempotency-Key': key });
  const patch = (id, fields, status = 200) => request('/sessions/' + id, status, 'PATCH', fields, tokenA);
  const del = (id, status = 200) => request('/sessions/' + id, status, 'DELETE', undefined, tokenA);
  const progress = async (page, status) => {
    const book = await request(route, 200, 'GET', undefined, tokenA);
    assert.equal(book.currentPage, page);
    assert.equal(book.status, status);
  };
  const state = async () => {
    const [keys] = await conn.query('SELECT * FROM session_requests WHERE book_id=? ORDER BY request_key', [bookA.id]);
    return { book: await request(route, 200, 'GET', undefined, tokenA), sessions: await list(), keys, streak: await streak(tokenA) };
  };
  const trigger = 'fs06_fail_book_progress';
  try {
    const [a, replay] = await Promise.all([post(30, '2026-12-17', 'same'), post(30, '2026-12-17', 'same')]);
    assert.equal(a.id, replay.id);
    assert.equal((await list()).length, 1);
    await post(31, '2026-12-17', 'same', 409);
    const [b, c] = await Promise.all([post(70, '2026-12-18', 'b'), post(120, '2026-12-19', 'c')]);
    await progress(120, 'finished');
    assert.equal((await list()).length, 3);
    assert.deepEqual((await streak(tokenA)).readDates, ['2026-12-17','2026-12-18','2026-12-19']);
    assert.deepEqual((await streak(tokenB)).readDates, []);
    await request('/sessions', 201, 'POST', { bookId: bookB.id, startPage: 1, endPage: 5, readAt: '2026-12-16' }, tokenB);
    assert.deepEqual((await streak(tokenB)).readDates, ['2026-12-16']);
    await request(route, 400, 'PATCH', { currentPage: 10 }, tokenA);
    await request(route, 400, 'PATCH', { totalPages: 40 }, tokenA);
    await patch(c.id, { endPage: 60, readAt: '2026-12-18' });
    await progress(70, 'reading');
    assert.deepEqual((await streak(tokenA)).readDates, ['2026-12-17','2026-12-18']);
    const before = await state();
    await conn.query(`CREATE TRIGGER ${trigger} BEFORE UPDATE ON books FOR EACH ROW BEGIN IF OLD.id = ${Number(bookA.id)} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'FS06 forced failure'; END IF; END`);
    await post(95, '2026-12-19', 'rollback', 500);
    assert.deepEqual(await state(), before);
    await patch(b.id, { endPage: 100 }, 500);
    assert.deepEqual(await state(), before);
    await del(b.id, 500);
    assert.deepEqual(await state(), before);
    await conn.query('DROP TRIGGER ' + trigger);
    const retry = await post(95, '2026-12-19', 'rollback');
    await progress(95, 'reading');
    await del(retry.id);
    await progress(70, 'reading');
    await post(95, '2026-12-19', 'rollback', 409);
    await del(b.id);
    await progress(60, 'reading');
    await del(c.id);
    await progress(30, 'reading');
    await del(a.id);
    await progress(0, 'to_read');
    assert.deepEqual((await streak(tokenA)).readDates, []);
    assert.equal((await list()).length, 0);
    console.log('FS-06: concurrency, replay/conflict, ownership, rollback create/update/delete, progress and streak verified.');
  } finally {
    await conn.query('DROP TRIGGER IF EXISTS ' + trigger);
  }
}
module.exports = { verifyAtomicSessions };
