import { BadRequestException } from '@nestjs/common';
import { DEFAULT_ZONE, meetingInstant } from '../notifications/time-policy';
import { CreateMeetingDto } from './dto/create-meeting.dto';

/** Preserve free-form details; only definite civil instants can schedule reminders. */
export function meetingDraft(dto:CreateMeetingDto){
  const title=dto.title?.trim()||'Encontro do clube',meetingUrl=dto.meetingUrl?.trim()||'';
  let date=dto.date?.trim()||'',time=dto.time?.trim()||'';
  const br=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  const clock=/^(\d{1,2})(?:[:hH](\d{1,2}))?\s*h?$/i.exec(time);
  if(br)date=`${br[3]}-${br[2].padStart(2,'0')}-${br[1].padStart(2,'0')}`;
  if(clock)time=`${clock[1].padStart(2,'0')}:${(clock[2]||'0').padStart(2,'0')}`;
  const zone=dto.timeZone??DEFAULT_ZONE;
  let reminder=false;
  if(date&&time){
    try{meetingInstant(date,time,zone);reminder=true;}
    catch(e){if(!(e instanceof BadRequestException))throw e;date=dto.date?.trim()||'';time=dto.time?.trim()||'';}
  }
  return {title,meetingUrl,date,time,zone,reminder};
}
