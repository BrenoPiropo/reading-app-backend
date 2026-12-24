import { IsInt, IsString, IsOptional, Min, Max, MinLength, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { MAX_DB_INT } from '../../books/reading-metrics';
import { INSIGHT_MIN, CONTENT_MAX } from '../../common/content-rules';

export class CreateInsightDto {
  @IsInt() @Min(1) @Max(MAX_DB_INT)
  bookId: number;

  @IsOptional() @IsInt() @Min(1) @Max(MAX_DB_INT)
  sessionId?: number;

  @IsOptional() @IsInt() @Min(1) @Max(MAX_DB_INT)
  page?: number | null;

  @IsOptional() @IsInt() @Min(1) @Max(MAX_DB_INT)
  pageNumber?: number | null;

  @IsOptional() @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(INSIGHT_MIN) @MaxLength(CONTENT_MAX)
  quote?: string;

  @IsOptional() @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(INSIGHT_MIN) @MaxLength(CONTENT_MAX)
  content?: string;
}
