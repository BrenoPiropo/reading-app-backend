import { Transform } from 'class-transformer';
import { IsString, MinLength, IsOptional, IsIn, IsUrl, IsEnum } from 'class-validator';
import { ClubVisibility } from '../entities/club.entity';


export class CreateClubDto {
  @IsString()
  @MinLength(3)
  name: string;

  @IsString()
  @MinLength(2)
  genre: string;

  @IsString()
  @MinLength(10)
  description: string;

  @IsOptional()
  @IsString()
  currentBook?: string;

  @IsIn(['WEEKLY', 'MONTHLY', 'weekly', 'monthly'])
  readingPeriod: string;

  @IsOptional()
  @IsUrl()
  avatarUrl?: string;

  @IsOptional()
  @IsUrl()
  coverImage?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value)
  @IsEnum(ClubVisibility)
  visibility: ClubVisibility;

}
