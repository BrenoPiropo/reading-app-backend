import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Max, Min, MinLength, Matches } from 'class-validator';

export class UpdateUserDto {
  @IsOptional() @IsEnum(['light','dark']) theme?:'light'|'dark';
  @IsOptional() @IsInt() @Min(1) @Max(500) dailyGoalPages?:number;
  @IsOptional() @IsBoolean() clubNotificationsEnabled?:boolean;
  @IsOptional() @IsBoolean() readingRemindersEnabled?:boolean;
  @IsOptional()
  @IsString()
  @MinLength(3)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @Matches(/((?=.*\d)|(?=.*\W+))(?![.\n])(?=.*[A-Z])(?=.*[a-z]).*$/)
  password?: string;
}
