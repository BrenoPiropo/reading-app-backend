import { IsIn, IsString, Matches, MaxLength, IsOptional, IsTimeZone } from 'class-validator';
export class RemovePushTokenDto { @IsString() @Matches(/^[A-Fa-f0-9]{64}$/) installationKey:string }
export class RegisterPushTokenDto extends RemovePushTokenDto {
  @IsString() @MaxLength(255) @Matches(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/) token:string;
  @IsOptional() @IsTimeZone() @MaxLength(64) timeZone?:string;
  @IsIn(['android','ios']) platform:'android'|'ios';
}
