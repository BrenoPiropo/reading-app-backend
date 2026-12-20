import { BadRequestException } from '@nestjs/common';
import { isPage } from '../books/reading-metrics';

export const INSIGHT_MIN = 3;
export const REVIEW_MIN = 10;
export const CONTENT_MAX = 10000;

export function validContent(value: unknown, minimum: number): string {
  if (typeof value !== 'string') throw new BadRequestException('Informe o conteúdo.');
  const text = value.trim();
  const length = [...text].length;
  if (length < minimum || length > CONTENT_MAX)
    throw new BadRequestException('O conteúdo deve ter entre ' + minimum + ' e ' + CONTENT_MAX + ' caracteres.');
  return text;
}

export function validRating(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5)
    throw new BadRequestException('A nota deve ser um inteiro de 1 a 5.');
  return value;
}

export function validInsightPage(value: unknown, total: number): number | null {
  if (value === null || value === undefined) return null;
  if (!isPage(value) || !isPage(total) || value > total)
    throw new BadRequestException('A página de referência deve estar entre 1 e o total do livro.');
  return value;
}

// Aliases are retained for older clients but may not contradict the canonical field.
export function insightFields(dto: { content?: string; quote?: string; page?: number | null; pageNumber?: number | null },
  total: number, existing?: { content: string; page: number | null }) {
  const content = dto.content !== undefined ? dto.content : dto.quote !== undefined ? dto.quote : existing?.content;
  if (dto.content !== undefined && dto.quote !== undefined && validContent(dto.content, INSIGHT_MIN) !== validContent(dto.quote, INSIGHT_MIN))
    throw new BadRequestException('Conteúdo e quote não podem divergir.');
  if (dto.page !== undefined && dto.pageNumber !== undefined && dto.page !== dto.pageNumber)
    throw new BadRequestException('Page e pageNumber não podem divergir.');
  return {
    content: validContent(content, INSIGHT_MIN),
    page: validInsightPage(dto.page !== undefined ? dto.page : dto.pageNumber !== undefined ? dto.pageNumber : existing?.page, total),
  };
}
