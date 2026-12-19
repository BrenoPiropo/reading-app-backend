import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateClubDto } from './create-club.dto';
export class UpdateClubDto extends PartialType(OmitType(CreateClubDto, ['avatarUrl'] as const), {skipNullProperties:false}) {}
