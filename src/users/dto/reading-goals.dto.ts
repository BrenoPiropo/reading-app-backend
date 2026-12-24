import { IsDefined, IsInt, Max, Min, ValidateIf } from 'class-validator';

export class ReadingGoalsDto {
  @IsDefined() @IsInt() @Min(1) @Max(500) daily!:number;
  @ValidateIf((_,value)=>value!==null) @IsDefined() @IsInt() @Min(1) @Max(3500) weekly!:number|null;
  @ValidateIf((_,value)=>value!==null) @IsDefined() @IsInt() @Min(1) @Max(15500) monthly!:number|null;
}
