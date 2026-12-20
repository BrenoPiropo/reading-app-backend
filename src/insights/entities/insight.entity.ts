import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Book } from '../../books/entities/book.entity';
import { Session } from '../../sessions/entities/session.entity';

@Entity('insights')
export class Insight {
  @Column({ name: 'is_public', default: false })
  isPublic: boolean;

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: "int", nullable: true })
  page: number | null;

  @Column({ type: 'text' })
  content: string;

  // Relacionamento com o Livro
  @ManyToOne(() => Book, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'book_id' })
  book: Book;

  @Column({ name: 'book_id' })
  bookId: number;

  // Relacionamento com a Sessão
  // Adicionado nullable: true para o banco aceitar insights sem sessão
  @ManyToOne(() => Session, (session) => session.insights, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'session_id', foreignKeyConstraintName: 'FK_insights_session_set_null' })
  session: Session | null;

  // AVISAMOS O MYSQL QUE ESTA COLUNA PODE FICAR VAZIA
  @Column({ name: 'session_id', type: "int", nullable: true })
  sessionId: number | null;

  // ADICIONADO: Data de criação automática (O Frontend precisa disso para renderizar a lista!)
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
