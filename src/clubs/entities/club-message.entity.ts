import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Club } from './club.entity';
import { User } from '../../users/entities/user.entity';

@Entity('club_messages')
export class ClubMessage {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'club_id' }) clubId: string;
  @ManyToOne(() => Club, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'club_id' }) club: Club;
  @Column({ name: 'user_id' }) userId: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' }) user: User;
  @Column({ type: 'text' }) content: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
