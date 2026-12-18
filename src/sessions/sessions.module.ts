import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm'; // 1. Importe o TypeOrmModule
import { SessionsService } from './sessions.service';
import { SessionsController } from './sessions.controller';
import { Session } from './entities/session.entity';
import { BooksModule } from '../books/books.module'; // 2. Importe a entidade Session

@Module({
  imports: [
    // 3. Registre a entidade para que o repositório fique disponível
    TypeOrmModule.forFeature([Session]), BooksModule,
  ],
  controllers: [SessionsController],
  providers: [SessionsService],
})
export class SessionsModule {}
