import { NotFoundException, BadRequestException, ConflictException, Injectable, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { ClubVisibility, Club } from './entities/club.entity';
import { ClubRole, ClubMember } from './entities/club-member.entity';
import { ClubMeeting } from './entities/club-meeting.entity';
import { ClubGoal } from './entities/club-goal.entity';
import { ClubMessage } from './entities/club-message.entity';
import { ClubBookStatus, ClubBook } from './entities/club-book.entity';
import { ClubReadingProgress } from './entities/club-reading-progress.entity';
import { DEFAULT_ZONE, meetingInstant } from '../notifications/time-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateClubBookDto } from './dto/create-club-book.dto';
import { UpdateClubDto } from './dto/update-club.dto';
import { CreateClubDto } from './dto/create-club.dto';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { CreateGoalDto } from './dto/create-goal.dto';
import { bookView, completedMemberIds, goalView, meetingView, memberView, messageView, privateClubView, progressView, publicClubView } from './club-response';

@Injectable()
export class ClubsService {
  constructor(
    @InjectRepository(Club) private readonly clubs: Repository<Club>,
    @InjectRepository(ClubMember) private readonly members: Repository<ClubMember>,
    @InjectRepository(ClubMeeting) private readonly meetings: Repository<ClubMeeting>,
    @InjectRepository(ClubGoal) private readonly goals: Repository<ClubGoal>,
    @InjectRepository(ClubMessage) private readonly messages: Repository<ClubMessage>,
    @InjectRepository(ClubBook) private readonly clubBooks: Repository<ClubBook>,
    @InjectRepository(ClubReadingProgress) private readonly progress: Repository<ClubReadingProgress>,
    private readonly notifications: NotificationsService
  ) {}

  private code() { return randomBytes(6).toString('hex').toUpperCase(); }
  private issueInvite(club: Club) {
    club.inviteCode = this.code();
    club.inviteExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
  private async lockClub(manager: EntityManager, id: string) {
    const club = await manager.getRepository(Club).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!club) throw new NotFoundException('Clube nao encontrado.');
    return club;
  }
  private async lockedLeader(manager: EntityManager, clubId: string, userId: number) {
    const club = await this.lockClub(manager, clubId);
    const member = await manager.getRepository(ClubMember).findOne({ where: { clubId, userId } });
    if (!member || member.role !== ClubRole.LEADER) throw new ForbiddenException('Apenas o lider pode realizar esta acao.');
    return club;
  }
  private async addMember(manager: EntityManager, clubId: string, userId: number) {
    const members = manager.getRepository(ClubMember);
    if (await members.findOne({ where: { clubId, userId } })) throw new ConflictException('Voce ja participa deste clube.');
    return members.save(members.create({ clubId, userId, role: ClubRole.MEMBER }));
  }

  async findPublic() {
        const clubs = await this.clubs.find({ where: { visibility: ClubVisibility.PUBLIC }, relations: ['members'], order: { createdAt: 'DESC' } });
        return clubs.map(publicClubView);
    }

  async findForUser(userId: number) {
        const clubs = await this.clubs.createQueryBuilder('club')
            .innerJoin('club.members', 'membership', 'membership.userId = :userId', { userId })
            .leftJoinAndSelect('club.members', 'members')
            .leftJoinAndSelect('members.user', 'memberUser')
            .leftJoinAndSelect('club.meetings', 'meetings')
            .leftJoinAndSelect('club.goals', 'goals')
            .orderBy('club.updatedAt', 'DESC').getMany();
        return clubs.map(club => privateClubView(club, userId));
    }

  async create(dto: CreateClubDto, userId: number) {
    const id = await this.clubs.manager.transaction(async manager => {
      const clubs = manager.getRepository(Club);
      const members = manager.getRepository(ClubMember);
      const club = clubs.create({
        name: dto.name, genre: dto.genre, description: dto.description,
        readingPeriod: dto.readingPeriod.toUpperCase() as Club['readingPeriod'],
        currentBook: dto.currentBook, avatarUrl: dto.avatarUrl,
        coverUrl: dto.coverImage || 'https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=900',
        visibility: dto.visibility, inviteCode: null, inviteExpiresAt: null,
      });
      if (club.visibility === ClubVisibility.PRIVATE) this.issueInvite(club);
      const saved = await clubs.save(club);
      await members.save(members.create({ clubId: saved.id, userId, role: ClubRole.LEADER }));
      return saved.id;
    });
    return this.findOneForMember(id, userId);
  }

  async update(clubId: string, dto: UpdateClubDto, userId: number) {
    await this.clubs.manager.transaction(async manager => {
      const club = await this.lockedLeader(manager, clubId, userId);
      const next = dto.visibility?.toUpperCase() as ClubVisibility | undefined;
      if (next && next !== club.visibility) {
        club.visibility = next;
        club.inviteCode = null;
        club.inviteExpiresAt = null;
        if (next === ClubVisibility.PRIVATE) this.issueInvite(club);
      }
      for (const key of ['name', 'genre', 'description', 'currentBook'] as const) {
        if (dto[key] !== undefined) club[key] = dto[key];
      }
      if (dto.coverImage !== undefined) club.coverUrl = dto.coverImage;
      if (dto.readingPeriod !== undefined) club.readingPeriod = dto.readingPeriod.toUpperCase() as Club['readingPeriod'];
      await manager.getRepository(Club).save(club);
    });
    return this.findOneForMember(clubId, userId);
  }

  async manageInvite(clubId: string, userId: number, rotate: boolean) {
    await this.clubs.manager.transaction(async manager => {
      const club = await this.lockedLeader(manager, clubId, userId);
      if (club.visibility !== ClubVisibility.PRIVATE) throw new BadRequestException('Apenas clubes privados possuem convites.');
      club.inviteCode = null;
      club.inviteExpiresAt = null;
      if (rotate) this.issueInvite(club);
      await manager.getRepository(Club).save(club);
    });
    return this.findOneForMember(clubId, userId);
  }

  async authorizeReading(clubId: string, userId: number) {
    await this.assertLeader(clubId, userId);
    await this.loadClub(clubId);
    await this.clubs.update({ id: clubId }, { readingAuthorized: true });
    return this.findOneForMember(clubId, userId);
  }

  async completeGoal(clubId: string, goalId: string, userId: number) {
    await this.assertMember(clubId, userId);
    const goal = await this.goals.findOne({ where: { id: goalId, clubId } });
    if (!goal) throw new NotFoundException('Meta não encontrada.');
    // Preserve the existing toggle contract; idempotency/concurrency are FS-25.
    const ids = (goal.completedUserIds || []).map(Number);
    goal.completedUserIds = ids.includes(userId) ? ids.filter(id => id !== userId) : [...ids, userId];
    const saved = await this.goals.save(goal);
    return goalView(saved, await this.members.find({ where: { clubId } }));
  }

  async getMessages(clubId: string, userId: number) {
    await this.assertMember(clubId, userId);
    return (await this.messages.find({ where: { clubId }, relations: ['user'], order: { createdAt: 'ASC' }, take: 200 })).map(messageView);
  }

  async createMessage(clubId: string, userId: number, content: string) {
    await this.assertMember(clubId, userId);
    const message = await this.messages.save(this.messages.create({ clubId, userId, content }));
    const saved = await this.messages.findOne({ where: { id: message.id, clubId }, relations: ['user'] });
    return messageView(saved);
  }

  async assertMember(clubId: string, userId: number): Promise<ClubMember> {
    if (typeof clubId !== 'string' || !clubId.trim() || !Number.isSafeInteger(userId) || userId <= 0) {
      throw new ForbiddenException('Identificação autenticada ausente.');
    }
    const membership = await this.members.findOne({ where: { clubId, userId } });
    if (!membership) throw new NotFoundException('Clube não encontrado.');
    return membership;
  }

  private async assertLeader(clubId: string, userId: number) {
    const membership = await this.assertMember(clubId, userId);
    if (membership.role !== ClubRole.LEADER) throw new ForbiddenException('Apenas líderes podem realizar esta ação.');
  }

  async findOneForMember(id: string, userId: number) {
    await this.assertMember(id, userId);
    const club = await this.clubs.findOne({ where: { id }, relations: ['members', 'members.user', 'meetings', 'goals'] });
    if (!club) throw new NotFoundException('Clube não encontrado.');
    const [books, readingProgress] = await Promise.all([
      this.clubBooks.find({ where: { clubId: id }, order: { createdAt: 'DESC' } }),
      this.progress.find({ where: { clubId: id }, relations: ['user'], order: { percentage: 'DESC' } }),
    ]);
    const active = new Set(club.members.map(member => Number(member.userId)));
    const current = books.find(book => book.status === ClubBookStatus.CURRENT);
    return {
      ...privateClubView(club, userId),
      currentReading: current ? bookView(current) : null,
      history: books.filter(book => book.status === ClubBookStatus.COMPLETED).map(bookView),
      readingProgress: readingProgress.filter(item => active.has(Number(item.userId))).map(progressView),
    };
  }

  async joinPublic(clubId: string, userId: number) {
    await this.clubs.manager.transaction(async manager => {
      const club = await this.lockClub(manager, clubId);
      if (club.visibility !== ClubVisibility.PUBLIC) throw new NotFoundException('Clube publico nao encontrado.');
      await this.addMember(manager, clubId, userId);
    });
    return this.findOneForMember(clubId, userId);
  }

  async joinPrivateClub(inviteCode: string, userId: number) {
    return this.clubs.manager.transaction(async manager => {
      const code = inviteCode.toUpperCase();
      const club = await manager.getRepository(Club).findOne({ where: { inviteCode: code, visibility: ClubVisibility.PRIVATE }, lock: { mode: 'pessimistic_write' } });
      if (!club || !club.inviteExpiresAt || club.inviteExpiresAt.getTime() <= Date.now()) throw new NotFoundException('Codigo de convite invalido ou expirado.');
      return memberView(await this.addMember(manager, club.id, userId));
    });
  }

  private async loadClub(id: string) {
    const club = await this.clubs.findOne({ where: { id } });
    if (!club) throw new NotFoundException('Clube não encontrado.');
    return club;
  }

  async addBook(clubId: string, dto: CreateClubBookDto, userId: number) {
        await this.assertLeader(clubId, userId);
        await this.loadClub(clubId);
        const result = await this.clubBooks.manager.transaction(async (manager) => {
            const repository = manager.getRepository(ClubBook);
            await manager.getRepository(Club).createQueryBuilder('club').setLock('pessimistic_write').where('club.id=:clubId', { clubId }).getOneOrFail();
            const active = await repository.createQueryBuilder('book').setLock('pessimistic_write').where('book.clubId=:clubId AND book.status=:status', { clubId, status: ClubBookStatus.CURRENT }).getOne();
            if (active) {
                active.status = ClubBookStatus.COMPLETED;
                active.completedAt = new Date().toISOString().slice(0, 10);
                await repository.save(active);
            }
            const book = await repository.save(repository.create({ ...dto, clubId, status: ClubBookStatus.CURRENT, startedAt: new Date().toISOString().slice(0, 10), completedAt: null }));
            return { book, previous: active };
        });
        if (result.previous)
            await this.notifications.notifyClub(clubId, 'CLUB_BOOK_FINISHED', `A leitura de ${result.previous.title} foi concluída no clube. Confira o histórico!`, { clubId, bookId: result.previous.id }, result.previous.id);
        await this.notifications.notifyClub(clubId, 'CLUB_BOOK_NEW', `O administrador adicionou ${result.book.title} ao clube!`, { clubId, bookId: result.book.id }, result.book.id);
        return bookView(result.book);
    }

  async updateProgress(clubId: string, userId: number, currentPage: number) {
        await this.assertMember(clubId, userId);
        const book = await this.clubBooks.findOne({ where: { clubId, status: ClubBookStatus.CURRENT } });
        if (!book)
            throw new NotFoundException('Não há livro em leitura atualmente.');
        if (currentPage > book.totalPages)
            throw new BadRequestException('Este livro tem apenas ' + book.totalPages + ' páginas.');
        const percentage = book.totalPages > 0 ? (currentPage / book.totalPages) * 100 : 0;
        let item = await this.progress.findOne({ where: { clubId, clubBookId: book.id, userId } });
        if (!item)
            item = this.progress.create({ clubId, clubBookId: book.id, userId, currentPage, percentage });
        else {
            item.currentPage = currentPage;
            item.percentage = percentage;
        }
        return progressView(await this.progress.save(item));
    }

  async removeMember(clubId: string, memberId: string, userId: number) { await this.assertLeader(clubId, userId); const member = await this.members.findOne({ where: { id: memberId, clubId } }); if (!member)
        throw new NotFoundException('Membro não encontrado neste clube.'); if (member.role === ClubRole.LEADER)
        throw new BadRequestException('O líder não pode ser removido.'); await this.members.remove(member); }

  async createMeeting(clubId: string, dto: CreateMeetingDto, userId: number) {
        await this.assertLeader(clubId, userId);
        await this.loadClub(clubId);
        const book = await this.clubBooks.findOne({ where: { clubId, status: ClubBookStatus.CURRENT } });
        const zone = dto.timeZone ?? DEFAULT_ZONE;
        meetingInstant(dto.date, dto.time, zone);
        const meeting = await this.meetings.save(this.meetings.create({ clubId, clubBookId: book?.id, title: dto.title, meetingUrl: dto.meetingUrl, scheduledDate: dto.date, scheduledTime: dto.time, timeZone: zone }));
        await this.notifications.notifyClub(clubId, 'CLUB_MEETING_NEW', `Uma nova reunião foi marcada no seu clube para ${dto.date} às ${dto.time}.`, { clubId, meetingId: meeting.id }, meeting.id);
        await this.notifications.scheduleMeetingReminder(clubId, meeting.id, dto.date, dto.time, zone);
        return meetingView(meeting);
    }

  async createGoal(clubId: string, dto: CreateGoalDto, userId: number) {
    await this.assertLeader(clubId, userId);
    await this.loadClub(clubId);
    const book = await this.clubBooks.findOne({ where: { clubId, status: ClubBookStatus.CURRENT } });
    if (!book) throw new BadRequestException('Defina o livro atual antes de criar metas.');
    const description = dto.description?.trim() || [dto.amount, dto.type, dto.weekLabel].filter(Boolean).join(' ');
    const goal = await this.goals.save(this.goals.create({ clubId, clubBookId: book.id, description, deadline: dto.endDate, completedUserIds: [] }));
    return goalView(goal, await this.members.find({ where: { clubId } }));
  }

  async getCompletedGoalUsers(clubId: string, goalId: string, userId: number) {
    await this.assertMember(clubId, userId);
    const goal = await this.goals.findOne({ where: { id: goalId, clubId } });
    if (!goal) throw new NotFoundException('Meta de leitura não encontrada.');
    return { goalId: goal.id, completedUserIds: completedMemberIds(goal, await this.members.find({ where: { clubId } })) };
  }
}
