import { IsBoolean, IsDefined } from 'class-validator';

export class ContentVisibilityDto {
  @IsDefined()
  @IsBoolean()
  isPublic: boolean;
}

export class ProfileVisibilityDto {
  @IsDefined()
  @IsBoolean()
  publicProfile: boolean;
}
