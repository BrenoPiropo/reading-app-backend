import { Controller, Get, Header, Query } from '@nestjs/common';
import { FeedService } from './feed.service';

@Controller('feed')
export class FeedController {
  constructor(private readonly feedService: FeedService) {}

  @Header('Cache-Control', 'no-store')
  @Get('page') page(@Query('limit') limit?:string,@Query('cursor') cursor?:string){return this.feedService.page(limit,cursor);}
  @Header('Cache-Control', 'no-store')
  @Get()
  findAll() {
    return this.feedService.findAll();
  }
}
