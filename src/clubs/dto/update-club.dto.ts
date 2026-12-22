import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateClubDto } from './create-club.dto';
import { IsOptional, IsUrl, MaxLength } from 'class-validator';
export class UpdateClubDto extends PartialType(OmitType(CreateClubDto, ['avatarUrl','coverImage'] as const), {skipNullProperties:false}) {
  @IsOptional() @IsUrl({protocols:['https'],require_protocol:true,disallow_auth:true}) @MaxLength(255) coverImage?: string|null;
}
