import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsIn, IsInt, IsString, Max, Min, MaxLength, MinLength, ValidateIf, IsTimeZone, Equals } from 'class-validator';
import { CreateUserDto } from './create-user.dto';
export class UpdateUserDto extends PartialType(CreateUserDto, { skipNullProperties: false }) {
  @ValidateIf((_,v)=>v!==undefined&&v!==null) @IsString() @MaxLength(250) bio?:string|null;
  // Images can only be set via authenticated multipart upload; null removes them.
  @ValidateIf((_,v)=>v!==undefined) @Equals(null) avatarUrl?:null;
  @ValidateIf((_, v) => v !== undefined) @IsIn(['light','dark']) theme?: 'light'|'dark';
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(1) @Max(500) dailyGoalPages?: number;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() clubNotificationsEnabled?: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() readingRemindersEnabled?: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsString() @MaxLength(64) @IsTimeZone() timeZone?: string;
  @ValidateIf((_, v) => v !== undefined) @IsString() @MinLength(1) @MaxLength(72) currentPassword?: string;
}
