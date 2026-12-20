import { IsOptional, IsString, IsUrl, Matches, MinLength, MaxLength, IsTimeZone } from 'class-validator';
export class CreateMeetingDto {
  @IsString() @MinLength(3) @MaxLength(150) title: string;
  @IsUrl() @MaxLength(255) meetingUrl: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
  @IsString() @Matches(/^\d{2}:\d{2}$/) time: string;
  @IsOptional() @IsString() platform?: string;
  @IsOptional() @IsString() @MaxLength(64) @IsTimeZone() timeZone?: string;
}
