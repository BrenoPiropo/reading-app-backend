import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm'; // Importação necessária
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { User } from './entities/user.entity'; // Importe a entidade User

@Module({
  imports: [
    // Registra a entidade User para disponibilizar o UserRepository
    TypeOrmModule.forFeature([User]),
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService], // Útil caso outros módulos precisem validar o usuário
})
export class UsersModule {}
