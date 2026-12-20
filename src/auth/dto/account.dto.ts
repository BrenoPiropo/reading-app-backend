import { IsEmail, IsString, Matches, MinLength, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
export class EmailRequestDto {
 @Transform(({value})=>typeof value==='string'?value.trim().toLowerCase():value)
 @IsEmail() @MaxLength(254) email:string;
}
export class CredentialDto {
 @IsString() @Matches(/^[a-f0-9]{64}$/) token:string;
}
export class ResetPasswordDto extends CredentialDto {
 @IsString() @MinLength(8) @MaxLength(72) @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]|.*[^a-zA-Z0-9]).+$/u) password:string;
}
