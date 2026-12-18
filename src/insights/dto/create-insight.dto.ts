import { IsInt, IsString, IsOptional } from 'class-validator';

export class CreateInsightDto {
  @IsInt()
  bookId: number;

  @IsOptional()
  @IsInt()
  sessionId?: number;

  @IsOptional()
  @IsInt()
  page?: number;

  @IsOptional()
  @IsInt()
  pageNumber?: number;

  @IsOptional()
  @IsString()
  quote?: string;

  @IsOptional()
  @IsString()
  content?: string;
}
