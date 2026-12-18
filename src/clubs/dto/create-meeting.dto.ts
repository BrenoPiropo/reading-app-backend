import { IsOptional, IsString, IsUrl, Matches, MinLength } from 'class-validator';
export class CreateMeetingDto {
  @IsString() @MinLength(3) title: string;
  @IsUrl() meetingUrl: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
  @IsString() @Matches(/^\d{2}:\d{2}$/) time: string;
  @IsOptional() @IsString() platform?: string;
}
