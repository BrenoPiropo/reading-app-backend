import { IsInt, Min } from 'class-validator';
export class UpdateReadingProgressDto { @IsInt() @Min(0) currentPage:number; }
