import { IsEnum, IsInt, IsOptional, IsPositive, IsString, IsUrl, Min, Max, MinLength } from 'class-validator';
import { MAX_DB_INT } from '../reading-metrics';
import { BookStatus } from '../entities/book.entity';

export class CreateBookDto {
  @IsString() @MinLength(1) title: string;
  @IsString() @MinLength(1) author: string;
  @IsInt() @IsPositive() @Max(MAX_DB_INT) totalPages: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_DB_INT) currentPage?: number;
  @IsOptional() @IsEnum(BookStatus) status?: BookStatus;
  @IsOptional() @IsUrl() coverUrl?: string;
}
