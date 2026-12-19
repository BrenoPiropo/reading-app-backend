import { PartialType, PickType } from '@nestjs/mapped-types';
import { CreateReviewDto } from './create-review.dto';

export class UpdateReviewDto extends PartialType(
  PickType(CreateReviewDto, ['rating', 'content'] as const), { skipNullProperties: false },
) {}
