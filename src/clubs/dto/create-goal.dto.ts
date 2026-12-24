import { IsEnum, IsInt, IsOptional, IsString, Matches, Min, Max, MaxLength } from 'class-validator';
export enum GoalType { CHAPTERS='chapters', PAGES='pages', MINUTES='minutes' }
export class CreateGoalDto {
  @IsEnum(GoalType) type: GoalType;
  @IsInt() @Min(1) @Max(2147483647) amount: number;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate: string;
  @IsOptional() @IsString() @MaxLength(100) weekLabel?: string;
  @IsOptional() @IsString() @MaxLength(200) description?: string;
}
