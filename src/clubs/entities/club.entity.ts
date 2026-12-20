import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ClubMember } from './club-member.entity';
import { ClubMeeting } from './club-meeting.entity';
import { ClubGoal } from './club-goal.entity';

export enum ClubVisibility { PUBLIC = 'PUBLIC', PRIVATE = 'PRIVATE' }

@Entity('clubs')
export class Club {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 150 }) name: string;
  @Column({ type: 'varchar', length: 80, default: 'Literatura' }) genre: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ name: 'current_book', type: 'varchar', length: 180, nullable: true }) currentBook: string | null;
  @Column({ type: 'varchar', nullable: true }) avatarUrl: string | null;
  @Column({ name: 'reading_period', type: 'enum', enum: ['WEEKLY','MONTHLY'], default: 'MONTHLY' }) readingPeriod: 'WEEKLY' | 'MONTHLY';
  @Column({ name: 'reading_authorized', default: false }) readingAuthorized: boolean;
  @Column({ type: 'varchar', nullable: true }) coverUrl: string | null;
  @Column({ type: 'enum', enum: ClubVisibility, default: ClubVisibility.PUBLIC }) visibility: ClubVisibility;
  @Column({ type: 'varchar', length: 12, nullable: true, unique: true }) inviteCode: string | null;
  @Column({ name: 'invite_expires_at', type: 'datetime', nullable: true }) inviteExpiresAt: Date | null;
  @OneToMany(() => ClubMember, (member) => member.club, { cascade: true }) members: ClubMember[];
  @OneToMany(() => ClubMeeting, (meeting) => meeting.club, { cascade: true }) meetings: ClubMeeting[];
  @OneToMany(() => ClubGoal, (goal) => goal.club, { cascade: true }) goals: ClubGoal[];
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
