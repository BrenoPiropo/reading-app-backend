import { BadRequestException } from '@nestjs/common';
import { SelectQueryBuilder, ObjectLiteral } from 'typeorm';
export interface Page<T> { items:T[]; nextCursor:string|null }
export function pageLimit(raw?:string){if(raw===undefined)return 25;if(typeof raw!=='string'||!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100)throw new BadRequestException('limit must be 1-100');return Number(raw);}
export function encodeCursor(parts:(string|number)[]){return Buffer.from(JSON.stringify(parts)).toString('base64url');}
export function decodeCursor(raw:string|undefined,count:number):unknown[]|null{
 if(raw===undefined)return null;
 try{if(typeof raw!=='string'||!/^[A-Za-z0-9_-]{1,512}$/.test(raw))throw Error();const value:unknown=JSON.parse(Buffer.from(raw,'base64url').toString());if(!Array.isArray(value)||value.length!==count)throw Error();return value;}catch{throw new BadRequestException('Invalid cursor');}
}
export function idCursor(raw?:string){const v=decodeCursor(raw,1);if(!v)return null;if(typeof v[0]!=='number'||!Number.isSafeInteger(v[0])||v[0]<=0)throw new BadRequestException('Invalid cursor');return v[0];}
export function datedCursor(raw:string|undefined,uuid=false){const v=decodeCursor(raw,2);if(!v)return null;const [date,id]=v;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2}\.\d{6})?$/.test(date)||(uuid?typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id):typeof id!=='number'||!Number.isSafeInteger(id)||id<=0))throw new BadRequestException('Invalid cursor');
 return {date,id};
}
export function pageOf<T>(rows:T[],limit:number,key:(row:T)=>string):Page<T>{const items=rows.slice(0,limit);return {items,nextCursor:rows.length>limit?key(items[items.length-1]):null};}
// Preserve MySQL microseconds in cursor even when JS Date loses them.
export async function datedPage<T extends ObjectLiteral>(query:SelectQueryBuilder<T>,alias:string,column:string,limit:number,cursor:string|undefined,uuid=false,civil=false){
 const pos=datedCursor(cursor,uuid),dateField=alias+'.'+column,idField=alias+'.id';
 if(pos)query.andWhere('('+dateField+' < :date OR ('+dateField+' = :date AND '+idField+' < :id))',{date:pos.date,id:pos.id});
 const rows=await query.addSelect("DATE_FORMAT("+dateField+", '"+(civil?'%Y-%m-%d':'%Y-%m-%d %H:%i:%s.%f')+"')",'cursor_date').orderBy(dateField,'DESC').addOrderBy(idField,'DESC').limit(limit+1).getRawAndEntities();
 const items=rows.entities.slice(0,limit);
 return {items,nextCursor:rows.entities.length>limit?encodeCursor([rows.raw[limit-1].cursor_date,items[limit-1].id]):null};
}
