import { IsInt, IsString, Min, Max, MinLength, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { MAX_DB_INT } from '../../books/reading-metrics';
import { REVIEW_MIN, CONTENT_MAX } from '../../common/content-rules';

export class CreateReviewDto {
  @IsInt() @Min(1) @Max(MAX_DB_INT)
  bookId: number;

  @IsInt() @Min(1) @Max(5)
  rating: number;

  @Transform(({value}) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(REVIEW_MIN) @MaxLength(CONTENT_MAX)
  content: string;
}
