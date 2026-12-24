import { AuthenticatedRequest } from '../common/authenticated-request';
import { UnauthorizedException } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { Throttle } from '@nestjs/throttler';
import { Body,Controller,Delete,Post,Request } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { RegisterPushTokenDto,RemovePushTokenDto } from './dto/register-push-token.dto';
@Controller('notifications')
export class NotificationsController {
 constructor(private readonly service:NotificationsService){}
 @Post('tokens') register(@Request()req:AuthenticatedRequest,@Body()dto:RegisterPushTokenDto){const expires=req.user.sessionExpiry;if(expires===undefined)throw new UnauthorizedException();return this.service.registerToken(req.user.id,dto.token,dto.platform,dto.installationKey,req.user.authVersion??0,expires,dto.timeZone,req.user.sessionId);}
 @Public() @Throttle({default:{limit:10,ttl:60000}}) @Delete('installation') revoke(@Body()dto:RemovePushTokenDto){return this.service.revokeInstallation(dto.installationKey);}
 @Delete('tokens') remove(@Request()req:AuthenticatedRequest,@Body()dto:RemovePushTokenDto){return this.service.removeToken(req.user.id,dto.installationKey);}
}
