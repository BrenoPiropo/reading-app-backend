import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Club } from './club.entity';
import { ClubBook } from './club-book.entity';

@Entity('club_goals')
export class ClubGoal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'club_id' })
  clubId: string;

  @ManyToOne(() => Club, (club) => club.goals, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'club_id' })
  club: Club;

  @Column({ name: 'club_book_id', nullable: true })
  clubBookId: string;

  @ManyToOne(() => ClubBook, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'club_book_id' })
  clubBook: ClubBook;

  @Column({ type: 'varchar', length: 200 })
  description: string;

  @Column({ type: 'varchar' })
  deadline: string;

  @Column({ name:'goal_type',type:'varchar',length:16,nullable:true })
  goalType: string|null;

  @Column({ name:'goal_amount',type:'int',nullable:true })
  amount: number|null;

  @Column({ name:'start_date',type:'varchar',length:10,nullable:true })
  startDate: string|null;

  @Column({ type: 'simple-array', nullable: true })
  completedUserIds: number[]; // Lista dos IDs dos membros que já cumpriram a meta

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
