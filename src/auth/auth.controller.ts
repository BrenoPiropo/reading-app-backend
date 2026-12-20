import { AccountSessions } from './account-sessions';
import { EmailRequestDto, CredentialDto, ResetPasswordDto } from './dto/account.dto';
import { BadRequestException } from '@nestjs/common';
import { AuthenticatedRequest } from '../common/authenticated-request';
import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService, AuthResponse } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { Throttle } from '@nestjs/throttler';
import { Public } from './decorators/public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly sessions:AccountSessions) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() registerDto: RegisterDto): Promise<AuthResponse> {
    return this.authService.register(registerDto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto): Promise<AuthResponse> {
    return this.authService.login(loginDto);
  }

  @Public() @Throttle({default:{limit:5,ttl:60000}}) @Post('refresh') @HttpCode(200)
  refresh(@Body() dto:CredentialDto){return this.sessions.rotate(dto.token);}
  @Public() @Post('revoke') @HttpCode(204)
  revoke(@Body() dto:CredentialDto){return this.sessions.revokeCredential(dto.token);}
  @Public() @Throttle({default:{limit:3,ttl:60000}}) @Post('forgot-password') @HttpCode(202)
  async forgot(@Body() dto:EmailRequestDto){await this.sessions.request(dto.email,'reset');return {accepted:true};}
  @Public() @Throttle({default:{limit:3,ttl:60000}}) @Post('request-verification') @HttpCode(202)
  async requestVerification(@Body() dto:EmailRequestDto){await this.sessions.request(dto.email,'verify');return {accepted:true};}
  @Public() @Throttle({default:{limit:5,ttl:60000}}) @Post('reset-password') @HttpCode(204)
  reset(@Body() dto:ResetPasswordDto){if(Buffer.byteLength(dto.password,'utf8')>72)throw new BadRequestException();return this.sessions.consume(dto.token,'reset',dto.password);}
  @Public() @Throttle({default:{limit:5,ttl:60000}}) @Post('verify-email') @HttpCode(204)
  verify(@Body() dto:CredentialDto){return this.sessions.consume(dto.token,'verify');}
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Request() req:AuthenticatedRequest) { await this.authService.logout(req.user); }

  /**
   * Exemplo de Rota Protegida com JwtAuthGuard
   */
  @Get('profile')
  @UseGuards(JwtAuthGuard)
  getProfile(@Request() req:AuthenticatedRequest) {
    return {
      message: 'Acesso autorizado à rota protegida!',
      user: { id: req.user.id, name: req.user.name, email: req.user.email, emailVerified:!!req.user.emailVerifiedAt },
    };
  }
}
