// Shared FS-03 HTTP regression scenario for disposable integration environments only.
const assert = require('node:assert/strict');

async function verifyOwnership(authRequest, context) {
  const { bookA, bookB, tokenA, tokenB, suffix } = context;
  const extraA = await authRequest('/books', 201, 'POST', {
    title: 'FS03 own second book ' + suffix, author: 'Test', totalPages: 120, status: 'to_read',
  }, tokenA);
  const sessionPayload = { startPage: 1, endPage: 10, durationMinutes: 5, readAt: '2026-12-19' };
  const sessionA = await authRequest('/sessions', 201, 'POST', { ...sessionPayload, bookId: bookA.id }, tokenA);
  const sessionB = await authRequest('/sessions', 201, 'POST', { ...sessionPayload, bookId: bookB.id }, tokenB);
  const otherSessionA = await authRequest('/sessions', 201, 'POST', { ...sessionPayload, bookId: extraA.id }, tokenA);
  const reviewA = await authRequest('/reviews', 201, 'POST', { bookId: bookA.id, rating: 4, content: 'FS03 review A' }, tokenA);
  const reviewB = await authRequest('/reviews', 201, 'POST', { bookId: bookB.id, rating: 4, content: 'FS03 review B' }, tokenB);
  const insightA = await authRequest('/insights', 201, 'POST', { bookId: bookA.id, sessionId: sessionA.id, content: 'FS03 insight A', page: 3 }, tokenA);
  const insightB = await authRequest('/insights', 201, 'POST', { bookId: bookB.id, sessionId: sessionB.id, content: 'FS03 insight B', page: 3 }, tokenB);

  const state = async () => {
    const result = [];
    for (const [book, token] of [[bookA, tokenA], [bookB, tokenB], [extraA, tokenA]]) {
      result.push(await authRequest('/books/' + book.id, 200, 'GET', undefined, token));
      result.push(await authRequest('/sessions/book/' + book.id, 200, 'GET', undefined, token));
      result.push(await authRequest('/insights/book/' + book.id, 200, 'GET', undefined, token));
    }
    result.push(await authRequest('/reviews/book/' + bookA.id, 200, 'GET', undefined, tokenA));
    result.push(await authRequest('/reviews/book/' + bookB.id, 200, 'GET', undefined, tokenB));
    return result;
  };
  const before = await state();
  for (const target of [bookB.id, extraA.id, bookA.id, null]) {
    await authRequest('/sessions/' + sessionA.id, 400, 'PATCH', { bookId: target, endPage: 20 }, tokenA);
    await authRequest('/reviews/' + reviewA.id, 400, 'PATCH', { bookId: target, rating: 5 }, tokenA);
  }
  for (const target of [sessionB.id, otherSessionA.id, 2147483647]) {
    await authRequest('/insights', 404, 'POST', { bookId: bookA.id, sessionId: target, content: 'Forbidden' }, tokenA);
  }
  for (const fields of [{ bookId: bookB.id }, { sessionId: sessionB.id }, { sessionId: null }]) {
    await authRequest('/insights/' + insightA.id, 400, 'PATCH', { ...fields, content: 'Forbidden' }, tokenA);
  }
  for (const [kind, id, patch] of [
    ['sessions', sessionA.id, { endPage: 20 }],
    ['reviews', reviewA.id, { rating: 5 }],
    ['insights', insightA.id, { content: 'Forbidden' }],
  ]) {
    await authRequest('/' + kind + '/book/' + bookA.id, 404, 'GET', undefined, tokenB);
    await authRequest('/' + kind + '/' + id, 404, 'PATCH', patch, tokenB);
    await authRequest('/' + kind + '/' + id, 404, 'DELETE', undefined, tokenB);
  }
  await authRequest('/sessions', 404, 'POST', { ...sessionPayload, bookId: bookB.id }, tokenA);
  await authRequest('/reviews', 404, 'POST', { bookId: bookB.id, rating: 5, content: 'Forbidden review text' }, tokenA);
  await authRequest('/insights', 404, 'POST', { bookId: bookB.id, sessionId: sessionB.id, content: 'Forbidden' }, tokenA);
  assert.deepEqual(await state(), before, 'A rejected operation changed persisted data');

  const editedSession = await authRequest('/sessions/' + sessionA.id, 200, 'PATCH', { endPage: 20 }, tokenA);
  assert.equal(editedSession.bookId, bookA.id);
  assert.equal(editedSession.endPage, 20);
  const editedReview = await authRequest('/reviews/' + reviewA.id, 200, 'PATCH', { rating: 5 }, tokenA);
  assert.equal(editedReview.bookId, bookA.id);
  assert.equal(editedReview.rating, 5);
  const editedInsight = await authRequest('/insights/' + insightA.id, 200, 'PATCH', { content: 'FS03 edited' }, tokenA);
  assert.equal(editedInsight.bookId, bookA.id);
  assert.equal(editedInsight.sessionId, sessionA.id);
  assert.equal(editedInsight.content, 'FS03 edited');
  const unlinked = await authRequest('/insights', 201, 'POST', { bookId: bookA.id, content: 'FS03 no session' }, tokenA);
  assert.equal(unlinked.bookId, bookA.id);
  assert.equal(unlinked.sessionId, null);
  const currentA = await authRequest('/books/' + bookA.id, 200, 'GET', undefined, tokenA);
  const currentB = await authRequest('/books/' + bookB.id, 200, 'GET', undefined, tokenB);
  assert.equal(currentA.currentPage, 20);
  assert.equal(currentB.currentPage, 10);
  assert.equal(currentB.review.id, reviewB.id);
  assert.ok(currentB.insights.some(insight => insight.id === insightB.id));
  console.log('Smoke FS-03: 26 rejected HTTP requests, unchanged persisted state, valid updates and optional insight session.');
}
module.exports = { verifyOwnership };
