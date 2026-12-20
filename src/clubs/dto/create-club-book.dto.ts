import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  Max,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ClubBookStatus } from '../entities/club-book.entity';
export class CreateClubBookDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  title: string;
  @IsOptional() @IsString() @MaxLength(150) author?: string;
  @IsOptional() @IsUrl() @MaxLength(255) coverUrl?: string;
  @IsInt() @Min(0) @Max(2147483647) totalPages: number;
  @IsOptional() @IsEnum(ClubBookStatus) status?: ClubBookStatus;
}
