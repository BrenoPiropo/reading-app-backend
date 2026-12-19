import { NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Book, BookStatus } from './entities/book.entity';
import { Session } from '../sessions/entities/session.entity';

export async function lockOwnedBook(manager: EntityManager, id: number, userId: number): Promise<Book> {
  const book = await manager.getRepository(Book).findOne({ where: { id, userId }, lock: { mode: 'pessimistic_write' } });
  if (!book) throw new NotFoundException('Book not found.');
  return book;
}

export async function lastSession(manager: EntityManager, bookId: number): Promise<Session | null> {
  return manager.getRepository(Session).findOne({ where: { bookId }, order: { endPage: 'DESC' } });
}

export function deriveStatus(page: number, total: number, previous: BookStatus): BookStatus {
  if (total > 0 && page >= total) return BookStatus.FINISHED;
  if (page === 0) return BookStatus.TO_READ;
  return previous === BookStatus.PAUSED ? BookStatus.PAUSED : BookStatus.READING;
}

export async function recalculateProgress(manager: EntityManager, book: Book): Promise<void> {
  const last = await lastSession(manager, book.id);
  book.currentPage = last?.endPage ?? 0;
  book.status = deriveStatus(book.currentPage, book.totalPages, book.status);
  await manager.getRepository(Book).save(book);
}
