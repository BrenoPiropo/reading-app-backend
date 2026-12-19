import { Injectable, ConflictException, NotFoundException, BadRequestException, ForbiddenException, HttpException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { privateUserView } from './user-response';
function conflict(error: any): never {
  if (error?.code === 'ER_DUP_ENTRY' || error?.driverError?.code === 'ER_DUP_ENTRY') throw new ConflictException('E-mail ja cadastrado.');
  if (error instanceof HttpException) throw error;
  // QueryFailedError may include SQL parameters, including a newly generated password hash.
  throw new InternalServerErrorException('Nao foi possivel concluir a operacao de perfil.');
}
@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}
  async create(dto: CreateUserDto) {
    const existing = await this.userRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('E-mail ja cadastrado.');
    if (Buffer.byteLength(dto.password, 'utf8') > 72) throw new BadRequestException('Senha excede 72 bytes.');
    const user = this.userRepository.create({ name: dto.name, email: dto.email, password: await bcrypt.hash(dto.password, 12) });
    try { return privateUserView(await this.userRepository.save(user)); } catch (error) { conflict(error); }
  }
  async findOne(id: number) {
    const user = await this.userRepository.findOne({ where: { id }, relations: ['books'] });
    if (!user) throw new NotFoundException('Usuario nao encontrado.');
    return privateUserView(user);
  }
  async update(id: number, dto: UpdateUserDto) {
    try {
      return await this.userRepository.manager.transaction(async manager => {
        const repo = manager.getRepository(User);
        const user = await repo.createQueryBuilder('user').addSelect('user.password').where('user.id = :id', { id }).setLock('pessimistic_write').getOne();
        if (!user) throw new NotFoundException('Usuario nao encontrado.');
        const sensitive = dto.password !== undefined || (dto.email !== undefined && dto.email !== user.email);
        if (sensitive) {
          if (!dto.currentPassword || Buffer.byteLength(dto.currentPassword, 'utf8') > 72 || !await bcrypt.compare(dto.currentPassword, user.password))
            throw new ForbiddenException('Confirme a senha atual.');
          if (dto.password !== undefined && Buffer.byteLength(dto.password, 'utf8') > 72) throw new BadRequestException('Senha excede 72 bytes.');
          if (dto.email !== undefined && dto.email !== user.email && await repo.findOne({ where: { email: dto.email } })) throw new ConflictException('E-mail ja cadastrado.');
          if (dto.password !== undefined) user.password = await bcrypt.hash(dto.password, 12);
          if (dto.email !== undefined) user.email = dto.email;
          user.authVersion = (user.authVersion ?? 0) + 1;
        }
        for (const key of ['name', 'theme', 'dailyGoalPages', 'clubNotificationsEnabled', 'readingRemindersEnabled', 'timeZone'] as const) {
          if (dto[key] !== undefined) Object.assign(user, { [key]: dto[key] });
        }
        return privateUserView(await repo.save(user));
      });
    } catch (error) { conflict(error); }
  }
  async setPrivacy(id: number, publicProfile: boolean) {
    if (typeof publicProfile !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    const result = await this.userRepository.update({ id }, { publicProfile });
    if (!result.affected) throw new NotFoundException('Usuario nao encontrado.');
    return { publicProfile };
  }
  async remove(id: number): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Usuario nao encontrado.');
    await this.userRepository.remove(user);
  }
}
