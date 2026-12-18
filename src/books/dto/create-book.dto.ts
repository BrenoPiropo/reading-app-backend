import { IsEnum, IsInt, IsOptional, IsPositive, IsString, IsUrl, Min, MinLength } from 'class-validator';
import { BookStatus } from '../entities/book.entity';

export class CreateBookDto {
  @IsString() @MinLength(1) title: string;
  @IsString() @MinLength(1) author: string;
  @IsInt() @IsPositive() totalPages: number;
  @IsOptional() @IsInt() @Min(0) currentPage?: number;
  @IsOptional() @IsEnum(BookStatus) status?: BookStatus;
  @IsOptional() @IsUrl() coverUrl?: string;
}
