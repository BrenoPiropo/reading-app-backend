import { IsString, MaxLength } from 'class-validator';
import { CreateBookDto } from './create-book.dto';

export class AddExternalBookDto extends CreateBookDto {
  @IsString() @MaxLength(40)
  externalId: string;
}
