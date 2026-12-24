import { Entity, Index, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany, OneToOne } from 'typeorm';
import { Session } from '../../sessions/entities/session.entity';
import { Insight } from '../../insights/entities/insight.entity';
import { Review } from '../../reviews/entities/review.entity';
import { User } from '../../users/entities/user.entity';
import { ManyToOne, JoinColumn } from 'typeorm';

export enum BookStatus {
  TO_READ = 'to_read',      // Na fila / não iniciado
  READING = 'reading',      // Lendo
  PAUSED = 'paused',        // Pausado
  FINISHED = 'finished',    // Finalizado
}

@Entity('books')
@Index('UQ_books_user_isbn', ['userId','isbn'], { unique: true })
@Index('UQ_books_user_edition', ['userId','editionKey'], { unique: true })
@Index('UQ_books_user_manual', ['userId','manualKey'], { unique: true })
export class Book {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  author: string;

  @Column({ type: 'varchar', length: 13, nullable: true })
  isbn?: string | null;

  @Column({ name: 'edition_key', type: 'varchar', length: 32, nullable: true })
  editionKey?: string | null;

  @Column({ name: 'manual_key', type: 'char', length: 64, nullable: true })
  manualKey?: string | null;

  @Column({ name: 'total_pages' })
  totalPages: number;

  @Column({ name: 'current_page', default: 0 })
  currentPage: number;

  @Column({
    type: 'enum',
    enum: BookStatus,
    default: BookStatus.TO_READ,  // Agora default é "to_read"
  })
  status: BookStatus;

  @Column({ name: 'cover_url', type:'varchar', nullable: true })
  coverUrl: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // RELACIONAMENTOS:

  @OneToMany(() => Session, (session) => session.book)
  sessions: Session[];

  @OneToMany(() => Insight, (insight) => insight.book)
  insights: Insight[];

  @OneToOne(() => Review, (review) => review.book)
  review?: Review | null;

  @ManyToOne(() => User, (user) => user.books, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'users_Id' })
  user: User;

  @Column({ name: 'users_Id' })
  userId: number;
}
