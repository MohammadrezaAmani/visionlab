import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createMutationClient,makeUpdate,makeDelete,optimisticRows,recordVersion,validateMutationPolicy,MutationFailure} from './remote-mutations.ts';
const policy={versionField:'version',editableFields:['title','count','settings'],allowDelete:true};
const row={id:'a',version:'r1',title:'before',count:2,settings:{enabled:true}};
test('mutation policy and drafts protect identity, version, allowed fields and JSON types',()=>{
 assert.throws(()=>validateMutationPolicy({...policy,editableFields:['version']}));assert.throws(()=>validateMutationPolicy({...policy,editableFields:['id']}));assert.throws(()=>recordVersion({id:'a',version:1},policy));
 assert.throws(()=>makeUpdate(row,{id:'"other"'},policy,'x'));
 assert.throws(()=>makeUpdate(row,{title:'not JSON'},policy,'x'));
 assert.throws(()=>makeUpdate(row,{settings:'{"__proto__":{"x":1}}'},policy,'x'));
 assert.throws(()=>makeUpdate(row,{title:'"before"'},policy,'x'),/No changes/);
 assert.deepEqual(makeUpdate(row,{title:'"after"',count:'3',settings:'null'},policy,'x'),{operation:'update',requestId:'x',id:'a',version:'r1',changes:{title:'after',count:3,settings:null}});
 assert.throws(()=>makeDelete(row,{...policy,allowDelete:false},'x'));
});
test('optimistic presentation is revision-scoped and rolls back without altering base records',()=>{
 const update=makeUpdate(row,{count:'4'},policy,'x'),newer={...row,version:'r2',count:8};const rows=[row,newer,{...row,id:'b'}];
 assert.deepEqual(optimisticRows(rows,update,policy),[{...row,count:4},newer,rows[2]]);assert.equal(row.count,2);assert.equal(optimisticRows(rows,undefined,policy),rows);assert.equal(optimisticRows(rows,makeDelete(row,policy,'x'),policy),rows);
});
test('HTTP mutations require matching acknowledgement and do not automatically retry uncertain writes',async()=>{
 const update=makeUpdate(row,{count:'4'},policy,'x'),signal=new AbortController().signal;
 let calls=0;const run=createMutationClient('https://example.test/mutate',policy,{fetcher:async()=>{calls++;throw new TypeError('network lost');}});
 await assert.rejects(run(update,signal),(e:unknown)=>e instanceof MutationFailure&&e.outcome==='unknown');assert.equal(calls,1);
 for(const [status,outcome] of [[409,'conflict'],[412,'conflict'],[422,'rejected'],[503,'unknown']] as const){const run=createMutationClient('https://example.test/mutate',policy,{fetcher:async()=>new Response(null,{status})});await assert.rejects(run(update,signal),(e:unknown)=>e instanceof MutationFailure&&e.outcome===outcome);}
 for(const body of [{requestId:'other',operation:'update',row:{...row,version:'r2'}},{requestId:'x',operation:'update',row},{requestId:'x',operation:'update',row:{...row,id:'b',version:'r2'}}]){const run=createMutationClient('https://example.test/mutate',policy,{fetcher:async()=>Response.json(body)});await assert.rejects(run(update,signal),(e:unknown)=>e instanceof MutationFailure&&e.outcome==='unknown');}
});
test('real HTTP test fixture commits a versioned update, rejects a stale delete, then deletes current revision',async()=>{
 let current:typeof row|undefined={...row};const received:unknown[]=[];
 const server=createServer(async(req,res)=>{let body='';for await(const part of req)body+=String(part);const mutation=JSON.parse(body);received.push(mutation);res.setHeader('content-type','application/json');if(!current||mutation.id!==current.id||mutation.version!==current.version){res.statusCode=409;res.end('{}');return;}if(mutation.operation==='delete'){current=undefined;res.end(JSON.stringify({operation:'delete',requestId:mutation.requestId,id:mutation.id,deleted:true}));return;}current={...current,...mutation.changes,version:'r2'};res.end(JSON.stringify({operation:'update',requestId:mutation.requestId,row:current}));});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{const addr=server.address();assert.ok(addr&&typeof addr==='object');const run=createMutationClient(`http://127.0.0.1:${addr.port}/mutate`,policy);const signal=new AbortController().signal;const update=makeUpdate(row,{count:'4'},policy,'1');const result=await run(update,signal);assert.deepEqual(result,{operation:'update',row:{...row,count:4,version:'r2'}});await assert.rejects(run(makeDelete(row,policy,'2'),signal),(e:unknown)=>e instanceof MutationFailure&&e.outcome==='conflict');assert.equal(current?.count,4);assert.ok(result.operation==='update');assert.deepEqual(await run(makeDelete(result.row,policy,'3'),signal),{operation:'delete',id:'a'});assert.equal(current,undefined);assert.equal(received.length,3);
 }finally{server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});

import {remoteWebSocketEndpoint,subscribeRemoteSocket,type RemoteEventStatus} from './remote-events.ts';
test('WebSocket invalidation ignores arbitrary frames, coalesces hints, reconnects and cleans up',async()=>{
 assert.throws(()=>remoteWebSocketEndpoint('https://example.test'));assert.throws(()=>remoteWebSocketEndpoint('wss://user:pass@example.test'));assert.equal(remoteWebSocketEndpoint('wss://example.test/events'),'wss://example.test/events');
 const sockets:{target:EventTarget;close:()=>void;readyState:number}[]=[];let closes=0,invalidations=0;const statuses:RemoteEventStatus[]=[];
 const stop=subscribeRemoteSocket('wss://example.test/events',{retryBaseMs:0,retryMaxMs:0,coalesceMs:0,onInvalidate:()=>invalidations++,onStatus:s=>statuses.push(s),connect:()=>{const target=new EventTarget(),socket={target,readyState:0,close(){closes++;},addEventListener:target.addEventListener.bind(target),removeEventListener:target.removeEventListener.bind(target)};sockets.push(socket);return socket;}});
 const wait=()=>new Promise(resolve=>setTimeout(resolve,15));
 sockets[0]!.readyState=1;sockets[0]!.target.dispatchEvent(new Event('open'));
 for(const data of ['invalid','{"type":"patch","rows":[]}','{"type":"invalidate"}','{"type":"invalidate"}'])sockets[0]!.target.dispatchEvent(new MessageEvent('message',{data}));
 await wait();assert.equal(invalidations,1);
 const close=new Event('close');Object.defineProperty(close,'code',{value:1006});sockets[0]!.target.dispatchEvent(close);await wait();assert.equal(sockets.length,2);
 sockets[0]!.target.dispatchEvent(new MessageEvent('message',{data:'{"type":"invalidate"}'}));sockets[1]!.readyState=1;sockets[1]!.target.dispatchEvent(new Event('open'));await wait();assert.equal(invalidations,2);
 assert.deepEqual(statuses,['connecting','connected','reconnecting','connected']);stop();stop();assert.equal(closes,1);sockets[1]!.target.dispatchEvent(close);await wait();assert.equal(sockets.length,2);assert.equal(invalidations,2);
});
test('WebSocket stops on policy rejection and cancels scheduled reconnect on disposal',async()=>{
 let connections=0,closed=0;const target=new EventTarget();const statuses:RemoteEventStatus[]=[];
 const connect=()=>{connections++;return {readyState:0,addEventListener:target.addEventListener.bind(target),removeEventListener:target.removeEventListener.bind(target),close(){closed++;}};};
 const options={connect,onStatus:(s:RemoteEventStatus)=>statuses.push(s),onInvalidate:()=>assert.fail('Unexpected invalidate'),retryBaseMs:5,retryMaxMs:10};
 const event=(code:number)=>{const e=new Event('close');Object.defineProperty(e,'code',{value:code});return e;};
 let stop=subscribeRemoteSocket('wss://example.test',options);target.dispatchEvent(event(1008));await new Promise(resolve=>setTimeout(resolve,20));assert.equal(connections,1);assert.deepEqual(statuses,['connecting','closed']);stop();
 stop=subscribeRemoteSocket('wss://example.test',options);target.dispatchEvent(event(1006));stop();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(connections,2);assert.equal(closed,0);
});
