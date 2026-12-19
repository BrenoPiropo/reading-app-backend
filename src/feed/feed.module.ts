import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Review } from '../reviews/entities/review.entity';
import { Insight } from '../insights/entities/insight.entity';
import { FeedController } from './feed.controller';
import { FeedService } from './feed.service';

@Module({
  imports: [TypeOrmModule.forFeature([Review, Insight])],
  controllers: [FeedController],
  providers: [FeedService],
})
export class FeedModule {}
