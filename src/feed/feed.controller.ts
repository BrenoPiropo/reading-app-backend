import { Controller, Get, Header } from '@nestjs/common';
import { FeedService } from './feed.service';

@Controller('feed')
export class FeedController {
  constructor(private readonly feedService: FeedService) {}

  @Header('Cache-Control', 'no-store')
  @Get()
  findAll() {
    return this.feedService.findAll();
  }
}
