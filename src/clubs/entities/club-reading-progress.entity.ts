import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Club } from './club.entity';import { ClubBook } from './club-book.entity';import { User } from '../../users/entities/user.entity';
@Entity('club_reading_progress')
export class ClubReadingProgress {
 @PrimaryGeneratedColumn('uuid') id:string;
 @Column({name:'club_id'}) clubId:string; @ManyToOne(()=>Club,{onDelete:'CASCADE'}) @JoinColumn({name:'club_id'}) club:Club;
 @Column({name:'club_book_id'}) clubBookId:string; @ManyToOne(()=>ClubBook,{onDelete:'CASCADE'}) @JoinColumn({name:'club_book_id'}) clubBook:ClubBook;
 @Column({name:'user_id'}) userId:number; @ManyToOne(()=>User,{onDelete:'CASCADE'}) @JoinColumn({name:'user_id'}) user:User;
 @Column({name:'current_page',type:'int',default:0}) currentPage:number;
 @Column({type:'decimal',precision:5,scale:2,default:0}) percentage:number;
 @CreateDateColumn({name:'created_at'}) createdAt:Date; @UpdateDateColumn({name:'updated_at'}) updatedAt:Date;
}
