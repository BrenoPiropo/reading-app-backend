import { PartialType, PickType } from '@nestjs/mapped-types';
import { CreateInsightDto } from './create-insight.dto';

export class UpdateInsightDto extends PartialType(
  PickType(CreateInsightDto, ['page', 'pageNumber', 'quote', 'content'] as const),
) {}
