import { IsInt, Min, IsDateString, IsOptional } from 'class-validator';

export class CreateSessionDto {
  @IsInt()
  bookId: number;

  @IsInt()
  @Min(0, { message: 'A página inicial deve ser maior ou igual a 0' })
  startPage: number;

  @IsInt()
  @Min(1, { message: 'A página final deve ser maior que 0' })
  endPage: number;

  @IsOptional()
  @IsInt()
  durationMinutes?: number;

  @IsDateString({}, { message: 'A data de leitura deve ser uma data válida' })
  readAt: string;
}
