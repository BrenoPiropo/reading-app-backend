import { Transform } from 'class-transformer';
import { IsString, MinLength, IsOptional, IsIn, IsUrl, IsEnum, MaxLength } from 'class-validator';
import { ClubVisibility } from '../entities/club.entity';


export class CreateClubDto {
  @IsString()
  @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @MinLength(3) @MaxLength(150)
  name: string;

  @IsString()
  @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @MinLength(2) @MaxLength(80)
  genre: string;

  @IsString()
  @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @MinLength(10) @MaxLength(5000)
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  currentBook?: string;

  @IsIn(['WEEKLY', 'MONTHLY', 'weekly', 'monthly'])
  readingPeriod: string;

  @IsOptional()
  @IsUrl() @MaxLength(255)
  avatarUrl?: string;

  @IsOptional()
  @IsUrl() @MaxLength(255)
  coverImage?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value)
  @IsEnum(ClubVisibility)
  visibility: ClubVisibility;

}
