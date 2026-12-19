import { IsEnum, IsInt, IsOptional, IsPositive, IsString, IsUrl, Min, Max, MinLength, MaxLength, ValidateIf } from 'class-validator';
import { MAX_DB_INT } from '../reading-metrics';
import { BookStatus } from '../entities/book.entity';

export class CreateBookDto {
  @IsString() @MinLength(1) @MaxLength(255) title: string;
  @IsString() @MinLength(1) @MaxLength(255) author: string;
  @IsInt() @IsPositive() @Max(MAX_DB_INT) totalPages: number;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) @Max(MAX_DB_INT) currentPage?: number;
  @ValidateIf((_, value) => value !== undefined) @IsEnum(BookStatus) status?: BookStatus;
  @IsOptional() @IsUrl() @MaxLength(255) coverUrl?: string | null;
  @IsOptional() @IsString() @MaxLength(40) isbn?: string | null;
  @IsOptional() @IsString() @MaxLength(40) editionKey?: string | null;
}
