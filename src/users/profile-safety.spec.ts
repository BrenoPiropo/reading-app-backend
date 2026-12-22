import {plainToInstance} from 'class-transformer';
import {validateSync} from 'class-validator';
import {ProfileSettingsDto} from './dto/profile-settings.dto';
import {ReaderReportDto} from './dto/reader-report.dto';
import {UsersService} from './users.service';
describe('reader safety and atomic profile',()=>{
 const valid=(dto:any,data:object)=>validateSync(plainToInstance(dto,data) as object).length===0;
 it('validates nullable avatar, required consent and bio limits',()=>{
  for(const avatarBase64 of [undefined,null,'abc'])expect(valid(ProfileSettingsDto,{bio:'text',publicProfile:false,avatarBase64})).toBe(true);
  for(const value of [{bio:'x',publicProfile:'false'},{bio:'x'.repeat(251),publicProfile:false},{bio:'x'},{bio:'x',publicProfile:false,avatarBase64:123}])expect(valid(ProfileSettingsDto,value)).toBe(false);
 });
 it('rejects invalid report reason, invalid message identifier and oversized details',()=>{
  expect(valid(ReaderReportDto,{reason:'spam'})).toBe(true);
  expect(valid(ReaderReportDto,{reason:'bad'})).toBe(false);
  expect(valid(ReaderReportDto,{reason:'spam',messageId:'not UUID'})).toBe(false);
  expect(valid(ReaderReportDto,{reason:'spam',details:'x'.repeat(501)})).toBe(false);
 });
 it('rejects invalid avatar before opening any transaction',async()=>{
  const transaction=jest.fn(),s=new UsersService({manager:{transaction}} as never);
  await expect(s.saveProfileSettings(1,{bio:'no',publicProfile:true,avatarBase64:'bad'})).rejects.toThrow();
  expect(transaction).not.toHaveBeenCalled();
 });
 it('rejects reporting or blocking oneself',async()=>{
  const transaction=jest.fn(),s=new UsersService({manager:{transaction}} as never);
  await expect(s.blockReader(1,1)).rejects.toThrow();
  await expect(s.reportReader(1,1,{reason:'spam'})).rejects.toThrow();
  expect(transaction).not.toHaveBeenCalled();
 });
});
