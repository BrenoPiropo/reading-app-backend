import { Column, CreateDateColumn, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';
@Entity('gamification_profiles')
export class GamificationProfile {
 @PrimaryGeneratedColumn() id:number;
 @Column({name:'user_id',unique:true}) userId:number;
 @Column({name:'total_xp',type:'int',unsigned:true,default:0}) totalXp:number;
 @OneToOne(()=>User,{onDelete:'CASCADE'}) @JoinColumn({name:'user_id'}) user:User;
 @CreateDateColumn({name:'created_at'}) createdAt:Date;
 @UpdateDateColumn({name:'updated_at'}) updatedAt:Date;
}
