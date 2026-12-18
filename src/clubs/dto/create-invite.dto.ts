import { IsInt } from 'class-validator';

export class CreateInviteDto {
  @IsInt()
  receiverId: number; // ID do Amigo a convidar
}
