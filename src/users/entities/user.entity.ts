import { PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany, Entity } from 'typeorm';
import { Book } from '../../books/entities/book.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ name: 'public_profile', default: false })
  publicProfile: boolean;

  @Column({ unique: true })
  email: string;

  @Column({ name: 'auth_version', type: 'int', unsigned: true, default: 0 })
  authVersion?: number;

  @Column({ name: "email_verified_at", type: "datetime", nullable: true })
  emailVerifiedAt?: Date | null;

  @Column({ select: false })
  password: string;

  @Column({ type: 'enum', enum: ['light', 'dark'], default: 'dark' })
  theme: 'light' | 'dark';

  @Column({ name: 'daily_goal_pages', type: 'int', unsigned: true, default: 20 })
  dailyGoalPages: number;

  @Column({ name: 'club_notifications_enabled', default: true })
  clubNotificationsEnabled: boolean;

  @Column({ name: 'reading_reminders_enabled', default: true })
  readingRemindersEnabled: boolean;

  @Column({ name: 'time_zone', length: 64, default: 'America/Sao_Paulo' })
  timeZone?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @OneToMany(() => Book, (book) => book.user)
  books: Book[];

}
