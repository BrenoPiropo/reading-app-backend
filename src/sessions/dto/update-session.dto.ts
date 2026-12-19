import { PartialType, PickType } from '@nestjs/mapped-types';
import { CreateSessionDto } from './create-session.dto';

export class UpdateSessionDto extends PartialType(
  PickType(CreateSessionDto, ['startPage', 'endPage', 'durationMinutes', 'readAt'] as const), { skipNullProperties: false },
) {}
