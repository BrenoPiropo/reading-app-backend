import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany, OneToOne } from 'typeorm';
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
export class Book {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  author: string;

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

  @Column({ name: 'cover_url', nullable: true })
  coverUrl: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // RELACIONAMENTOS:

  @OneToMany(() => Session, (session) => session.book)
  sessions: Session[];

  @OneToMany(() => Insight, (insight) => insight.book)
  insights: Insight[];

  @OneToOne(() => Review, (review) => review.book)
  review: Review;

  @ManyToOne(() => User, (user) => user.books, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'users_Id' })
  user: User;

  @Column({ name: 'users_Id' })
  userId: number;
}
