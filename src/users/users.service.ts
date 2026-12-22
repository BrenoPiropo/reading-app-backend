import { Injectable, ConflictException, NotFoundException, BadRequestException, ForbiddenException, HttpException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository,In,EntityManager } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Book } from '../books/entities/book.entity';
import { Session } from '../sessions/entities/session.entity';
import { Insight } from '../insights/entities/insight.entity';
import { Review } from '../reviews/entities/review.entity';
import { ClubMember,ClubRole } from '../clubs/entities/club-member.entity';
import { ClubMessage } from '../clubs/entities/club-message.entity';
import { ClubReadingProgress } from '../clubs/entities/club-reading-progress.entity';
import { publicBook,sessionView,insightView,reviewView } from '../books/book-response';
import { memberView,messageView,progressView } from '../clubs/club-response';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { privateUserView } from './user-response';
import { ReadingGoalsDto } from './dto/reading-goals.dto';
import {goalPeriods,goalSummary} from './reading-goals';
import {randomUUID} from 'crypto';
import {AvatarFile,validateAvatar} from './profile-avatar';
import {BookStatus} from '../books/entities/book.entity';
import {socialEnabled} from '../common/social-scope.guard';
import {ProfileSettingsDto} from './dto/profile-settings.dto';
import {ReaderReportDto} from './dto/reader-report.dto';
import {decodeClubCover} from '../clubs/club-cover';
function conflict(error: any): never {
  if (error?.code === 'ER_DUP_ENTRY' || error?.driverError?.code === 'ER_DUP_ENTRY') throw new ConflictException('E-mail ja cadastrado.');
  if (error instanceof HttpException) throw error;
  // QueryFailedError may include SQL parameters, including a newly generated password hash.
  throw new InternalServerErrorException('Nao foi possivel concluir a operacao de perfil.');
}
@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}
  private async goalProgress(manager:EntityManager,id:number,now=new Date()){
    const user=await manager.getRepository(User).findOneBy({id});
    if(!user)throw new NotFoundException('Usuario nao encontrado.');
    const {today,periods}=goalPeriods(now,user.timeZone);
    const from=[periods.weekly.start,periods.monthly.start].sort()[0];
    // Sum each registered reading interval, including rereads, across all owned books.
    // Use the same legacy clipping rules as readingMetrics; exclude dates after today.
    const rows=await manager.query(`SELECT DATE_FORMAT(s.readAt,'%Y-%m-%d') AS readDate,
      SUM(CASE WHEN s.start_page>=0 THEN GREATEST(0,LEAST(b.total_pages,s.end_page)-GREATEST(1,s.start_page)+1) ELSE 0 END) AS pages
      FROM reading_sessions s INNER JOIN books b ON b.id=s.book_id
      WHERE b.users_Id=? AND s.readAt>=? AND s.readAt<=? GROUP BY s.readAt`,[id,from,today]);
    return goalSummary({daily:user.dailyGoalPages,weekly:user.weeklyGoalPages??null,monthly:user.monthlyGoalPages??null},now,user.timeZone,rows);
  }
  async readingGoals(id:number){
    return this.userRepository.manager.transaction('REPEATABLE READ',manager=>this.goalProgress(manager,id));
  }
  async saveReadingGoals(id:number,dto:ReadingGoalsDto){
    return this.userRepository.manager.transaction('REPEATABLE READ',async manager=>{
      await manager.getRepository(User).update({id},{dailyGoalPages:dto.daily,weeklyGoalPages:dto.weekly,monthlyGoalPages:dto.monthly});
      return this.goalProgress(manager,id);
    });
  }
  async create(dto: CreateUserDto) {
    const existing = await this.userRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('E-mail ja cadastrado.');
    if (Buffer.byteLength(dto.password, 'utf8') > 72) throw new BadRequestException('Senha excede 72 bytes.');
    const user = this.userRepository.create({ name: dto.name, email: dto.email, password: await bcrypt.hash(dto.password, 12) });
    try { return privateUserView(await this.userRepository.save(user)); } catch (error) { conflict(error); }
  }
  async findOne(id: number) {
    const user = await this.userRepository.findOne({ where: { id }, relations: ['books'] });
    if (!user) throw new NotFoundException('Usuario nao encontrado.');
    return privateUserView(user);
  }
  async update(id: number, dto: UpdateUserDto) {
    try {
      return await this.userRepository.manager.transaction(async manager => {
        const repo = manager.getRepository(User);
        const user = await repo.createQueryBuilder('user').addSelect('user.password').where('user.id = :id', { id }).setLock('pessimistic_write').getOne();
        if (!user) throw new NotFoundException('Usuario nao encontrado.');
        const sensitive = dto.password !== undefined || (dto.email !== undefined && dto.email !== user.email);
        if (sensitive) {
          if (!dto.currentPassword || Buffer.byteLength(dto.currentPassword, 'utf8') > 72 || !await bcrypt.compare(dto.currentPassword, user.password))
            throw new ForbiddenException('Confirme a senha atual.');
          if (dto.password !== undefined && Buffer.byteLength(dto.password, 'utf8') > 72) throw new BadRequestException('Senha excede 72 bytes.');
          if (dto.email !== undefined && dto.email !== user.email && await repo.findOne({ where: { email: dto.email } })) throw new ConflictException('E-mail ja cadastrado.');
          if (dto.password !== undefined) user.password = await bcrypt.hash(dto.password, 12);
          if (dto.email !== undefined && dto.email !== user.email) {user.email = dto.email;user.emailVerifiedAt=null;}
          user.authVersion = (user.authVersion ?? 0) + 1;
        }
        for (const key of ['name', 'theme', 'dailyGoalPages', 'clubNotificationsEnabled', 'readingRemindersEnabled', 'timeZone'] as const) {
          if (dto[key] !== undefined) Object.assign(user, { [key]: dto[key] });
        }
        if(dto.bio!==undefined)user.bio=dto.bio?.trim()||null;
        if(dto.avatarUrl===null){user.avatarUrl=null;await manager.query('DELETE FROM user_avatars WHERE user_id=?',[id]);}
        return privateUserView(await repo.save(user));
      });
    } catch (error) { conflict(error); }
  }
  async uploadAvatar(id:number,file:AvatarFile|undefined){
    const buffer=validateAvatar(file);
    return this.userRepository.manager.transaction(async manager=>{
      const repo=manager.getRepository(User),user=await repo.findOne({where:{id},lock:{mode:'pessimistic_write'}});
      if(!user)throw new NotFoundException('Usuario nao encontrado.');
      await manager.query('INSERT INTO user_avatars(user_id,image) VALUES (?,?) ON DUPLICATE KEY UPDATE image=VALUES(image)',[id,buffer]);
      user.avatarUrl=`/users/${id}/avatar?v=${randomUUID()}`;
      return privateUserView(await repo.save(user));
    });
  }
  async saveProfileSettings(id:number,dto:ProfileSettingsDto){
    const buffer=typeof dto.avatarBase64==='string'?decodeClubCover(dto.avatarBase64):null;
    return this.userRepository.manager.transaction(async manager=>{
      const repo=manager.getRepository(User),user=await repo.findOne({where:{id},lock:{mode:'pessimistic_write'}});
      if(!user)throw new NotFoundException('Usuario nao encontrado.');
      if(user.socialSuspended&&dto.publicProfile)throw new ForbiddenException('Perfil publico indisponivel.');
      user.bio=dto.bio.trim()||null;user.readingProfilePublic=dto.publicProfile;
      if(buffer){await manager.query('INSERT INTO user_avatars(user_id,image) VALUES (?,?) ON DUPLICATE KEY UPDATE image=VALUES(image)',[id,buffer]);user.avatarUrl=`/users/${id}/avatar?v=${randomUUID()}`;}
      else if(dto.avatarBase64===null){await manager.query('DELETE FROM user_avatars WHERE user_id=?',[id]);user.avatarUrl=null;}
      return privateUserView(await repo.save(user));
    });
  }
  async blockedReaders(id:number){
    return this.userRepository.manager.query('SELECT u.id,u.name FROM reader_blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC',[id]);
  }
  async blockReader(id:number,target:number){
    if(id===target)throw new BadRequestException('Nao e possivel bloquear a propria conta.');
    return this.userRepository.manager.transaction(async m=>{
      const [existing]=await m.query('SELECT 1 FROM reader_blocks WHERE blocker_id=? AND blocked_id=?',[id,target]);
      if(!existing){await this.visibleProfile(m,target,id);await m.query('INSERT IGNORE INTO reader_blocks(blocker_id,blocked_id) VALUES (?,?)',[id,target]);}
      return {blocked:true};
    });
  }
  async unblockReader(id:number,target:number){await this.userRepository.manager.query('DELETE FROM reader_blocks WHERE blocker_id=? AND blocked_id=?',[id,target]);return {blocked:false};}
  async reportReader(id:number,target:number,dto:ReaderReportDto){
    if(id===target)throw new BadRequestException('Nao e possivel denunciar a propria conta.');
    return this.userRepository.manager.transaction(async m=>{
      await m.getRepository(User).findOne({where:{id},lock:{mode:'pessimistic_write'}});
      if(dto.messageId){const [message]=await m.query('SELECT 1 FROM club_messages msg JOIN club_members cm ON cm.club_id=msg.club_id WHERE msg.id=? AND msg.user_id=? AND cm.user_id=? AND msg.moderation_hidden=0',[dto.messageId,target,id]);if(!message)throw new NotFoundException('Mensagem nao encontrada.');}
      else await this.visibleProfile(m,target,id);
      const [recent]=await m.query('SELECT id FROM reader_reports WHERE reporter_id=? AND target_id=? AND message_id <=> ? AND status=\'open\' LIMIT 1',[id,target,dto.messageId??null]);
      if(recent)return {accepted:true};
      const [count]=await m.query('SELECT COUNT(*) total FROM reader_reports WHERE reporter_id=? AND created_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)',[id]);
      if(Number(count.total)>=10)throw new BadRequestException('Limite diario de denuncias atingido.');
      await m.query('INSERT INTO reader_reports(id,reporter_id,target_id,message_id,reason,details) VALUES (UUID(),?,?,?,?,?)',[id,target,dto.messageId??null,dto.reason,dto.details?.trim()||null]);return {accepted:true};
    });
  }
  // Non-public profiles can be discovered only by a shared-club reader or while in the global ranking.
  private async visibleProfile(manager:EntityManager,id:number,viewerId:number){
    const user=await manager.getRepository(User).findOneBy({id});
    if(!user)throw new NotFoundException('Leitor nao encontrado.');
    if(id!==viewerId){const [blocked]=await manager.query('SELECT 1 FROM reader_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1',[id,viewerId,viewerId,id]);if(blocked||user.socialSuspended)throw new NotFoundException('Leitor nao encontrado.');}
    if(id!==viewerId&&!user.readingProfilePublic&&!user.readingRankingEnabled){
      const [shared]=await manager.query('SELECT 1 AS allowed FROM club_members a JOIN club_members b ON a.club_id=b.club_id WHERE a.user_id=? AND b.user_id=? LIMIT 1',[id,viewerId]);
      if(!shared){
        const published=socialEnabled(process.env)&&process.env.COMMUNITY_ENABLED==='true'&&await manager.query('SELECT 1 FROM books b WHERE b.users_Id=? AND (EXISTS(SELECT 1 FROM reviews r WHERE r.book_id=b.id AND r.is_public=1) OR EXISTS(SELECT 1 FROM insights i WHERE i.book_id=b.id AND i.is_public=1)) LIMIT 1',[id]);
        if(!published||!published.length)throw new NotFoundException('Leitor nao encontrado.');
      }
    }
    return user;
  }
  async readAvatar(id:number,viewerId:number){
    return this.userRepository.manager.transaction('REPEATABLE READ',async manager=>{
      const user=await this.visibleProfile(manager,id,viewerId);
      if(!user.avatarUrl)throw new NotFoundException('Foto nao encontrada.');
      const [row]=await manager.query('SELECT image FROM user_avatars WHERE user_id=?',[id]);
      if(!row?.image)throw new NotFoundException('Foto nao encontrada.');
      return row.image as Buffer;
    });
  }
  async readerProfile(id:number,viewerId:number){
    return this.userRepository.manager.transaction('REPEATABLE READ',async manager=>{
      const user=await this.visibleProfile(manager,id,viewerId);
      const profile={id:user.id,name:user.name,bio:user.bio??null,avatarUrl:user.avatarUrl??null,publicProfile:!!user.readingProfilePublic};
      if(id!==viewerId&&!user.readingProfilePublic)return {...profile,goals:null,totalXp:null,currentStreak:null,longestStreak:null};
      const summary=await this.goalProgress(manager,id);
      const [xp]=await manager.query('SELECT total_xp totalXp FROM gamification_profiles WHERE user_id=? AND reconciled_at IS NOT NULL',[id]);
      const dates=await manager.query("SELECT DISTINCT DATE_FORMAT(s.readAt,'%Y-%m-%d') readDate FROM reading_sessions s JOIN books b ON b.id=s.book_id WHERE b.users_Id=? AND s.readAt<=? ORDER BY readDate",[id,summary.today]);
      let run=0,longestStreak=0,previous=-Infinity;
      for(const row of dates){const day=Date.parse(row.readDate);run=day-previous===86400000?run+1:1;longestStreak=Math.max(longestStreak,run);previous=day;}
      const currentStreak=Date.parse(summary.today)-previous<=86400000?run:0;
      return {...profile,goals:summary.goals,totalXp:Number(xp?.totalXp??0),currentStreak,longestStreak};
    });
  }
  async readerShelf(id:number,viewerId:number,status:string,after?:string){
    const statuses:Record<string,BookStatus[]>={finished:[BookStatus.FINISHED],reading:[BookStatus.READING,BookStatus.PAUSED],to_read:[BookStatus.TO_READ]};
    if(!Object.prototype.hasOwnProperty.call(statuses,status)||after!==undefined&&(!/^\d+$/.test(after)||!Number.isSafeInteger(Number(after))))throw new BadRequestException('Filtro invalido.');
    return this.userRepository.manager.transaction('REPEATABLE READ',async manager=>{
      const user=await this.visibleProfile(manager,id,viewerId);
      if(id!==viewerId&&!user.readingProfilePublic)throw new NotFoundException('Estante privada.');
      const query=manager.getRepository(Book).createQueryBuilder('b').select(['b.id','b.title','b.author','b.coverUrl','b.status','b.isbn','b.editionKey'])
        .where('b.userId=:id',{id}).andWhere('b.status IN (:...statuses)',{statuses:statuses[status]}).orderBy('b.id','DESC').take(26);
      if(after!==undefined)query.andWhere('b.id<:after',{after:Number(after)});
      const books=await query.getMany();
      return {items:books.slice(0,25).map(b=>({id:b.id,title:b.title,author:b.author,coverUrl:b.coverUrl,status:b.status,isbn:b.isbn,editionKey:b.editionKey})),nextCursor:books.length>25?String(books[24].id):null};
    });
  }
  async setReadingProfileVisibility(id:number,publicProfile:boolean){
    if(typeof publicProfile!=='boolean')throw new BadRequestException('Informe a visibilidade explicitamente.');
    if(publicProfile&&(await this.userRepository.findOneBy({id}))?.socialSuspended)throw new ForbiddenException('Perfil publico indisponivel.');
    const changed=await this.userRepository.update({id},{readingProfilePublic:publicProfile});
    if(!changed.affected)throw new NotFoundException('Usuario nao encontrado.');
    return {publicProfile};
  }
  async setPrivacy(id: number, publicProfile: boolean) {
    if (typeof publicProfile !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    const result = await this.userRepository.update({ id }, { publicProfile });
    if (!result.affected) throw new NotFoundException('Usuario nao encontrado.');
    return { publicProfile };
  }
  async exportOwn(id:number){
    return this.userRepository.manager.transaction('REPEATABLE READ',async manager=>{
      const user=await manager.getRepository(User).findOne({where:{id}});
      if(!user)throw new NotFoundException('Usuario nao encontrado.');
      const books=await manager.getRepository(Book).find({where:{userId:id}}),ids=books.map(b=>b.id);
      const [sessions,insights,reviews,memberships,messages,progress]=await Promise.all([
        ids.length?manager.getRepository(Session).find({where:{bookId:In(ids)}}):[],
        ids.length?manager.getRepository(Insight).find({where:{bookId:In(ids)}}):[],
        ids.length?manager.getRepository(Review).find({where:{bookId:In(ids)}}):[],
        manager.getRepository(ClubMember).find({where:{userId:id}}),
        manager.getRepository(ClubMessage).find({where:{userId:id}}),
        manager.getRepository(ClubReadingProgress).find({where:{userId:id}})
      ]);
      const xp=await manager.query('SELECT type,amount,created_at createdAt FROM xp_events WHERE user_id=?',[id]);
      const missions=await manager.query('SELECT mission_code missionCode,progress,target,completed_at completedAt FROM mission_progress WHERE user_id=?',[id]);
      return {exportedAt:new Date().toISOString(),profile:privateUserView(user),books:books.map(publicBook),sessions:sessions.map(sessionView),insights:insights.map(insightView),reviews:reviews.map(reviewView),memberships:memberships.map(memberView),messages:messages.map(messageView),progress:progress.map(progressView),xp,missions};
    });
  }
  async remove(id:number,currentPassword:string):Promise<void>{
    await this.userRepository.manager.transaction(async manager=>{
      const repo=manager.getRepository(User),user=await repo.createQueryBuilder('u').addSelect('u.password').where('u.id = :id',{id}).setLock('pessimistic_write').getOne();
      if(!user)throw new NotFoundException('Usuario nao encontrado.');
      if(!currentPassword||Buffer.byteLength(currentPassword,'utf8')>72||!await bcrypt.compare(currentPassword,user.password))throw new ForbiddenException('Confirme a senha atual.');
      if(await manager.getRepository(ClubMember).count({where:{userId:id,role:ClubRole.LEADER}}))throw new ConflictException('Conta lidera clube. Resolva a lideranca com suporte antes de excluir.');
      // The database cascades own books, sessions, notes, reviews, memberships, messages, push, XP.
      await repo.remove(user);
    });
  }
}
