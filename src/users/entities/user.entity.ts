import { PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany, Entity } from 'typeorm';
import { Book } from '../../books/entities/book.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({type:'varchar',length:250,nullable:true})
  bio?:string|null;

  @Column({name:'avatar_url',type:'varchar',length:255,nullable:true})
  avatarUrl?:string|null;

  @Column({name:'reading_profile_public',default:false})
  readingProfilePublic?:boolean;

  @Column({name:'social_suspended',default:false})
  socialSuspended?:boolean;

  @Column({ name: 'public_profile', default: false })
  publicProfile: boolean;

  @Column({name:'reading_ranking_enabled',default:false})
  readingRankingEnabled:boolean;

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

  @Column({ name: 'weekly_goal_pages', type: 'int', unsigned: true, nullable: true })
  weeklyGoalPages?: number | null;

  @Column({ name: 'monthly_goal_pages', type: 'int', unsigned: true, nullable: true })
  monthlyGoalPages?: number | null;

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
