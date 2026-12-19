import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InsightsService } from './insights.service';
import { InsightsController } from './insights.controller';
import { Insight } from './entities/insight.entity';
import { Session } from '../sessions/entities/session.entity';
import { BooksModule } from '../books/books.module';

@Module({
  imports: [TypeOrmModule.forFeature([Insight, Session]), BooksModule],
  controllers: [InsightsController],
  providers: [InsightsService],
})
export class InsightsModule {}
