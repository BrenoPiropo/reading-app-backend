import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  async create(dto: CreateUserDto): Promise<User> {
    const existing = await this.userRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Este e-mail já está cadastrado.');
    const user = this.userRepository.create({ ...dto, password: await bcrypt.hash(dto.password, 12) });
    return this.userRepository.save(user);
  }

  async findOne(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id }, relations: ['books'] });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    return user;
  }

  async update(id: number, dto: UpdateUserDto): Promise<User> {
    const user = await this.findOne(id);
    if (dto.email && dto.email !== user.email) {
      const existing = await this.userRepository.findOne({ where: { email: dto.email } });
      if (existing) throw new ConflictException('Este e-mail já está cadastrado.');
    }
    const password = dto.password ? await bcrypt.hash(dto.password, 12) : undefined;
    this.userRepository.merge(user, { ...dto, ...(password ? { password } : {}) });
    return this.userRepository.save(user);
  }

  async setPrivacy(id: number, publicProfile: boolean) {
    if (typeof publicProfile !== 'boolean') throw new BadRequestException('Informe a visibilidade explicitamente.');
    const result = await this.userRepository.update({ id }, { publicProfile });
    if (!result.affected) throw new NotFoundException('Usuário não encontrado.');
    return { publicProfile };
  }

  async remove(id: number): Promise<void> {
    await this.userRepository.remove(await this.findOne(id));
  }
}
