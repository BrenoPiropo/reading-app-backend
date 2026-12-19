import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { BooksService } from '../books/books.service';
import { lockOwnedBook } from '../books/book-progress';
import { validContent, validRating, REVIEW_MIN } from '../common/content-rules';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private readonly repository: Repository<Review>,
    private readonly books: BooksService,
  ) {}

  // POST is a complete upsert; a book has exactly one review. No metadata/identity replacement.
  async create(dto: CreateReviewDto, userId: number) {
    return this.repository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, dto.bookId, userId);
      const fields = { rating: validRating(dto.rating), content: validContent(dto.content, REVIEW_MIN), isPublic: false };
      const repo = manager.getRepository(Review);
      const old = await repo.findOne({ where: { bookId: book.id } });
      return old ? repo.save(repo.merge(old, fields)) : repo.save(repo.create({ ...fields, bookId: book.id }));
    });
  }

  async findByBook(bookId: number, userId: number) {
    await this.books.assertOwnership(bookId, userId);
    const review = await this.repository.findOne({ where: { bookId } });
    if (!review) throw new NotFoundException('Resenha não encontrada para este livro.');
    return review;
  }

  async findOne(id: number, userId: number) {
    const review = await this.repository.findOne({ where: { id } });
    if (!review) throw new NotFoundException('Resenha não encontrada.');
    await this.books.assertOwnership(review.bookId, userId);
    return review;
  }

  private async mutate<T>(id: number, userId: number, action: (manager: EntityManager, review: Review) => Promise<T>): Promise<T> {
    const original = await this.findOne(id, userId);
    return this.repository.manager.transaction('READ COMMITTED', async manager => {
      const book = await lockOwnedBook(manager, original.bookId, userId);
      const review = await manager.getRepository(Review).findOne({ where: { id, bookId: book.id } });
      if (!review) throw new NotFoundException('Resenha não encontrada.');
      return action(manager, review);
    });
  }

  async update(id: number, dto: UpdateReviewDto, userId: number) {
    if ('bookId' in dto) throw new BadRequestException('O livro da resenha é imutável.');
    return this.mutate(id, userId, async (manager, review) => {
      const fields = {
        rating: validRating(dto.rating === undefined ? review.rating : dto.rating),
        content: validContent(dto.content === undefined ? review.content : dto.content, REVIEW_MIN),
        isPublic: false,
      };
      const repo = manager.getRepository(Review);
      return repo.save(repo.merge(review, fields));
    });
  }

  async setVisibility(id: number, userId: number, isPublic: boolean) {
    if (typeof isPublic !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    return this.mutate(id, userId, async (manager, item) => {
      const result = await manager.getRepository(Review).update({ id: item.id, bookId: item.bookId }, { isPublic });
      if (!result.affected) throw new NotFoundException('Conteúdo não encontrado.');
      return { id: item.id, isPublic };
    });
  }

  async remove(id: number, userId: number) {
    await this.mutate(id, userId, async (manager, item) => { await manager.getRepository(Review).remove(item); });
  }
}
