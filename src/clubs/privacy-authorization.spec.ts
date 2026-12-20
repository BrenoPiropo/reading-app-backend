import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ContentVisibilityDto, ProfileVisibilityDto } from '../common/dto/visibility.dto';
import { FeedService } from '../feed/feed.service';
import { GamificationService } from '../gamification/gamification.service';
import { Club, ClubVisibility } from '../clubs/entities/club.entity';
import { ClubMember, ClubRole } from '../clubs/entities/club-member.entity';
import { ClubGoal } from '../clubs/entities/club-goal.entity';
import { completedMemberIds, memberView, privateClubView, publicClubView } from '../clubs/club-response';
import { ClubsService } from '../clubs/clubs.service';

describe('FS-04 privacy and FS-05 club authorization', () => {
  const user = { id: 1, name: 'Test reader', email: 'private@example.test', password: 'not-public' };
  const member = { id: 'm1', clubId: 'c1', role: ClubRole.LEADER, userId: 1, user } as ClubMember;
  const ordinary = { id: 'm2', clubId: 'c1', role: ClubRole.MEMBER, userId: 2, user: { ...user, id: 2 } } as ClubMember;
  const club = Object.assign(new Club(), { id: 'c1', name: 'Club', visibility: ClubVisibility.PRIVATE, inviteCode: 'TESTCODE', inviteExpiresAt: new Date(Date.now() + 60000), members: [member, ordinary], meetings: [], goals: [] });

  it.each([undefined, null, 'true', 1])('requires explicit boolean publication (%s)', value => {
    expect(validateSync(plainToInstance(ContentVisibilityDto, { isPublic: value })).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(ProfileVisibilityDto, { publicProfile: value })).length).toBeGreaterThan(0);
  });
  it.each([true, false])('accepts both explicit consent and revocation (%s)', value => {
    expect(validateSync(plainToInstance(ContentVisibilityDto, { isPublic: value }))).toEqual([]);
    expect(validateSync(plainToInstance(ProfileVisibilityDto, { publicProfile: value }))).toEqual([]);
  });
  it('filters published content and constructs highlights without private session metrics', async () => {
    const review = { id: 2, content: 'Public', rating: 5, createdAt: new Date(), book: { id: 10, title: 'Book', author: 'Author', coverUrl: null as string|null, user } };
    const reviews = { find: jest.fn().mockResolvedValue([review]) };
    const insights = { find: jest.fn().mockResolvedValue([]) };
    const result = await new FeedService(reviews as never, insights as never).findAll();
    expect(reviews.find).toHaveBeenCalledWith(expect.objectContaining({ where: { isPublic: true } }));
    expect(insights.find).toHaveBeenCalledWith(expect.objectContaining({ where: { isPublic: true } }));
    expect(result.posts[0].user).toEqual({ id: user.id, name: user.name });
    expect(result.topBooks[0]).toMatchObject({ id: 10, publicPostsCount: 1 });
    expect(result.topBooks[0]).not.toHaveProperty('readsCount');
  });
  it('public gamification queries opt-in and returns no private shelf', async () => {
    const query = jest.fn().mockResolvedValueOnce([{ ...user, totalXp: 500 }]).mockResolvedValueOnce([]);
    const service = new GamificationService({ query } as never);
    expect(await service.publicProfile(1)).toEqual({ user: { id: 1, name: user.name }, gamification: { totalXp: 500, rank: expect.objectContaining({ tier: 'prata' }) } });
    expect(query.mock.calls[0][0]).toContain('public_profile=1');
    await expect(service.publicProfile(2)).rejects.toMatchObject({ status: 404 });
  });
  it('directory and member views never serialize email, passwords or invitation to regular members', () => {
    expect(memberView(member).user).toEqual({ id: user.id, name: user.name });
    expect(publicClubView(club)).not.toHaveProperty('inviteCode');
    expect(publicClubView(club)).not.toHaveProperty('members');
    expect(privateClubView(club, 1).inviteCode).toBe('TESTCODE');
    expect(privateClubView(club, 2)).not.toHaveProperty('inviteCode');
    expect(() => privateClubView(club, 3)).toThrow();
  });
  it('filters completion identifiers to current members', () => {
    const goal = { completedUserIds: ['1', '2', '2', '99'] } as unknown as ClubGoal;
    expect(completedMemberIds(goal, [member, ordinary])).toEqual([1, 2]);
    expect(completedMemberIds(goal, [member])).toEqual([1]);
  });
  it('denies direct non-member goal reads and writes before querying goals', async () => {
    const members = { findOne: jest.fn().mockResolvedValue(null) };
    const goals = { findOne: jest.fn(), save: jest.fn() };
    const service = new ClubsService({} as never, members as never, {} as never, goals as never, {} as never, {} as never, {} as never, {} as never);
    await expect(service.completeGoal('c1', 'g1', 3)).rejects.toMatchObject({ status: 404 });
    await expect(service.getCompletedGoalUsers('c1', 'g1', 3)).rejects.toMatchObject({ status: 404 });
    expect(goals.findOne).not.toHaveBeenCalled();
    expect(goals.save).not.toHaveBeenCalled();
  });
  it('rejects missing direct-service identity before any membership lookup', async () => {
    const members = { findOne: jest.fn() };
    const service = new ClubsService({} as never, members as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    await expect(service.assertMember('c1', undefined as never)).rejects.toMatchObject({ status: 403 });
    await expect(service.assertMember(undefined as never, 1)).rejects.toMatchObject({ status: 403 });
    expect(members.findOne).not.toHaveBeenCalled();
  });
  it('denies direct non-leader privileged operations before querying clubs', async () => {
    const members = { findOne: jest.fn().mockResolvedValue(ordinary) };
    const clubs = { findOne: jest.fn(), save: jest.fn() };
    const service = new ClubsService(clubs as never, members as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    await expect(service.authorizeReading('c1', 2)).rejects.toMatchObject({ status: 403 });
    expect(clubs.findOne).not.toHaveBeenCalled();
    expect(clubs.save).not.toHaveBeenCalled();
  });
});
