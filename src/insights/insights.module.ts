import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InsightsService } from './insights.service';
import { InsightsController } from './insights.controller';
import { Insight } from './entities/insight.entity';
import { BooksModule } from '../books/books.module';

@Module({
  imports: [TypeOrmModule.forFeature([Insight]), BooksModule],
  controllers: [InsightsController],
  providers: [InsightsService],
})
export class InsightsModule {}
