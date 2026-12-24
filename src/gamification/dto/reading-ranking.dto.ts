import { IsBoolean, IsDefined } from 'class-validator';

export class ReadingRankingParticipationDto {
  @IsDefined() @IsBoolean() participating:boolean;
}
