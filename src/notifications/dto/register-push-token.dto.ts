import { IsIn, IsString, Matches } from 'class-validator';
export class RegisterPushTokenDto{@IsString() @Matches(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/) token:string;@IsIn(['android','ios']) platform:'android'|'ios'}
