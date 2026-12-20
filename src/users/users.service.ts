import { Injectable, ConflictException, NotFoundException, BadRequestException, ForbiddenException, HttpException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository,In } from 'typeorm';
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
function conflict(error: any): never {
  if (error?.code === 'ER_DUP_ENTRY' || error?.driverError?.code === 'ER_DUP_ENTRY') throw new ConflictException('E-mail ja cadastrado.');
  if (error instanceof HttpException) throw error;
  // QueryFailedError may include SQL parameters, including a newly generated password hash.
  throw new InternalServerErrorException('Nao foi possivel concluir a operacao de perfil.');
}
@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}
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
        return privateUserView(await repo.save(user));
      });
    } catch (error) { conflict(error); }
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
