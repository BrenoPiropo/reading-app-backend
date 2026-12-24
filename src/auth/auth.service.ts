import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountSessions } from './account-sessions';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../users/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
// Cost 12 dummy hash: unknown accounts incur the same password-check cost.
const dummyHash='$2b$12$C6UzMDM.H6dfI/f/IKcEe.6s68eRnnQf.3ZhzMPdL6vErJt9C6UYS';

export interface AuthResponse {
  user: {
    id: number;
    name: string;
    email: string;
  };
  access_token: string;
  refresh_token: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly sessions: AccountSessions,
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

    return this.sessions.issue(savedUser);
  }

  async login(loginDto: LoginDto): Promise<AuthResponse> {
    if (Buffer.byteLength(loginDto.password, 'utf8') > 72) throw new UnauthorizedException();
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: loginDto.email })
      .getOne();

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user?.password??dummyHash,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    }

    return this.sessions.issue(user);
  }

  async logout(user: User & {sessionId?:string}): Promise<void> {
    if(user.sessionId) await this.sessions.revoke(user,user.sessionId);
    else await this.userRepository.increment({id:user.id,authVersion:user.authVersion??0}, "authVersion",1);
  }
}
