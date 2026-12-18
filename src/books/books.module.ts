import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm'; // 1. Importe o TypeOrmModule
import { BooksService } from './books.service';
import { BooksController } from './books.controller';
import { Book } from './entities/book.entity'; // 2. Importe a sua Entity

@Module({
  imports: [
    // Isso diz ao Nest: "Neste módulo, eu vou precisar do repositório de Books"
    TypeOrmModule.forFeature([Book]),
  ],
  controllers: [BooksController],
  providers: [BooksService],
  // Se outros módulos (como Sessions) precisarem de Books, você deve exportar o serviço:
  exports: [BooksService],
})
export class BooksModule {}
