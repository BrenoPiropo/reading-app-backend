import { IsString, MaxLength, MinLength, Matches } from 'class-validator';

export class UploadClubCoverDto {
  @IsString() @MinLength(12) @MaxLength(400000) @Matches(/^[A-Za-z0-9+/]+={0,2}$/)
  imageBase64: string;
}
