import { BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';

export function normalizeBookText(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new BadRequestException(label + ' inválido.');
  const text = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  if (!text || text.length > 255) throw new BadRequestException(label + ' deve ter entre 1 e 255 caracteres.');
  return text;
}

// ISBN-10 and ISBN-13 refer to the same identity; validate checksums before converting.
export function normalizeIsbn(value?: string | null): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw new BadRequestException('ISBN inválido.');
  const isbn = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = [...isbn].reduce((n, c, i) => n + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
    if (sum % 11 === 0) {
      const prefix = '978' + isbn.slice(0, 9);
      return prefix + ((10 - [...prefix].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10) % 10);
    }
  }
  if (/^97[89]\d{10}$/.test(isbn) && [...isbn].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0) return isbn;
  throw new BadRequestException('ISBN inválido.');
}

export function normalizeEditionKey(value?: string | null): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw new BadRequestException('Chave de edição inválida.');
  const key = value.trim().toUpperCase().replace(/^\/BOOKS\//, '');
  if (!/^OL\d{1,20}M$/.test(key)) throw new BadRequestException('Informe uma chave de edição Open Library (OL...M), não de obra.');
  return key;
}

export function manualBookKey(title: string, author: string, totalPages: number): string {
  const canonical = (value: string) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
  return createHash('sha256').update(JSON.stringify([canonical(title), canonical(author), totalPages])).digest('hex');
}

export function isDuplicateKey(error: unknown): boolean {
  const e = error as { code?: string; driverError?: { code?: string } };
  return e?.code === 'ER_DUP_ENTRY' || e?.driverError?.code === 'ER_DUP_ENTRY';
}
