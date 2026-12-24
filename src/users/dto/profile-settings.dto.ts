import {IsBoolean,IsString,MaxLength,ValidateIf,IsDefined} from 'class-validator';
export class ProfileSettingsDto{
 @IsDefined() @IsString() @MaxLength(250) bio:string;
 @IsDefined() @IsBoolean() publicProfile:boolean;
 @ValidateIf((_,v)=>v!==undefined&&v!==null) @IsString() @MaxLength(400000) avatarBase64?:string|null;
}
