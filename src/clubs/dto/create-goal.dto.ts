import { IsEnum, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
export enum GoalType { CHAPTERS='chapters', PAGES='pages', MINUTES='minutes' }
export class CreateGoalDto {
  @IsEnum(GoalType) type: GoalType;
  @IsInt() @Min(1) amount: number;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate: string;
  @IsOptional() @IsString() weekLabel?: string;
  @IsOptional() @IsString() description?: string;
}
