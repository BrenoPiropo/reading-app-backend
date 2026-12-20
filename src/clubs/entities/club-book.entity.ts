import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Club } from './club.entity';
export enum ClubBookStatus { CURRENT='lendo_atualmente', COMPLETED='concluido' }
@Entity('club_books')
export class ClubBook {
 @PrimaryGeneratedColumn('uuid') id:string;
 @Column({name:'club_id'}) clubId:string;
 @ManyToOne(()=>Club,{onDelete:'CASCADE'}) @JoinColumn({name:'club_id'}) club:Club;
 @Column({length:180}) title:string;
 @Column({type:"varchar",length:150,nullable:true}) author:string|null;
 @Column({name:'cover_url',type:"varchar",nullable:true}) coverUrl:string|null;
 @Column({name:'total_pages',type:'int',default:0}) totalPages:number;
 @Column({type:'enum',enum:ClubBookStatus,default:ClubBookStatus.CURRENT}) status:ClubBookStatus;
 @Column({name:'started_at',type:'date',nullable:true}) startedAt:string|null;
 @Column({name:'completed_at',type:'date',nullable:true}) completedAt:string|null;
 @CreateDateColumn({name:'created_at'}) createdAt:Date;
 @UpdateDateColumn({name:'updated_at'}) updatedAt:Date;
}
