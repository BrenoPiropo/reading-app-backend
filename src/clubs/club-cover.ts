import { BadRequestException } from '@nestjs/common';

/** Only bounded JPEG images: no SVG, HTML, document uploads or server-side remote fetch. */
export function decodeClubCover(raw:string):Buffer {
  const fail=()=>{throw new BadRequestException('Selecione uma imagem JPEG de ate 300 KB.');};
  if(typeof raw!=='string'||raw.length>400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))return fail();
  const image=Buffer.from(raw,'base64');
  if(image.length<12||image.length>300000||image.toString('base64')!==raw||image[0]!==255||image[1]!==216||image[image.length-2]!==255||image[image.length-1]!==217)return fail();
  // Inspect frame dimensions before serving the upload. The server does not decode pixels.
  let pos=2;
  while(pos+4<image.length){
    if(image[pos++]!==255)return fail();
    while(image[pos]===255)pos++;
    const marker=image[pos++];
    if(marker===0xda||marker===0xd9||pos+2>image.length)return fail();
    const length=image.readUInt16BE(pos);
    if(length<2||pos+length>image.length)return fail();
    if([0xc0,0xc1,0xc2].includes(marker)){
      if(length<8)return fail();
      const h=image.readUInt16BE(pos+3),w=image.readUInt16BE(pos+5);
      if(w<1||h<1||w>1200||h>1200)return fail();
      return image;
    }
    pos+=length;
  }
  return fail();
}
