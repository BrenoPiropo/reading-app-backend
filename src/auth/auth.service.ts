import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../users/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

export interface AuthResponse {
  user: {
    id: number;
    name: string;
    email: string;
  };
  access_token: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto): Promise<AuthResponse> {
    const existing = await this.userRepository.findOne({
      where: { email: registerDto.email },
    });

    if (existing) {
      throw new ConflictException('Este e-mail já está em uso por outra conta.');
    }

    if (Buffer.byteLength(registerDto.password, 'utf8') > 72) throw new BadRequestException('Senha excede 72 bytes.');
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(registerDto.password, saltRounds);

    const newUser = this.userRepository.create({
      name: registerDto.name,
      email: registerDto.email,
      password: hashedPassword,
    });

    let savedUser: User;
    try { savedUser = await this.userRepository.save(newUser); } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY' || error?.driverError?.code === 'ER_DUP_ENTRY') throw new ConflictException('E-mail ja cadastrado.');
      throw new InternalServerErrorException('Nao foi possivel cadastrar a conta.');
    }

    const token = this.generateToken(savedUser);

    return {
      user: {
        id: savedUser.id,
        name: savedUser.name,
        email: savedUser.email,
      },
      access_token: token,
    };
  }

  async login(loginDto: LoginDto): Promise<AuthResponse> {
    if (Buffer.byteLength(loginDto.password, 'utf8') > 72) throw new UnauthorizedException();
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: loginDto.email })
      .getOne();

    if (!user) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    const token = this.generateToken(user);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      access_token: token,
    };
  }

  async logout(user: User): Promise<void> {
    await this.userRepository.increment({ id: user.id, authVersion: user.authVersion ?? 0 }, 'authVersion', 1);
  }

  private generateToken(user: User): string {
    const payload = { sub: user.id, email: user.email, version: user.authVersion ?? 0 };
    return this.jwtService.sign(payload);
  }
}
