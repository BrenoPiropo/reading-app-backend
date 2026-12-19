import { IsString, MaxLength, MinLength } from 'class-validator';
import { CreateBookDto } from './create-book.dto';

export class AddExternalBookDto extends CreateBookDto {
  @IsString() @MinLength(1) @MaxLength(40)
  externalId: string;
}
