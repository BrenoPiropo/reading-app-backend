import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';

export interface JwtPayload {
  sub: number;
  email: string;
  version: number;
  exp: number;
  iat: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    config: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<User> {
    if (!Number.isSafeInteger(payload.sub) || !Number.isSafeInteger(payload.version) || !Number.isSafeInteger(payload.exp) || !Number.isSafeInteger(payload.iat)) throw new UnauthorizedException();
    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user || (user.authVersion ?? 0) !== payload.version) throw new UnauthorizedException('Token inválido ou usuário não encontrado.');
    return Object.assign(user, { sessionExpiry: payload.exp });
  }
}
