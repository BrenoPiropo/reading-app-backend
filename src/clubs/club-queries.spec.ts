import { currentRanking } from './club-queries';
import { ClubMember } from './entities/club-member.entity';
import { ClubBook } from './entities/club-book.entity';
import { ClubReadingProgress } from './entities/club-reading-progress.entity';
describe('FS44 ranking', () => {
  it('uses only the current book and active members; zero progress included; no private fields', () => {
    const member = (userId: number) =>
      Object.assign(new ClubMember(), {
        userId,
        user: {
          id: userId,
          name: 'Reader ' + userId,
          email: 'private@example.test',
        },
      });
    const item = (userId: number, clubBookId: string, currentPage: number) =>
      Object.assign(new ClubReadingProgress(), {
        userId,
        clubBookId,
        currentPage,
      });
    const result = currentRanking(
      [member(2), member(1), member(3)],
      [item(1, 'old', 100), item(2, 'current', 50), item(99, 'current', 100)],
      Object.assign(new ClubBook(), { id: 'current', totalPages: 100 }),
    );
    expect(result).toEqual([
      { userId: 2, name: 'Reader 2', currentPage: 50, percentage: 50 },
      { userId: 1, name: 'Reader 1', currentPage: 0, percentage: 0 },
      { userId: 3, name: 'Reader 3', currentPage: 0, percentage: 0 },
    ]);
  });
  it('no ranking without current book', () =>
    expect(currentRanking([], [], null)).toEqual([]));
});
