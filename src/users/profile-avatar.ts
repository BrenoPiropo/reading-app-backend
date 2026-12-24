import { BadRequestException } from '@nestjs/common';
import { decodeClubCover } from '../clubs/club-cover';

export const AVATAR_MAX_BYTES=300000;
export type AvatarFile={buffer:Buffer;mimetype:string;size:number};
export function validateAvatar(file:AvatarFile|undefined):Buffer{
  if(!file||file.mimetype!=='image/jpeg'||!Buffer.isBuffer(file.buffer)||file.size!==file.buffer.length||file.size>AVATAR_MAX_BYTES)
    throw new BadRequestException('Envie uma imagem JPEG de ate 300 KB.');
  return decodeClubCover(file.buffer.toString('base64'));
}
