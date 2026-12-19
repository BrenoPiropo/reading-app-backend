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

@Entity('club_meetings')
export class ClubMeeting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'club_id' })
  clubId: string;

  @ManyToOne(() => Club, (club) => club.meetings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'club_id' })
  club: Club;

  @Column({ name: 'club_book_id', nullable: true })
  clubBookId: string;

  @ManyToOne(() => ClubBook, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'club_book_id' })
  clubBook: ClubBook;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'varchar' })
  meetingUrl: string; // Link clicável (Google Meet, Zoom, etc.)

  @Column({ type: 'varchar' })
  scheduledDate: string; // Formato 'YYYY-MM-DD' ou string formatada

  @Column({ type: 'varchar' })
  scheduledTime: string; // Formato 'HH:mm'

  @Column({ name: 'time_zone', length: 64, default: 'America/Sao_Paulo' })
  timeZone?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
