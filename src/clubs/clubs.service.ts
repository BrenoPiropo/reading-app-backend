import {
  NotFoundException,
  BadRequestException,
  ConflictException,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { clubDirectory, clubDetail } from './club-queries';
import { datedPage, pageLimit } from '../common/pagination';
import { randomBytes, createHash } from 'crypto';
import { User } from '../users/entities/user.entity';
import { ClubVisibility, Club } from './entities/club.entity';
import { ClubRole, ClubMember } from './entities/club-member.entity';
import { ClubMeeting } from './entities/club-meeting.entity';
import { ClubGoal } from './entities/club-goal.entity';
import { ClubMessage } from './entities/club-message.entity';
import { ClubBookStatus, ClubBook } from './entities/club-book.entity';
import { ClubReadingProgress } from './entities/club-reading-progress.entity';
import { isCivilDate } from '../books/reading-metrics';
import { meetingDraft } from './meeting-draft';
import { decodeClubCover } from './club-cover';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateClubBookDto } from './dto/create-club-book.dto';
import { UpdateClubDto } from './dto/update-club.dto';
import { CreateClubDto } from './dto/create-club.dto';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { CreateGoalDto } from './dto/create-goal.dto';
import {
  bookView,
  completedMemberIds,
  goalView,
  meetingView,
  memberView,
  messageView,
  privateClubView,
  progressView,
  publicClubView,
} from './club-response';

@Injectable()
export class ClubsService {
  constructor(
    @InjectRepository(Club) private readonly clubs: Repository<Club>,
    @InjectRepository(ClubMember)
    private readonly members: Repository<ClubMember>,
    @InjectRepository(ClubMeeting)
    private readonly _meetings: Repository<ClubMeeting>,
    @InjectRepository(ClubGoal) private readonly goals: Repository<ClubGoal>,
    @InjectRepository(ClubMessage)
    private readonly messages: Repository<ClubMessage>,
    @InjectRepository(ClubBook)
    private readonly clubBooks: Repository<ClubBook>,
    @InjectRepository(ClubReadingProgress)
    private readonly progress: Repository<ClubReadingProgress>,
    private readonly notifications: NotificationsService,
  ) {}

  private code() {
    return randomBytes(6).toString('hex').toUpperCase();
  }
  private issueInvite(club: Club) {
    club.inviteCode = this.code();
    club.inviteExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
  private async lockClub(manager: EntityManager, id: string) {
    const club = await manager
      .getRepository(Club)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!club) throw new NotFoundException('Clube nao encontrado.');
    return club;
  }
  private async lockedLeader(
    manager: EntityManager,
    clubId: string,
    userId: number,
  ) {
    const club = await this.lockClub(manager, clubId);
    const member = await manager
      .getRepository(ClubMember)
      .findOne({ where: { clubId, userId } });
    if (!member || member.role !== ClubRole.LEADER)
      throw new ForbiddenException('Apenas o lider pode realizar esta acao.');
    return club;
  }
  async transferLeadership(clubId: string, userId: number, targetId: string) {
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockedLeader(manager, clubId, userId);
      const repo = manager.getRepository(ClubMember);
      const leaders = await repo.find({
        where: { clubId, role: ClubRole.LEADER },
      });
      const target = await repo.findOne({ where: { id: targetId, clubId } });
      const caller=leaders.find(m=>m.userId===userId);
      if(!caller)throw new ForbiddenException('Apenas o lider pode realizar esta acao.');
      if (
        !target ||
        target.userId === userId
      )
        throw new BadRequestException('Selecione outro membro do clube.');
      const targetUser = await manager
        .getRepository(User)
        .findOne({
          where: { id: target.userId },
          lock: { mode: 'pessimistic_write' },
        });
      if (!targetUser) throw new ConflictException('Membro indisponivel.');
      const promoted = target.role===ClubRole.LEADER?{affected:1}:await repo.update(
        { id: target.id, clubId, role: ClubRole.MEMBER },
        { role: ClubRole.LEADER },
      );
      const demoted = await repo.update(
        { id: caller.id, clubId, role: ClubRole.LEADER },
        { role: ClubRole.MEMBER },
      );
      if (promoted.affected !== 1 || demoted.affected !== 1)
        throw new ConflictException('Lideranca mudou.');
      return { transferred: true };
    });
  }
  async promoteMember(clubId:string,userId:number,targetId:string){
    return this.clubs.manager.transaction(async manager=>{
      await this.lockedLeader(manager,clubId,userId);
      const repo=manager.getRepository(ClubMember);
      const target=await repo.findOne({where:{id:targetId,clubId}});
      if(!target)throw new NotFoundException('Membro nao encontrado.');
      if(target.role===ClubRole.LEADER)return {promoted:true};
      const result=await repo.update({id:targetId,clubId,role:ClubRole.MEMBER},{role:ClubRole.LEADER});
      if(result.affected!==1)throw new ConflictException('Lideranca mudou.');
      return {promoted:true};
    });
  }
  private async addMember(
    manager: EntityManager,
    clubId: string,
    userId: number,
  ) {
    const members = manager.getRepository(ClubMember);
    if (await members.findOne({ where: { clubId, userId } }))
      throw new ConflictException('Voce ja participa deste clube.');
    return members.save(
      members.create({ clubId, userId, role: ClubRole.MEMBER }),
    );
  }

  async listPage(userId: number | null, limit?: string, cursor?: string, viewerId: number | null = userId) {
    return clubDirectory(this.clubs, this.members, userId, limit, cursor, viewerId);
  }

  async findPublic(viewerId?:number) {
    const clubs = await this.clubs.find({
      where: { visibility: ClubVisibility.PUBLIC },
      relations: ['members'],
      order: { createdAt: 'DESC' },
    });
    return clubs.map(club=>publicClubView(club,viewerId));
  }

  async findForUser(userId: number) {
    const clubs = await this.clubs
      .createQueryBuilder('club')
      .innerJoin('club.members', 'membership', 'membership.userId = :userId', {
        userId,
      })
      .leftJoinAndSelect('club.members', 'members')
      .leftJoinAndSelect('members.user', 'memberUser')
      .leftJoinAndSelect('club.meetings', 'meetings')
      .leftJoinAndSelect('club.goals', 'goals')
      .orderBy('club.updatedAt', 'DESC')
      .getMany();
    return clubs.map((club) => privateClubView(club, userId));
  }

  async create(dto: CreateClubDto, userId: number) {
    const id = await this.clubs.manager.transaction(async (manager) => {
      const clubs = manager.getRepository(Club);
      const members = manager.getRepository(ClubMember);
      const club = clubs.create({
        name: dto.name,
        genre: dto.genre,
        description: dto.description,
        readingPeriod: dto.readingPeriod.toUpperCase() as Club['readingPeriod'],
        currentBook: dto.currentBook,
        avatarUrl: dto.avatarUrl,
        coverUrl:
          dto.coverImage ||
          'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=900',
        visibility: dto.visibility,
        inviteCode: null,
        inviteExpiresAt: null,
      });
      if (club.visibility === ClubVisibility.PRIVATE) this.issueInvite(club);
      const saved = await clubs.save(club);
      await members.save(
        members.create({ clubId: saved.id, userId, role: ClubRole.LEADER }),
      );
      return saved.id;
    });
    return this.findOneForMember(id, userId);
  }

  async update(clubId: string, dto: UpdateClubDto, userId: number) {
    await this.clubs.manager.transaction(async (manager) => {
      const club = await this.lockedLeader(manager, clubId, userId);
      const next = dto.visibility?.toUpperCase() as ClubVisibility | undefined;
      if (next && next !== club.visibility) {
        club.visibility = next;
        club.inviteCode = null;
        club.inviteExpiresAt = null;
        if (next === ClubVisibility.PRIVATE) this.issueInvite(club);
      }
      for (const key of [
        'name',
        'genre',
        'description',
        'currentBook',
      ] as const) {
        if (dto[key] !== undefined) club[key] = dto[key];
      }
      if (dto.coverImage !== undefined){
        club.coverUrl = dto.coverImage;
        await manager.query('DELETE FROM club_covers WHERE club_id=?',[clubId]);
      }
      if (dto.readingPeriod !== undefined)
        club.readingPeriod =
          dto.readingPeriod.toUpperCase() as Club['readingPeriod'];
      await manager.getRepository(Club).save(club);
    });
    return this.findOneForMember(clubId, userId);
  }

  async uploadCover(clubId:string,userId:number,raw:string){
    await this.assertLeader(clubId,userId);
    const image=decodeClubCover(raw);
    await this.clubs.manager.transaction(async manager=>{
      const club=await this.lockedLeader(manager,clubId,userId);
      await manager.query('INSERT INTO club_covers(club_id,image) VALUES (?,?) ON DUPLICATE KEY UPDATE image=VALUES(image)',[clubId,image]);
      club.coverUrl=`/clubs/${clubId}/cover?v=${randomBytes(8).toString('hex')}`;
      await manager.getRepository(Club).save(club);
    });
    return this.findOneForMember(clubId,userId);
  }

  async readCover(clubId:string,userId:number):Promise<Buffer>{
    const [row]=await this.clubs.manager.query("SELECT f.image FROM club_covers f JOIN clubs c ON c.id=f.club_id LEFT JOIN club_members m ON m.club_id=c.id AND m.user_id=? WHERE f.club_id=? AND (c.visibility='PUBLIC' OR m.id IS NOT NULL) AND c.coverUrl LIKE '/clubs/%/cover?v=%'",[userId,clubId]);
    if(!row?.image)throw new NotFoundException('Capa nao encontrada.');
    return row.image;
  }

  async manageInvite(clubId: string, userId: number, rotate: boolean) {
    await this.clubs.manager.transaction(async (manager) => {
      const club = await this.lockedLeader(manager, clubId, userId);
      club.inviteCode = null;
      club.inviteExpiresAt = null;
      if (rotate) this.issueInvite(club);
      await manager.getRepository(Club).save(club);
    });
    return this.findOneForMember(clubId, userId);
  }

  async authorizeReading(clubId: string, userId: number) {
    await this.assertLeader(clubId, userId);
    await this.clubs.manager.transaction(async (manager) => {
      await this.lockedLeader(manager, clubId, userId);
      await manager
        .getRepository(Club)
        .update({ id: clubId }, { readingAuthorized: true });
    });
    return this.findOneForMember(clubId, userId);
  }

  async completeGoal(clubId: string, goalId: string, userId: number) {
    await this.assertMember(clubId, userId);
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockClub(manager, clubId);
      const member = await manager
        .getRepository(ClubMember)
        .findOne({ where: { clubId, userId } });
      if (!member) throw new NotFoundException('Clube nao encontrado.');
      const goals = manager.getRepository(ClubGoal),
        goal = await goals.findOne({ where: { id: goalId, clubId } });
      if (!goal) throw new NotFoundException('Meta nao encontrada.');
      await manager.query(
        'INSERT IGNORE INTO club_goal_completions(goal_id,member_id) VALUES (?,?)',
        [goalId, member.id],
      );
      const rows: { userId: number }[] = await manager.query(
        'SELECT m.user_id userId FROM club_goal_completions c JOIN club_members m ON m.id=c.member_id WHERE c.goal_id=? ORDER BY c.completed_at,m.user_id',
        [goalId],
      );
      // Legacy response projection, kept transactionally consistent with normalized rows.
      goal.completedUserIds = rows.map((r) => Number(r.userId));
      await goals.save(goal);
      return goalView(
        goal,
        await manager.getRepository(ClubMember).find({ where: { clubId } }),
      );
    });
  }

  async pageMessages(
    clubId: string,
    userId: number,
    limit?: string,
    cursor?: string,
  ) {
    await this.assertMember(clubId, userId);
    const page = await datedPage(
      this.messages
        .createQueryBuilder('m')
        .leftJoinAndSelect('m.user', 'user')
        .where('m.clubId=:clubId', { clubId })
        .andWhere('m.moderation_hidden=0 AND user.social_suspended=0')
        .andWhere('NOT EXISTS (SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=:viewer AND b.blocked_id=m.user_id) OR (b.blocked_id=:viewer AND b.blocker_id=m.user_id))',{viewer:userId}),
      'm',
      'createdAt',
      pageLimit(limit),
      cursor,
      true,
    );
    return { ...page, items: page.items.map(messageView) };
  }
  async getMessages(clubId: string, userId: number) {
    await this.assertMember(clubId, userId);
    return (
      await this.messages.createQueryBuilder('m').leftJoinAndSelect('m.user','user')
        .where('m.clubId=:clubId',{clubId})
        .andWhere('m.moderation_hidden=0 AND user.social_suspended=0')
        .andWhere('NOT EXISTS (SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=:viewer AND b.blocked_id=m.user_id) OR (b.blocked_id=:viewer AND b.blocker_id=m.user_id))',{viewer:userId})
        .orderBy('m.createdAt','DESC').addOrderBy('m.id','DESC').take(200).getMany()
    )
      .reverse()
      .map(messageView);
  }

  async createMessage(clubId: string, userId: number, content: string) {
    await this.assertMember(clubId, userId);
    const [sender]=await this.clubs.manager.query('SELECT social_suspended FROM users WHERE id=?',[userId]);
    if(!sender||Number(sender.social_suspended)===1)throw new ForbiddenException('Mensagens indisponiveis para esta conta.');
    const text = typeof content === 'string' ? content.trim() : '';
    if (!text || text.length > 2000)
      throw new BadRequestException('Mensagem invalida.');
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockClub(manager, clubId);
      if (
        !(await manager
          .getRepository(ClubMember)
          .findOne({ where: { clubId, userId } }))
      )
        throw new NotFoundException('Clube nao encontrado.');
      const repo = manager.getRepository(ClubMessage),
        message = await repo.save(
          repo.create({ clubId, userId, content: text }),
        );
      const saved = await repo.findOne({
        where: { id: message.id, clubId },
        relations: ['user'],
      });
      if (!saved) throw new NotFoundException('Mensagem nao encontrada.');
      return messageView(saved);
    });
  }

  async assertMember(clubId: string, userId: number): Promise<ClubMember> {
    if (
      typeof clubId !== 'string' ||
      !clubId.trim() ||
      !Number.isSafeInteger(userId) ||
      userId <= 0
    ) {
      throw new ForbiddenException('Identificação autenticada ausente.');
    }
    const membership = await this.members.findOne({
      where: { clubId, userId },
    });
    if (!membership) throw new NotFoundException('Clube não encontrado.');
    return membership;
  }

  private async assertLeader(clubId: string, userId: number) {
    const membership = await this.assertMember(clubId, userId);
    if (membership.role !== ClubRole.LEADER)
      throw new ForbiddenException('Apenas líderes podem realizar esta ação.');
  }

  async findOneForMember(id: string, userId: number) {
    await this.assertMember(id, userId);
    return clubDetail(this.clubs, this.clubBooks, this.progress, id, userId);
  }

  async joinPublic(clubId: string, userId: number) {
    await this.clubs.manager.transaction(async (manager) => {
      const club = await this.lockClub(manager, clubId);
      if (club.visibility !== ClubVisibility.PUBLIC)
        throw new NotFoundException('Clube publico nao encontrado.');
      await this.addMember(manager, clubId, userId);
    });
    return this.findOneForMember(clubId, userId);
  }

  async joinPrivateClub(inviteCode: string, userId: number) {
    return this.clubs.manager.transaction(async (manager) => {
      const code = inviteCode.toUpperCase();
      const club = await manager
        .getRepository(Club)
        .findOne({
          where: { inviteCode: code },
          lock: { mode: 'pessimistic_write' },
        });
      if (
        !club ||
        !club.inviteExpiresAt ||
        club.inviteExpiresAt.getTime() <= Date.now()
      )
        throw new NotFoundException('Codigo de convite invalido ou expirado.');
      return memberView(await this.addMember(manager, club.id, userId));
    });
  }

  async addBook(
    clubId: string,
    dto: CreateClubBookDto,
    userId: number,
    key?: string,
  ) {
    if (key !== undefined && !/^[A-Za-z0-9_-]{1,80}$/.test(key))
      throw new BadRequestException('Invalid Idempotency-Key');
    const hash = createHash('sha256')
      .update(
        JSON.stringify([
          userId,
          dto.title,
          dto.author,
          dto.totalPages,
          dto.coverUrl ?? null,
        ]),
      )
      .digest('hex');
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockedLeader(manager, clubId, userId);
      const repo = manager.getRepository(ClubBook);
      if (key) {
        const [previous] = await manager.query(
          'SELECT payload_hash,book_id FROM club_book_requests WHERE club_id=? AND request_key=?',
          [clubId, key],
        );
        if (previous) {
          if (previous.payload_hash !== hash || !previous.book_id)
            throw new ConflictException('Idempotency-Key already used.');
          const book = await repo.findOne({
            where: { id: previous.book_id, clubId },
          });
          if (!book) throw new ConflictException('Book no longer exists.');
          return bookView(book);
        }
      }
      const active = await repo.findOne({
        where: { clubId, status: ClubBookStatus.CURRENT },
      });
      if (active) {
        active.status = ClubBookStatus.COMPLETED;
        active.completedAt = new Date().toISOString().slice(0, 10);
        await repo.save(active);
        await this.notifications.notifyClub(
          clubId,
          'CLUB_BOOK_FINISHED',
          'A leitura de ' + active.title + ' foi concluida no clube.',
          { clubId, bookId: active.id },
          active.id,
          manager,
        );
      }
      const book = await repo.save(
        repo.create({
          ...dto,
          clubId,
          status: ClubBookStatus.CURRENT,
          startedAt: new Date().toISOString().slice(0, 10),
          completedAt: null,
        }),
      );
      await this.notifications.notifyClub(
        clubId,
        'CLUB_BOOK_NEW',
        'Novo livro no clube: ' + book.title,
        { clubId, bookId: book.id },
        book.id,
        manager,
      );
      if (key)
        await manager.query(
          'INSERT INTO club_book_requests(club_id,request_key,payload_hash,book_id) VALUES (?,?,?,?)',
          [clubId, key, hash, book.id],
        );
      return bookView(book);
    });
  }

  async updateProgress(clubId: string, userId: number, currentPage: number) {
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockClub(manager, clubId);
      if (
        !(await manager
          .getRepository(ClubMember)
          .findOne({ where: { clubId, userId } }))
      )
        throw new NotFoundException('Clube nao encontrado.');
      const book = await manager
        .getRepository(ClubBook)
        .findOne({ where: { clubId, status: ClubBookStatus.CURRENT } });
      if (!book) throw new NotFoundException('Nenhum livro atual.');
      if (
        !Number.isInteger(currentPage) ||
        currentPage < 0 ||
        currentPage > book.totalPages
      )
        throw new BadRequestException('Pagina invalida.');
      // Authorization is informational: members can record actual reading before official kickoff.
      const repo = manager.getRepository(ClubReadingProgress);
      const item =
        (await repo.findOne({
          where: { clubId, clubBookId: book.id, userId },
        })) || repo.create({ clubId, clubBookId: book.id, userId });
      item.currentPage = currentPage;
      item.percentage =
        book.totalPages > 0 ? (100 * currentPage) / book.totalPages : 0;
      return progressView(await repo.save(item));
    });
  }
  async removeMember(clubId: string, memberId: string, userId: number) {
    await this.clubs.manager.transaction(async (manager) => {
      await this.lockedLeader(manager, clubId, userId);
      const repo = manager.getRepository(ClubMember),
        member = await repo.findOne({ where: { id: memberId, clubId } });
      if (!member) throw new NotFoundException('Membro nao encontrado.');
      if (member.role === ClubRole.LEADER)
        throw new BadRequestException('O lider nao pode ser removido.');
      await repo.remove(member);
      const goals = manager.getRepository(ClubGoal);
      for (const goal of await goals.find({ where: { clubId } })) {
        goal.completedUserIds = (goal.completedUserIds || [])
          .map(Number)
          .filter((id) => id !== member.userId);
        await goals.save(goal);
      }
    });
  }

  async createMeeting(clubId: string, dto: CreateMeetingDto, userId: number) {
    await this.assertLeader(clubId, userId);
    const draft=meetingDraft(dto);
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockedLeader(manager, clubId, userId);
      const book = await manager
        .getRepository(ClubBook)
        .findOne({ where: { clubId, status: ClubBookStatus.CURRENT } });
      const repo = manager.getRepository(ClubMeeting),
        meeting = await repo.save(
          repo.create({
            clubId,
            clubBookId: book?.id,
            title: draft.title,
            meetingUrl: draft.meetingUrl,
            scheduledDate: draft.date,
            scheduledTime: draft.time,
            timeZone: draft.zone,
          }),
        );
      await this.notifications.notifyClub(
        clubId,
        'CLUB_MEETING_NEW',
        'Uma nova reuniao foi marcada.',
        { clubId, meetingId: meeting.id },
        meeting.id,
        manager,
      );
      if(draft.reminder)await this.notifications.scheduleMeetingReminder(
        clubId,
        meeting.id,
        draft.date,
        draft.time,
        draft.zone,
        manager,
      );
      return meetingView(meeting);
    });
  }

  async createGoal(clubId: string, dto: CreateGoalDto, userId: number) {
    await this.assertLeader(clubId, userId);
    if (
      !isCivilDate(dto.startDate) ||
      !isCivilDate(dto.endDate) ||
      dto.startDate > dto.endDate
    )
      throw new BadRequestException('Periodo invalido.');
    const description =
      dto.description?.trim() ||
      [dto.amount, dto.type, dto.weekLabel].filter(Boolean).join(' ');
    if (!description || description.length > 200)
      throw new BadRequestException('Descricao invalida.');
    return this.clubs.manager.transaction(async (manager) => {
      await this.lockedLeader(manager, clubId, userId);
      const book = await manager
        .getRepository(ClubBook)
        .findOne({ where: { clubId, status: ClubBookStatus.CURRENT } });
      const repo = manager.getRepository(ClubGoal),
        goal = await repo.save(
          repo.create({
            clubId,
            clubBookId: book?.id,
            description,
            deadline: dto.endDate,
            goalType: dto.type,
            amount: dto.amount,
            startDate: dto.startDate,
            completedUserIds: [],
          }),
        );
      return goalView(
        goal,
        await manager.getRepository(ClubMember).find({ where: { clubId } }),
      );
    });
  }

  async getCompletedGoalUsers(clubId: string, goalId: string, userId: number) {
    await this.assertMember(clubId, userId);
    const goal = await this.goals.findOne({ where: { id: goalId, clubId } });
    if (!goal) throw new NotFoundException('Meta de leitura não encontrada.');
    return {
      goalId: goal.id,
      completedUserIds: completedMemberIds(
        goal,
        await this.members.find({ where: { clubId } }),
      ),
    };
  }
}
