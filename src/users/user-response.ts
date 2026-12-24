import { User } from './entities/user.entity';
import { publicBook } from '../books/book-response';
export function privateUserView(user: User) {
  return { id: user.id, name: user.name, email: user.email, bio:user.bio??null, avatarUrl:user.avatarUrl??null, readingProfilePublic:!!user.readingProfilePublic, emailVerified:!!user.emailVerifiedAt, publicProfile: user.publicProfile, readingRankingEnabled:!!user.readingRankingEnabled,
    theme: user.theme, dailyGoalPages: user.dailyGoalPages, weeklyGoalPages:user.weeklyGoalPages??null, monthlyGoalPages:user.monthlyGoalPages??null, clubNotificationsEnabled: user.clubNotificationsEnabled,
    readingRemindersEnabled: user.readingRemindersEnabled, timeZone: user.timeZone, createdAt: user.createdAt,
    books: user.books?.map(publicBook) };
}
