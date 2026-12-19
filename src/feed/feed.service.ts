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
  ) {}

  async findAll() {
    // Only explicitly published content participates in the feed and its highlights.
    const [reviews, insights] = await Promise.all([
      this.reviews.find({ where: { isPublic: true }, relations: ['book', 'book.user'], order: { createdAt: 'DESC' }, take: 50 }),
      this.insights.find({ where: { isPublic: true }, relations: ['book', 'book.user'], order: { createdAt: 'DESC' }, take: 50 }),
    ]);
    const posts = [
      ...reviews.map(review => this.post('resenha', review.id, review.book, review.content || '', review.createdAt, review.rating)),
      ...insights.map(insight => this.post('insight', insight.id, insight.book, insight.content, insight.createdAt, 0)),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50);

    const highlights = new Map<number, (typeof posts)[number]['book'] & { publicPostsCount: number }>();
    for (const post of posts) {
      const existing = highlights.get(post.book.id);
      if (existing) existing.publicPostsCount++;
      else highlights.set(post.book.id, { ...post.book, publicPostsCount: 1 });
    }
    return {
      posts: posts.map(({ createdAt, ...post }) => ({ ...post, createdAt: createdAt.toISOString() })),
      topBooks: [...highlights.values()].sort((a, b) => b.publicPostsCount - a.publicPostsCount).slice(0, 5),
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
