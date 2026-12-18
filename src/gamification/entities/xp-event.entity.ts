import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';
@Entity('xp_events') @Index(['sourceKey'],{unique:true})
export class XpEvent {
 @PrimaryGeneratedColumn('uuid') id:string;
 @Column({name:'user_id'}) userId:number;
 @Column({name:'source_key',length:190}) sourceKey:string;
 @Column({length:40}) type:string;
 @Column({type:'int',unsigned:true}) amount:number;
 @Column({type:'json',nullable:true}) metadata:Record<string,unknown>|null;
 @ManyToOne(()=>User,{onDelete:'CASCADE'}) @JoinColumn({name:'user_id'}) user:User;
 @CreateDateColumn({name:'created_at'}) createdAt:Date;
}
