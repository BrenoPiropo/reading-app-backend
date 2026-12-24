import { AccountSessions } from './account-sessions';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';

export interface JwtPayload {
  sid?: string;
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
    private readonly sessions: AccountSessions,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<User> {
    if (!Number.isSafeInteger(payload.sub) || payload.sub<1 || !Number.isSafeInteger(payload.version) || payload.version<0 || !Number.isSafeInteger(payload.exp) || !Number.isSafeInteger(payload.iat) || payload.exp<=payload.iat || payload.exp-payload.iat>3600) throw new UnauthorizedException();
    if(['staging','production'].includes(process.env.APP_ENV??'')&&!payload.sid)throw new UnauthorizedException();
    if(payload.sid!==undefined&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sid))throw new UnauthorizedException();
    const user = await this.userRepository.findOne({ where: { id: payload.sub } });
    if (!user || (user.authVersion ?? 0) !== payload.version) throw new UnauthorizedException('Token inválido ou usuário não encontrado.');
    if(payload.sid && !await this.sessions.active(user,payload.sid))throw new UnauthorizedException();
    return Object.assign(user, { sessionExpiry: payload.exp,sessionId:payload.sid });
  }
}
