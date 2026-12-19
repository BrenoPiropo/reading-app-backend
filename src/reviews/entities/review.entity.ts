import { Entity, PrimaryGeneratedColumn, Column, OneToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Book } from '../../books/entities/book.entity';

@Entity('reviews')
export class Review {
  @Column({ name: 'is_public', default: false })
  isPublic: boolean;

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'tinyint' })
  rating: number; // Avaliação de 1 a 5

  @Column({ type: 'text', nullable: true })
  content?: string;

  @OneToOne(() => Book, (book) => book.review, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'book_id' })
  book: Book;

  @Column({ name: 'book_id', unique: true })
  bookId: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
