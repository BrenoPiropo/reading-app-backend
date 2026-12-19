import {requestEvent,SafeExceptionFilter} from './telemetry';
describe('FS-30 sanitized telemetry',()=>{
 it('does not include request body or raw URL/query',()=>{
  const event=requestEvent('GET',200,10.1,'/api/books/:id','generated-id');
  expect(event).toEqual({event:'http_request',requestId:'generated-id',method:'GET',status:200,route:'/api/books/:id',durationMs:10});
  expect(requestEvent('GET',500,4,'/api?token=secret','generated-id').route).toBe('unmatched');
 });
 it('generic 500 hides driver errors and data',()=>{
  const json=jest.fn(),res={headersSent:false,status:jest.fn().mockReturnValue({json})};
  const host={switchToHttp:()=>({getResponse:()=>res})};
  new SafeExceptionFilter().catch(new Error('password=secret'),host as never);
  expect(res.status).toHaveBeenCalledWith(500);
  expect(json).toHaveBeenCalledWith({statusCode:500,message:'Internal server error'});
 });
});
