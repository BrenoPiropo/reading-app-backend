import {IsString,MinLength,MaxLength} from 'class-validator';
export class DeleteUserDto{
 @IsString() @MinLength(1) @MaxLength(72) currentPassword:string;
}
