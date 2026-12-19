import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { BooksService } from '../books/books.service';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private readonly repository: Repository<Review>,
    private readonly books: BooksService,
  ) {}

  async create(dto: CreateReviewDto, userId: number) {
    await this.books.assertOwnership(dto.bookId, userId);
    const old = await this.repository.findOne({ where: { bookId: dto.bookId } });
    if (old) return this.repository.save(this.repository.merge(old, { rating: dto.rating, content: dto.content ?? old.content, isPublic: false }));
    return this.repository.save(this.repository.create({ bookId: dto.bookId, isPublic: false, rating: dto.rating, content: dto.content || '' }));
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

  async update(id: number, dto: UpdateReviewDto, userId: number) {
    const review = await this.findOne(id, userId);
    if ('bookId' in dto) throw new BadRequestException('O livro da resenha é imutável.');
    return this.repository.save(this.repository.merge(review, {
      isPublic: false,
      ...(dto.rating !== undefined ? { rating: dto.rating } : {}),
      ...(dto.content !== undefined ? { content: dto.content } : {}),
    }));
  }

  async setVisibility(id: number, userId: number, isPublic: boolean) {
    if (typeof isPublic !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    const item = await this.findOne(id, userId);
    const result = await this.repository.update({ id: item.id, bookId: item.bookId }, { isPublic });
    if (!result.affected) throw new NotFoundException('Conteúdo não encontrado.');
    return { id: item.id, isPublic };
  }

  async remove(id: number, userId: number) {
    await this.repository.remove(await this.findOne(id, userId));
  }
}
