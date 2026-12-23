import {ExpoPushProvider} from './expo-push.provider';
describe('HL43/51 Expo push provider failures (mock transport)',()=>{
 const provider=new ExpoPushProvider();
 afterEach(()=>jest.restoreAllMocks());
 it('rejects transport failures and invalid tickets, rather than confirming delivery',async()=>{
  const mock=jest.spyOn(global,'fetch').mockResolvedValueOnce(new Response('{}',{status:503})).mockResolvedValueOnce(new Response(JSON.stringify({data:[{status:'unknown'}]}))).mockRejectedValueOnce(new Error('network failure'));
  await expect(provider.send('synthetic')).rejects.toThrow('HTTP_503');
  await expect(provider.send('synthetic')).rejects.toThrow('INVALID_TICKET');
  await expect(provider.send('synthetic')).rejects.toThrow('network failure');
  expect(mock.mock.calls[0][1]?.redirect).toBe('error');
 });
 it('accepts a valid ticket and sends neutral branded notification content',async()=>{
  const mock=jest.spyOn(global,'fetch').mockResolvedValue(new Response(JSON.stringify({data:[{status:'ok',id:'qa-ticket'}]})));
  await expect(provider.send('synthetic')).resolves.toEqual({status:'ok',id:'qa-ticket'});
  const [payload]=JSON.parse(String(mock.mock.calls[0][1]?.body));expect(payload).toEqual({to:'synthetic',title:'Lethe',body:'Voce tem uma novidade. Abra o aplicativo para conferir.',sound:'default',channelId:'readingapp'});
 });
});
