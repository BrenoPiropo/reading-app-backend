import { Controller, Get, Query, Param, BadRequestException, Header } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CatalogService } from './catalog.service';
@Controller('catalog')
@Throttle({default:{limit:40,ttl:60000}})
export class CatalogController {
 constructor(private readonly catalog:CatalogService){}
 @Get('search') @Header('Cache-Control','no-store') search(@Query('q') q:string,@Query('limit') raw?:string){const n=raw===undefined?15:Number(raw);if(!Number.isInteger(n)||n<1||n>30)throw new BadRequestException('Limite inválido.');return this.catalog.search(q,n);}
 @Get('isbn/:isbn') @Header('Cache-Control','no-store') isbn(@Param('isbn') isbn:string){return this.catalog.byIsbn(isbn);}
 @Get('editions') @Header('Cache-Control','no-store') editions(@Query('key') key:string,@Query('author') author:string){return this.catalog.editions(key,author);}
 @Get('cover') @Header('Cache-Control','no-store') async cover(@Query('editionKey') e?:string,@Query('isbn') i?:string,@Query('key') k?:string){return {coverUrl:await this.catalog.resolveCover(e,i,k)};}
}
