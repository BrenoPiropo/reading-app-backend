import { IsString, MinLength } from 'class-validator';
export class JoinPrivateClubDto { @IsString() @MinLength(6) inviteCode: string; }
