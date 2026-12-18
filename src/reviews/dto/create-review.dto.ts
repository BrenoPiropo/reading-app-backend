import { IsInt, IsString, Min, Max, IsOptional } from 'class-validator';

export class CreateReviewDto {
  @IsInt()
  bookId: number;

  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  content?: string;
}
