import { IsString, MinLength, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
export class CreateMessageDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content: string;
}
