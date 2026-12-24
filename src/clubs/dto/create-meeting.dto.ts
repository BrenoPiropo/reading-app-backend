import { IsOptional, IsString, MaxLength, IsTimeZone } from 'class-validator';
export class CreateMeetingDto {
  @IsOptional() @IsString() @MaxLength(150) title?: string;
  @IsOptional() @IsString() @MaxLength(255) meetingUrl?: string;
  @IsOptional() @IsString() @MaxLength(255) date?: string;
  @IsOptional() @IsString() @MaxLength(255) time?: string;
  @IsOptional() @IsString() @MaxLength(80) platform?: string;
  @IsOptional() @IsString() @MaxLength(64) @IsTimeZone() timeZone?: string;
}
