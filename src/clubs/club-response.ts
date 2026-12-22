import { NotFoundException } from '@nestjs/common';
import { Club, ClubVisibility } from './entities/club.entity';
import { ClubMember, ClubRole } from './entities/club-member.entity';
import { ClubMeeting } from './entities/club-meeting.entity';
import { ClubGoal } from './entities/club-goal.entity';
import { ClubMessage } from './entities/club-message.entity';
import { ClubBook } from './entities/club-book.entity';
import { ClubReadingProgress } from './entities/club-reading-progress.entity';
import { User } from '../users/entities/user.entity';

// Do not serialize TypeORM entities with user relations directly.
export const memberIdentity = (user?: User) => user ? { id: user.id, name: user.name, ...(user.avatarUrl?{avatarUrl:user.avatarUrl}:{}) } : undefined;
export const memberView = (row: ClubMember) => ({
  id: row.id, clubId: row.clubId, userId: row.userId, role: row.role,
  joinedAt: row.joinedAt, user: memberIdentity(row.user),
});
export const messageView = (row: ClubMessage) => ({
  id: row.id, clubId: row.clubId, userId: row.userId, content: row.content,
  createdAt: row.createdAt, user: memberIdentity(row.user),
});
export const progressView = (row: ClubReadingProgress) => ({
  id: row.id, clubId: row.clubId, clubBookId: row.clubBookId, userId: row.userId,
  currentPage: row.currentPage, percentage: Number(row.percentage),
  createdAt: row.createdAt, updatedAt: row.updatedAt, user: memberIdentity(row.user),
});
export const bookView = (row: ClubBook) => ({
  id: row.id, clubId: row.clubId, title: row.title, author: row.author, coverUrl: row.coverUrl,
  totalPages: row.totalPages, status: row.status, startedAt: row.startedAt, completedAt: row.completedAt,
  createdAt: row.createdAt, updatedAt: row.updatedAt,
});
export const meetingView = (row: ClubMeeting) => ({
  id: row.id, clubId: row.clubId, clubBookId: row.clubBookId, title: row.title,
  meetingUrl: row.meetingUrl, scheduledDate: row.scheduledDate, scheduledTime: row.scheduledTime, timeZone: row.timeZone,
  createdAt: row.createdAt,
});
export function completedMemberIds(goal: ClubGoal, members: ClubMember[]): number[] {
  const allowed = new Set(members.map(member => Number(member.userId)));
  return [...new Set((goal.completedUserIds || []).map(Number).filter(id => allowed.has(id)))];
}
export const goalView = (row: ClubGoal, members: ClubMember[]) => ({
  id: row.id, clubId: row.clubId, clubBookId: row.clubBookId, description: row.description,
  deadline: row.deadline, goalType: row.goalType, amount: row.amount, startDate: row.startDate, completedUserIds: completedMemberIds(row, members), createdAt: row.createdAt,
});

export const publicClubView = (club: Club,viewerId?:number) => ({
  id: club.id, name: club.name, genre: club.genre, description: club.description,
  avatarUrl: club.avatarUrl, coverUrl: club.coverUrl, visibility: club.visibility,
  readingPeriod: club.readingPeriod, memberCount: club.members?.length || 0,
  isMember: viewerId!==undefined && !!club.members?.some(m=>Number(m.userId)===viewerId),
});

export function privateClubView(club: Club, userId: number) {
  const members = club.members || [];
  const role = members.find(member => Number(member.userId) === userId)?.role;
  if (!role) throw new NotFoundException('Clube não encontrado.');
  return {
    ...publicClubView(club,userId),
    currentBook: club.currentBook, readingAuthorized: club.readingAuthorized,
    createdAt: club.createdAt, updatedAt: club.updatedAt,
    ...(role === ClubRole.LEADER ? { inviteCode: club.inviteExpiresAt && club.inviteExpiresAt.getTime() > Date.now() ? club.inviteCode : null, inviteExpiresAt: club.inviteExpiresAt } : {}),
    members: members.map(memberView), meetings: (club.meetings || []).map(meetingView),
    goals: (club.goals || []).map(goal => goalView(goal, members)),
  };
}
