import { orderInsights, orderSessions } from './history-order';
import { Book } from './entities/book.entity';
import { Insight } from '../insights/entities/insight.entity';
import { Session } from '../sessions/entities/session.entity';
import { Review } from '../reviews/entities/review.entity';
export const insightView = (i: Insight) => ({ id: i.id, bookId: i.bookId, sessionId: i.sessionId, page: i.page, content: i.content, isPublic: i.isPublic, createdAt: i.createdAt });
export const sessionView = (s: Session) => ({ id: s.id, bookId: s.bookId, startPage: s.startPage, endPage: s.endPage, durationMinutes: s.durationMinutes, readAt: s.readAt, createdAt: s.createdAt, insights: s.insights && orderInsights(s.insights).map(insightView) });
export const reviewView = (r: Review) => ({ id: r.id, bookId: r.bookId, rating: r.rating, content: r.content, isPublic: r.isPublic, createdAt: r.createdAt });
export function publicBook(b: Book) {
  return { id: b.id, userId: b.userId, title: b.title, author: b.author, isbn: b.isbn, editionKey: b.editionKey,
    totalPages: b.totalPages, currentPage: b.currentPage, status: b.status, coverUrl: b.coverUrl, createdAt: b.createdAt,
    sessions: b.sessions && orderSessions(b.sessions).map(sessionView), insights: b.insights && orderInsights(b.insights).map(insightView), review: b.review ? reviewView(b.review) : b.review };
}
