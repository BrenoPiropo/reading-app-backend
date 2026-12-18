import { IsIn, IsOptional, IsString, IsUrl, MinLength } from 'class-validator';
export class UpdateClubDto {
  @IsOptional() @IsString() @MinLength(3) name?: string;
  @IsOptional() @IsString() genre?: string;
  @IsOptional() @IsString() @MinLength(10) description?: string;
  @IsOptional() @IsString() currentBook?: string;
  @IsOptional() @IsUrl() coverImage?: string;
  @IsOptional() @IsIn(['PUBLIC','PRIVATE','public','private']) visibility?: string;
  @IsOptional() @IsIn(['WEEKLY','MONTHLY','weekly','monthly']) readingPeriod?: string;
}
