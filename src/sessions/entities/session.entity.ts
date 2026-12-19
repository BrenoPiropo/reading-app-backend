import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany, JoinColumn, CreateDateColumn } from 'typeorm';
import { Book } from '../../books/entities/book.entity';
import { Insight } from '../../insights/entities/insight.entity';

@Entity('reading_sessions')
export class Session {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'start_page' })
  startPage: number;

  @Column({ name: 'end_page' })
  endPage: number;

  @Column({ name: 'duration_minutes', nullable: true })
  durationMinutes: number;

  @Column({ type: 'date' })
  readAt: string;

  @CreateDateColumn({name:'created_at'})
  createdAt:Date;

  @ManyToOne(() => Book, (book) => book.sessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'book_id' })
  book: Book;

  @Column({ name: 'book_id' })
  bookId: number;

  @OneToMany(() => Insight, (insight) => insight.session)
  insights: Insight[];
}
