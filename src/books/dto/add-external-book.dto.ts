import { IsInt, Min, Max, IsOptional, IsString, IsUrl } from 'class-validator';

import { MAX_DB_INT } from '../reading-metrics';

export class AddExternalBookDto {
  @IsString() externalId: string;
  @IsString() title: string;
  @IsString() author: string;
  @IsInt() @Min(1) @Max(MAX_DB_INT) totalPages: number;
  @IsOptional() @IsUrl() coverUrl?: string;
}
