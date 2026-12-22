import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateClubDto } from './dto/update-club.dto';
import { meetingDraft } from './meeting-draft';
import { decodeClubCover } from './club-cover';
import { privateClubView, publicClubView } from './club-response';
import { Club, ClubVisibility } from './entities/club.entity';
import { ClubMember, ClubRole } from './entities/club-member.entity';
import { ClubsService } from './clubs.service';

describe('club leader features',()=>{
  it('admits free-form meetings and only schedules definite times',()=>{
    expect(validateSync(plainToInstance(CreateMeetingDto,{title:'Oi',date:'próximo domingo',time:'à tarde',meetingUrl:'Biblioteca'}))).toEqual([]);
    expect(meetingDraft({})).toMatchObject({title:'Encontro do clube',date:'',time:'',meetingUrl:'',reminder:false});
    expect(meetingDraft({date:'próximo domingo',time:'à tarde',meetingUrl:'Biblioteca'})).toMatchObject({date:'próximo domingo',time:'à tarde',meetingUrl:'Biblioteca',reminder:false});
    expect(meetingDraft({date:'25/01/2027',time:'19h'})).toMatchObject({date:'2027-01-25',time:'19:00',reminder:true});
    expect(meetingDraft({date:'2027-02-30',time:'19:00'}).reminder).toBe(false);
  });
  it('supports clearing a cover, valid HTTPS, rejects credential URLs and non-image payloads',()=>{
    expect(validateSync(plainToInstance(UpdateClubDto,{coverImage:null}))).toEqual([]);
    expect(validateSync(plainToInstance(UpdateClubDto,{coverImage:'https://example.com/cover.jpg'}))).toEqual([]);
    expect(validateSync(plainToInstance(UpdateClubDto,{coverImage:'https://user:pass@example.com/photo.jpg'})).length).toBeGreaterThan(0);
    expect(()=>decodeClubCover(Buffer.from('<svg>bad</svg>').toString('base64'))).toThrow();
    expect(()=>decodeClubCover('A'.repeat(400004))).toThrow();
  });
  it('shows invitation keys to leaders only, including public clubs',()=>{
    const club=Object.assign(new Club(),{visibility:ClubVisibility.PUBLIC,inviteCode:'ABCDEF123456',inviteExpiresAt:new Date(Date.now()+60000),members:[{userId:1,role:ClubRole.LEADER},{userId:2,role:ClubRole.MEMBER}] as ClubMember[]});
    expect(privateClubView(club,1).inviteCode).toBe('ABCDEF123456');
    expect(privateClubView(club,2)).not.toHaveProperty('inviteCode');
    expect(publicClubView(club)).not.toHaveProperty('inviteCode');
  });
  it('promotes a member without demoting the acting leader, and denies a non-leader',async()=>{
    const target={id:'target',userId:2,role:ClubRole.MEMBER};
    const repo={findOne:jest.fn().mockResolvedValue(target),update:jest.fn().mockResolvedValue({affected:1})};
    const manager={getRepository:jest.fn().mockReturnValue(repo)};
    const clubs={manager:{transaction:async (fn:(m:typeof manager)=>Promise<unknown>)=>fn(manager)}};
    const service=new ClubsService(clubs as never,{} as never,{} as never,{} as never,{} as never,{} as never,{} as never,{} as never);
    const locked=jest.spyOn(service as any,'lockedLeader').mockResolvedValue({});
    await expect(service.promoteMember('club',1,'target')).resolves.toEqual({promoted:true});
    expect(repo.update).toHaveBeenCalledTimes(1);expect(repo.update).toHaveBeenCalledWith({id:'target',clubId:'club',role:ClubRole.MEMBER},{role:ClubRole.LEADER});
    locked.mockRejectedValueOnce(new Error('denied'));
    await expect(service.promoteMember('club',3,'target')).rejects.toThrow('denied');expect(repo.update).toHaveBeenCalledTimes(1);
  });
});
