import { IsInt, Min, Max, IsOptional, Matches, IsDateString } from 'class-validator';
import { MAX_DB_INT } from '../../books/reading-metrics';

export class CreateSessionDto {
  @IsInt() @Min(1) @Max(MAX_DB_INT)
  bookId: number;

  @IsInt() @Min(1) @Max(MAX_DB_INT)
  startPage: number;

  @IsInt() @Min(1) @Max(MAX_DB_INT)
  endPage: number;

  @IsOptional() @IsInt() @Min(0) @Max(MAX_DB_INT)
  durationMinutes?: number;

  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  readAt: string;
}
