import {IsIn,IsOptional,IsString,MaxLength,IsUUID} from 'class-validator';
export class ReaderReportDto{
 @IsIn(['harassment','spam','inappropriate','other']) reason:string;
 @IsOptional() @IsString() @MaxLength(500) details?:string;
 @IsOptional() @IsUUID() messageId?:string;
}
