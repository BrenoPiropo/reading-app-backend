import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { datedPage, pageLimit } from '../common/pagination';
import { Club, ClubVisibility } from './entities/club.entity';
import { ClubMember } from './entities/club-member.entity';
import { ClubBook, ClubBookStatus } from './entities/club-book.entity';
import { ClubReadingProgress } from './entities/club-reading-progress.entity';
import {
  bookView,
  privateClubView,
  progressView,
  publicClubView,
} from './club-response';

/** One grouped member-count query per page, instead of one query per club. */
export async function clubDirectory(
  clubs: Repository<Club>,
  members: Repository<ClubMember>,
  userId: number | null,
  limit?: string,
  cursor?: string,
  viewerId: number | null = userId,
) {
  const q = clubs.createQueryBuilder('c');
  if (userId === null)
    q.where('c.visibility=:visibility', { visibility: ClubVisibility.PUBLIC });
  else
    q.innerJoin('c.members', 'membership', 'membership.userId=:userId', {
      userId,
    });
  const page = await datedPage(
    q,
    'c',
    'createdAt',
    pageLimit(limit),
    cursor,
    true,
  );
  if (!page.items.length) return { ...page, items: [] };
  const rows = await members
    .createQueryBuilder('m')
    .select('m.clubId', 'clubId')
    .addSelect('COUNT(*)', 'total')
    .where('m.clubId IN (:...ids)', { ids: page.items.map((c) => c.id) })
    .groupBy('m.clubId')
    .getRawMany<{ clubId: string; total: string | number }>();
  const counts = new Map(rows.map((row) => [row.clubId, Number(row.total)]));
  const linked = viewerId === null ? [] : await members.createQueryBuilder('m')
    .select('m.clubId','clubId').where('m.userId=:viewerId',{viewerId})
    .andWhere('m.clubId IN (:...ids)',{ids:page.items.map(c=>c.id)})
    .getRawMany<{clubId:string}>();
  const membership = new Set(linked.map(row=>row.clubId));
  return {
    ...page,
    items: page.items.map((c) => ({
      ...publicClubView(c),
      memberCount: counts.get(c.id) ?? 0,
      isMember: membership.has(c.id),
    })),
  };
}
export function currentRanking(
  members: ClubMember[],
  progress: ClubReadingProgress[],
  book: ClubBook | null,
) {
  if (!book) return [];
  const current = new Map(
    progress
      .filter((p) => p.clubBookId === book.id)
      .map((p) => [Number(p.userId), p]),
  );
  return members
    .map((m) => {
      const pages = Math.max(
        0,
        Math.min(
          book.totalPages,
          Number(current.get(Number(m.userId))?.currentPage ?? 0),
        ),
      );
      return {
        userId: Number(m.userId),
        name: m.user?.name ?? 'Leitor',
        ...(m.user?.avatarUrl?{avatarUrl:m.user.avatarUrl}:{}),
        currentPage: pages,
        percentage:
          book.totalPages > 0
            ? Math.round((10000 * pages) / book.totalPages) / 100
            : 0,
      };
    })
    .sort((a, b) => b.currentPage - a.currentPage || a.userId - b.userId);
}
export async function clubDetail(
  clubs: Repository<Club>,
  booksRepo: Repository<ClubBook>,
  progressRepo: Repository<ClubReadingProgress>,
  id: string,
  userId: number,
) {
  // Separate relation queries avoid Cartesian multiplication of members, meetings and goals.
  const club = await clubs.findOne({
    where: { id },
    relations: ['members', 'members.user', 'meetings', 'goals'],
    relationLoadStrategy: 'query',
  });
  if (!club) throw new NotFoundException('Clube nao encontrado.');
  const privateView = privateClubView(club, userId);
  const [books, progress] = await Promise.all([
    booksRepo.find({
      where: { clubId: id },
      order: { createdAt: 'DESC', id: 'DESC' },
    }),
    progressRepo.find({
      where: { clubId: id },
      relations: ['user'],
      order: { percentage: 'DESC', id: 'ASC' },
    }),
  ]);
  const active = new Set(club.members.map((m) => Number(m.userId))),
    current = books.find((b) => b.status === ClubBookStatus.CURRENT) ?? null;
  return {
    ...privateView,
    currentReading: current ? bookView(current) : null,
    history: books
      .filter((b) => b.status === ClubBookStatus.COMPLETED)
      .map(bookView),
    readingProgress: progress
      .filter((p) => active.has(Number(p.userId)))
      .map(progressView),
    ranking: currentRanking(club.members, progress, current),
  };
}
