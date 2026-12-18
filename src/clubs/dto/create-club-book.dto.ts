import { IsEnum, IsInt, IsOptional, IsString, IsUrl, Min } from 'class-validator';import { ClubBookStatus } from '../entities/club-book.entity';
export class CreateClubBookDto { @IsString() title:string;@IsOptional()@IsString() author?:string;@IsOptional()@IsUrl() coverUrl?:string;@IsInt()@Min(0) totalPages:number;@IsOptional()@IsEnum(ClubBookStatus) status?:ClubBookStatus; }
