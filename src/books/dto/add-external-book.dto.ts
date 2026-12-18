import { IsInt, IsOptional, IsString, IsUrl } from 'class-validator';

export class AddExternalBookDto {
  @IsString() externalId: string;
  @IsString() title: string;
  @IsString() author: string;
  @IsOptional() @IsInt() totalPages?: number;
  @IsOptional() @IsUrl() coverUrl?: string;
}
