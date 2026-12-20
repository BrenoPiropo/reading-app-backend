import { User } from './entities/user.entity';
import { publicBook } from '../books/book-response';
export function privateUserView(user: User) {
  return { id: user.id, name: user.name, email: user.email, emailVerified:!!user.emailVerifiedAt, publicProfile: user.publicProfile,
    theme: user.theme, dailyGoalPages: user.dailyGoalPages, clubNotificationsEnabled: user.clubNotificationsEnabled,
    readingRemindersEnabled: user.readingRemindersEnabled, timeZone: user.timeZone, createdAt: user.createdAt,
    books: user.books?.map(publicBook) };
}
