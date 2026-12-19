import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Club } from './entities/club.entity';
import { ClubMember } from './entities/club-member.entity';
import { ClubMeeting } from './entities/club-meeting.entity';
import { ClubGoal } from './entities/club-goal.entity';
import { ClubsService } from './clubs.service';
import { ClubsController } from './clubs.controller';
import { ClubBook } from './entities/club-book.entity';
import { ClubReadingProgress } from './entities/club-reading-progress.entity';
import { ClubMessage } from './entities/club-message.entity';
import { ClubLeaderGuard } from './guards/club-leader.guard';
import { ClubMemberGuard } from './guards/club-member.guard';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
        imports: [
            TypeOrmModule.forFeature([Club, ClubMember, ClubMeeting, ClubGoal, ClubMessage, ClubBook, ClubReadingProgress]), NotificationsModule,
        ],
        controllers: [ClubsController],
        providers: [ClubsService, ClubLeaderGuard, ClubMemberGuard],
        exports: [ClubsService],
    })
export class ClubsModule {
}
