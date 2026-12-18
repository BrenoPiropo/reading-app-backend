import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from '../reviews/entities/review.entity';
import { Insight } from '../insights/entities/insight.entity';
import { Book } from '../books/entities/book.entity';

@Injectable()
export class FeedService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(Insight) private readonly insights: Repository<Insight>,
    @InjectRepository(Book) private readonly books: Repository<Book>,
  ) {}

  async findAll() {
    const [reviews, insights, topBooks] = await Promise.all([
      this.reviews.find({ relations: ['book', 'book.user'], order: { createdAt: 'DESC' }, take: 50 }),
      this.insights.find({ relations: ['book', 'book.user'], order: { createdAt: 'DESC' }, take: 50 }),
      this.books.createQueryBuilder('book')
        .leftJoin('book.sessions', 'session')
        .select('book.id', 'id')
        .addSelect('book.title', 'title')
        .addSelect('book.author', 'author')
        .addSelect('book.coverUrl', 'coverUrl')
        .addSelect('COUNT(session.id)', 'readsCount')
        .groupBy('book.id')
        .addGroupBy('book.title')
        .addGroupBy('book.author')
        .addGroupBy('book.coverUrl')
        .orderBy('COUNT(session.id)', 'DESC')
        .addOrderBy('book.createdAt', 'DESC')
        .limit(5)
        .getRawMany(),
    ]);

    const posts = [
      ...reviews.map((review) => this.post('resenha', review.id, review.book, review.content || '', review.createdAt, review.rating)),
      ...insights.map((insight) => this.post('insight', insight.id, insight.book, insight.content, insight.createdAt, 0)),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50);

    return {
      posts: posts.map(({ createdAt, ...post }) => ({ ...post, createdAt: createdAt.toISOString() })),
      topBooks: topBooks.map((book) => ({ ...book, id: Number(book.id), readsCount: Number(book.readsCount) })),
    };
  }

  private post(type: 'resenha' | 'insight', id: number, book: Book, content: string, createdAt: Date, rating: number) {
    return {
      id: `${type}-${id}`,
      type,
      user: { id: book.user.id, name: book.user.name },
      book: { id: book.id, title: book.title, author: book.author, coverUrl: book.coverUrl },
      rating,
      content,
      likes: 0,
      createdAt,
    };
  }
}
