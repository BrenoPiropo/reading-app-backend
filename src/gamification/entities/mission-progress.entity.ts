import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';
@Entity('mission_progress') @Index(['userId','missionCode'],{unique:true})
export class MissionProgress {
 @PrimaryGeneratedColumn() id:number;
 @Column({name:'user_id'}) userId:number;
 @Column({name:'mission_code',length:60}) missionCode:string;
 @Column({type:'int',unsigned:true,default:0}) progress:number;
 @Column({type:'int',unsigned:true}) target:number;
 @Column({name:'completed_at',type:'datetime',nullable:true}) completedAt:Date|null;
 @ManyToOne(()=>User,{onDelete:'CASCADE'}) @JoinColumn({name:'user_id'}) user:User;
 @UpdateDateColumn({name:'updated_at'}) updatedAt:Date;
}
