import { manualBookKey, normalizeIsbn, normalizeEditionKey, normalizeBookText } from './book-identity';
describe('FS-09 edition identity', () => {
  it('normalizes ISBN-10 and ISBN-13 to the same key', () => {
    expect(normalizeIsbn('0-306-40615-2')).toBe('9780306406157');
    expect(normalizeIsbn('978-0-306-40615-7')).toBe('9780306406157');
    expect(normalizeIsbn('0-8044-2957-X')).toBe('9780804429573');
  });
  it.each(['1234567890','9780306406158','123',''])('rejects invalid ISBN %s', value => expect(() => normalizeIsbn(value)).toThrow());
  it('accepts an edition, rejects work identities', () => {
    expect(normalizeEditionKey('/books/ol123m')).toBe('OL123M');
    expect(() => normalizeEditionKey('/works/OL123W')).toThrow();
  });
  it('normalizes manual metadata but distinguishes page counts and authors', () => {
    expect(manualBookKey('  O   Hobbit ', 'Tolkien', 300)).toBe(manualBookKey('o hobbit','tolkien',300));
    expect(manualBookKey('O Hobbit','Tolkien',300)).not.toBe(manualBookKey('O Hobbit','Tolkien',301));
    expect(manualBookKey('O Hobbit','Tolkien',300)).not.toBe(manualBookKey('O Hobbit','Outro',300));
    expect(() => normalizeBookText('   ', 'Título')).toThrow();
  });
});
