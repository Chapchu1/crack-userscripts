// Run the production review coordinator with a deterministic bridge, clock and storage.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(process.env.AD_SOURCE||path.resolve(__dirname,'../..'),'wish-rp-suite.user.js'),'utf8');
function block(start,end){
 const a=source.indexOf(start),b=source.indexOf(end,a+1);
 assert.ok(a!==-1&&b>a,start);
 return source.slice(a,b);
}
const coordinator=[
 block('  function correctionArchiveKey(scope=', '  async function copyCorrectionText'),
 block('  function normalizeText(text) {','  function messageFingerprint(msg) {'),
 block('  function getProcessedSet() {','  function readReviewSource()'),
 block('  function markProcessed(msg) {','  function gmRequest(url, options = {})'),
 block('  function reviewResponseParts(text) {','  async function fetchRecentMessages(limit = 20) {'),
 block('  function looksLikeUserCopy(candidate, recentMessages) {','  async function patchMessage(target,newText,approved=false){'),
 block('  async function applyCorrection(...args)','  function refinerGenerationVisible()'),
 block('  let waitingReview=null;', '  async function runRefiner({'),
 block('  async function setAutoReviewEnabled(enabled){','  function makeToggle(label, desc'),
 'globalThis.getWait=()=>waitingReview;'
].join('\n');
function scenario(opts={}){
 const shelf=new Map(),clock=new Map(),warnings=[],calls={patch:0,archive:0,resume:0,notice:0,source:0,reload:0};
 let counter=0;
 const scope={},target={id:'source',content:'before',suiteScope:scope,reviewScope:'fixture'};
 const bridge={
   sourceMutated:async()=>{calls.source++;if(opts.source)throw Error('source');},
   reportRefinerIssue:(type,text)=>{warnings.push(text);if(opts.report)throw Error('report');},
   resolveRefiner:()=>{if(opts.gate)throw Error('gate');}
 };
 const none=()=>{},identity=x=>x;
 const ctx={
   enabled:true,settings:{enabled:true},autoPrimeEpoch:0,document:{hidden:false},workerBusy:false,confirmOverlay:null,
   window:{__WISH_RP_MANAGER_AI_BRIDGE__:bridge},WSUITE:{host:{
     reviewBegin:()=>{calls.open=true;return ()=>{calls.open=false;};},refinerBridgeReady:async()=>opts.ready||'ready',refinerCleanText:identity,
     refinerContext:async(chatId,row,assertCurrent)=>{
       assertCurrent();assert.equal(chatId,ctx.getChatId());assert.equal(row.id,target.id);
       return {historical:false,context:[{...row,role:'assistant'},{id:'input',role:'human',message:opts.copy?'corrected':'question'}]};
     }
   }},
   console,sleep:async()=>{if(opts.moveBeforeRead)ctx.left=true;},saveSettings:none,primeBaseline:async()=>{ctx.autoPrimeEpoch++;},setStatus:none,showReviewFailure:none,toast:none,
   getChatId:()=>1,chatStateKey:()=>'fixture',getRoomScopeKey:identity,scopeIsCurrent:s=>s===scope&&!ctx.left,
   assertScope:s=>assert.ok(ctx.scopeIsCurrent(s)),assertReviewSource:async()=>{if(opts.stale)throw Error('stale');},
   setTimeout:fn=>{clock.set(++counter,fn);return counter;},clearTimeout:id=>clock.delete(id),
   scheduleAutoCheck:()=>{calls.auto=true;},runRefiner:async o=>{assert.equal(o.targetOverride.id,target.id);calls.resume++;},
   findOpenCrackEditDialog:()=>null,captureScope:()=>scope,
   normalizeCrackLinebreaks:identity,refreshProcessHistoryPanel:none,baselineFingerprint:'',
   GM_getValue:(k,d)=>shelf.get(k)??d,GM_setValue:(k,v)=>{
     if(++calls.archive===opts.archive)throw Error('quota');
     shelf.set(k,v);
   },
   localStorage:{getItem:k=>shelf.get(k),setItem:(k,v)=>{if(opts.noLocal)throw Error("quota");shelf.set(k,v);}},PROCESSED_PREFIX:'done:',
   patchMessage:async(t,text)=>{
     calls.patch++;if(opts.rejected)throw Error('server refused');
     if(opts.pending)throw Object.assign(Error('pending'),{code:'RESPONSE_READBACK_UNVERIFIED',readSaved:async cancelled=>{
       assert.equal(cancelled(),false);
       calls.reads=(calls.reads||0)+1;
       if(opts.unconfirmed)throw Error('still pending');
       return {id:t.id,content:text};
     }});
     if(opts.leave)ctx.left=true;
     return {id:t.id,content:text};
   },
   messageFingerprint:m=>m.id+'-'+m.content,
   keepCorrectionVisible:()=>{if(opts.dom)throw Error('dom');return false;},
   addProcessHistory:()=>{if(opts.history)throw Error('history');},showReviewNotice:()=>{calls.notice++;},
   scheduleRefinerReload:()=>{calls.reload++;}
 };
 vm.runInNewContext(coordinator,ctx);
 const tick=async()=>{const todo=[...clock.values()];clock.clear();for(const cb of todo)await cb();};
 const queue=force=>ctx.deferBridgeReview({reason:'active'},target,scope,0,{force});
 const apply=()=>ctx.applyCorrection(target,'corrected','fixture',null,{reloadAfter:!!opts.reload});
 return {ctx,queue,tick,apply,calls,warnings};
}
test('automatic OFF preserves a manual bridge wait, resumed once',async()=>{
 const {ctx,queue,tick,calls}=scenario();
 queue(true);
 await ctx.setAutoReviewEnabled(false);
 assert.ok(ctx.getWait());
 await tick();await tick();
 assert.equal(calls.resume,1);
 assert.equal(ctx.getWait(),null);
});
test('automatic OFF cancels an automatic bridge wait',async()=>{
 const {ctx,queue,tick,calls}=scenario();queue(false);
 await ctx.setAutoReviewEnabled(false);await tick();
 assert.equal(ctx.getWait(),null);assert.equal(calls.resume,0);assert.ok(!calls.auto);
});
test('an automatic retry cannot evict a manual wait',async()=>{
 const {queue,tick,calls}=scenario();queue(true);queue(false);await tick();
 assert.equal(calls.resume,1);assert.ok(!calls.auto);
});
test('no manual resume in another room',async()=>{
 const {ctx,queue,tick,calls}=scenario();queue(true);ctx.left=true;await tick();
 assert.equal(calls.resume,0);
});
for(const [name,opts,error] of [['archive',{archive:1},/quota/],['stale',{stale:true},/stale/],['copy',{copy:true},/사용자 입력/]]){
 test(name+' precondition failure prevents any server write',async()=>{
   const {apply,calls}=scenario(opts);await assert.rejects(apply(),error);assert.equal(calls.patch,0);
 });
}
test('server error survives a diagnostic write failure',async()=>{
 const {apply,calls}=scenario({archive:2,rejected:true});
 await assert.rejects(apply(),/server refused/);assert.equal(calls.patch,1);
});
for(const [name,opts] of Object.entries({
  normal:{},archive:{archive:2},screen:{dom:true},history:{history:true},source:{source:true},
  reporter:{archive:2,report:true},gate:{gate:true},legacyReloadOption:{reload:true}
})){
 test(name+' after verified save never repeats or reverses the correction',async()=>{
   const {apply,calls,ctx,warnings}=scenario(opts);const saved=await apply();
   assert.equal(saved.content,'corrected');assert.equal(calls.patch,1);
   assert.equal(ctx.reviewGateRows().source.status,'settled');
   assert.equal(calls.source,1);
   assert.equal(calls.open,false);assert.equal(calls.reload,0);assert.equal(calls.notice,0);
   if(name==='normal'||name==='legacyReloadOption')assert.equal(warnings.length,0);
   else assert.ok(warnings.length>0);
 });
}
test('navigation after server commit never updates the next room',async()=>{
 const {apply,calls,ctx,warnings}=scenario({archive:2,leave:true});
 assert.equal((await apply()).content,'corrected');
 assert.equal(calls.patch,1);assert.equal(calls.notice,0);assert.equal(calls.source,0);
 assert.equal(ctx.reviewGateRows().source,undefined);assert.equal(warnings.length,0);
});


test('local storage outage retains the verified fingerprint and prevents automatic reload',async()=>{
 const {apply,calls,ctx,warnings}=scenario({noLocal:true,reload:true});
 const saved=await apply();
 assert.equal(calls.patch,1);assert.equal(calls.reload,0);
 assert.ok(ctx.isProcessed(saved));assert.equal(ctx.reviewGateRows().source.status,'settled');
 assert.ok(warnings.some(text=>text.includes('검수 상태')));
});

test('failure to display remaining proposals keeps the verified part settled',async()=>{
 const {ctx,apply,calls,warnings}=scenario();
 const saved=await apply();
 let cleared=false;
 Object.assign(ctx,{
   applyCorrectionUnits:()=> 'remaining',validateReviewUnits:()=>[],
   showCorrectionConfirm:async()=>{ctx.setReviewGate(saved,'review-waiting-user');throw Error('dialog');},
   clearRefinerConfirmation:()=>{cleared=true;}
 });
 await ctx.presentRemainingCorrections(saved,{},'test');
 assert.equal(calls.patch,1);assert.ok(cleared);
 assert.equal(ctx.reviewGateRows().source.status,'settled');
 assert.ok(warnings.some(text=>text.includes('남은 제안')));
});
test('host DOM failure after exact server verification does not reject saved text',async()=>{
 const row={role:'assistant',content:'before',id:'a'},room={chatId:'c'},readback=[];
 let writes=0,stored=row;
 const host=vm.runInNewContext([
   block('  function carrierBodyStatus(row) {','  async function readCarrierSource('),
   block('function refinerRowInactive(row){','Object.assign(WSUITE.host, {'),
   '({'+block('  refinerPatch: async function(target,newText,assertScope){','\n  },\n});')+'\n  }})'
 ].join('\n'),{
   WishCorrections:{stage:()=>({entry:{}}),invalidate(){}},window:{},crackAuthState:{epoch:1},refreshCrackAuthCookie:()=>{},state:{currentRoom:room},getRoomScopeKey:id=>id,apiChatIdOf:r=>r.chatId,
   withCarrierOperation:(_r,work)=>work(),generationPending:()=>false,sendPreparationQueues:new Map(),
   messageRoleOf:m=>m.role,messageIdOf:m=>m.id,messageTextOf:m=>m.content,
   normalizeLineBreaks:t=>t,stripOurContextBlock:text=>({text,found:false}),messageOwnText:t=>t,
   isCrackAuthError:()=>false,sleep:async()=>{},U3:{rememberCorrection(){}},WishHistory:{changed(){}},
   apiRequest:async(method,url)=>{
     assert.equal(method,'GET');
     const list=url.endsWith('/messages?limit=50');
     if(!list)assert.ok(url.endsWith('/messages/a'));
     if(writes)readback.push(list?'list':'detail');
     return {data:list?{messages:[stored]}:stored};
   },
   patchMessage:async(chatId,id,text,expected,{beforeWrite,beforeDispatch})=>{
     await beforeWrite();assert.equal(chatId,room.chatId);assert.equal(id,row.id);assert.equal(expected,stored.content);
     beforeDispatch();writes++;stored={...row,content:text};
   },
   sanitizeRenderedContextSoon:()=>{readback.push('screen');throw Error('screen');}
 });
 host.refinerCleanText=t=>t;host.refinerMessages=async()=>[stored];
 const result=await host.refinerPatch({...row,raw:row,reviewScope:{chatId:'c'}},'changed',()=>{});
 assert.equal(result.content,'changed');assert.equal(result.refreshFailed,true);
 assert.equal(writes,1);assert.equal(stored.content,'changed');
 assert.deepEqual(readback,['detail','list','screen']);
});

test('automatic application handles delayed visibility with one read, no rewrite',async()=>{
 const {apply,calls}=scenario({pending:true});
 assert.equal((await apply()).content,'corrected');
 assert.equal(calls.patch,1);assert.equal(calls.reads,1);assert.equal(calls.source,1);
});
test('automatic application stops on a second unconfirmed read or a different room',async()=>{
 for(const opts of [{unconfirmed:true},{moveBeforeRead:true}]){
   const {apply,calls}=scenario({pending:true,...opts});
   await assert.rejects(apply);
   assert.equal(calls.patch,1);assert.equal(calls.reads||0,opts.moveBeforeRead?0:1);assert.equal(calls.source,0);
 }
});

test('correction readback checks the whole message and rejects conflicting envelopes',async()=>{
 const suffix='\n\n<!--RP_CONTEXT_MANAGER_START kept RP_CONTEXT_MANAGER_END-->';
 const before='before'+suffix,after='fixed'+suffix;
 const row={role:'assistant',id:'a',chatId:'c',turnId:'same',content:after};
 let detail;
 const verify=vm.runInNewContext([
   block('  function carrierBodyStatus(row) {','  async function readCarrierSource('),
   block('function refinerRowInactive(row){','Object.assign(WSUITE.host, {'),
   'verifyRefinerMessage'
 ].join('\n'),{
   messageRoleOf:m=>m.role,messageIdOf:m=>m.id,normalizeLineBreaks:t=>t.replace(/\r\n/g,'\n'),
   stripOurContextBlock:t=>({text:t.split('<!--')[0],found:t.includes('<!--')}),
   messageOwnText:t=>t.split('<!--')[0],crackAccessDenied:()=>false,sleep:async()=>{},
   apiRequest:async(method,url)=>{
     assert.equal(method,'GET');
     return url.includes('/messages?')?{data:{messages:[row]}}:detail;
   }
 });
 const read=()=>verify('c','a',after,before,()=>{},{...row,raw:{...row,content:before},reviewScope:{chatId:'c'}});
 detail={result:'SUCCESS',data:{message:{...row,content:after.replace(/\n/g,'\r\n')}}};
 assert.equal((await read()).verified,true);
 for(const mismatch of [{content:'fixed'},{content:after.replace('kept','different')},{turnId:'other'},{chatId:'d'},{deletedAt:1}]){
   detail={data:{...row,...mismatch}};
   await assert.rejects(read(),{code:'WISH_REFINER_STALE'});
 }
 for(const outer of [{turnId:'wrong'},{deletedAt:1},{isActive:false},{success:false},{parentMessageId:'wrong'},{forkId:'b'}]){
   detail={data:{...outer,message:row}};
   await assert.rejects(read(),{code:'RESPONSE_READBACK_UNVERIFIED'});
 }
 detail={data:{message:{id:'other',data:row}}};
 await assert.rejects(read(),{code:'RESPONSE_READBACK_UNVERIFIED'});
 detail={data:{...row,message:'conflict'}};
 await assert.rejects(read(),{code:'RESPONSE_READBACK_UNVERIFIED'});
});

// Model the transport separately from the page. Exercise the production
// identity checks on multiple versions of the same message and a later edit.
function correctionBook(){
 const room={chatId:'c',pending:{},wishSuite:{sceneText:'stale'}};
 const ctx={
   location:{pathname:'/characters/x/chats/c'},state:{currentRoom:room,nameSceneByChatId:new Map()},
   owner:'one',branch:'',localRestoreEpoch:0,sleep:async()=>{},
   fetchAllRoomMessages:async()=>[...ctx.full].reverse(),
   getRoomScopeKey:id=>id,getChatIdFromPath:()=>room.chatId,apiChatIdOf:r=>r.chatId,
   messageRoleOf:m=>m.role,messageIdOf:m=>m.id,messageTextOf:m=>m.content,
   normalizeLineBreaks:s=>s.replace(/\r\n/g,'\n'),stripOurContextBlock:text=>({text,found:false}),
   messageOwnText:t=>t,rerollLeftOutIds:()=>new Set(),WSUITE:{host:{refinerCleanText:t=>t.split('[hidden]')[0]}},
   WishLocal:{reviewOwner:()=>ctx.owner,reviewBranch:()=>ctx.branch,resetRecent(){}},
   WishHistory:{changed(){}},RecallPrefetch:{drop(){}},crackAccessDenied:()=>false,
   apiRequest:async(method,url)=>{
     assert.equal(method,'GET');
     return {data:url.includes('?')?{messages:ctx.list}:ctx.detail};
   }
 };
 vm.runInNewContext([
   block('  function carrierBodyStatus(row) {','  async function readCarrierSource('),
   block('function refinerRowInactive(row){','Object.assign(WSUITE.host, {'),
   block('  const WishCorrections=(()=>{','  async function fetchRecentMessages(chatId,limit=30,'),
   'globalThis.guard=WishCorrections;'
 ].join('\n'),ctx);
 ctx.row=(content,extra={})=>({chatId:'c',role:'assistant',id:'a',branchId:'main',content,...extra});
 ctx.saved=(before,after)=>{
   ctx.guard.stage('c',{id:'a',raw:ctx.row(before),content:before},after).entry.verified=true;
   ctx.detail=ctx.row(after);ctx.list=[ctx.detail];
 };
 ctx.saved('before','after');
 return ctx;
}
test('read guard keeps correction chains and original server suffixes',async()=>{
 const c=correctionBook();
 c.saved('after','final');
 c.detail=c.row('final[hidden]new');c.list=[c.detail];
 for(const text of ['before','after']){
   const list=[c.row(text+'[hidden]old')];
   const copy=await c.guard.reconcile('c',list,{dispatch:true});
   assert.equal(copy[0].content,'final[hidden]new');
   assert.equal(list[0].content,text+'[hidden]old');
 }
 c.detail=c.row('before');c.list=[c.detail];
 await assert.rejects(c.guard.reconcile('c',c.list,{dispatch:true}),{code:'WISH_CORRECTION_PENDING'});
});
test('an older corrected answer just past 50 rows with system notices stays verifiable',async()=>{
 const c=correctionBook();
 const recent=Array.from({length:48},(_,i)=>c.row('scene '+i,{id:'m'+i,role:i%2?'user':'assistant'}));
 c.list=[c.row('notice',{role:'system',id:'sys'}),...recent,c.row('notice',{role:'system',id:'sys2'})];
 c.full=[...c.list,c.detail];
 assert.equal(await c.guard.reconcile('c',c.list,{dispatch:true}),c.list);
 c.detail=c.row('before');
 let retries=0;
 c.sleep=async()=>{c.detail=c.row('after');retries++;};
 assert.deepEqual(await c.guard.reconcile('c',c.list,{dispatch:true}),c.list);
 assert.equal(retries,1);
 c.full[1]={...c.full[1],id:'different'};
 await assert.rejects(c.guard.reconcile('c',c.list,{dispatch:true}),{code:'WISH_CORRECTION_PENDING'});
});
test('correction read retry is bounded and cannot cross accounts or edits',async()=>{
 const c=correctionBook();
 c.list=[c.row('before')];
 let waits=0;
 c.sleep=async()=>{waits++;};
 await assert.rejects(c.guard.reconcile('c',c.list,{dispatch:true}),{code:'WISH_CORRECTION_PENDING'});
 assert.equal(waits,2);
 c.sleep=async()=>{c.owner='other';};
 await assert.rejects(c.guard.reconcile('c',c.list,{latest:true}),{code:'WISH_CORRECTION_PENDING'});
 c.owner='one';
 c.sleep=async()=>c.saved('after','newer');
 await assert.rejects(c.guard.reconcile('c',c.list,{latest:true}),{code:'WISH_CORRECTION_PENDING'});
});
test('read guard rejects a changed account, fork, parent or duplicate source',async()=>{
 const c=correctionBook(),t=await c.guard.ticket('c');
 for(const field of ['owner','branch']){
   const old=c[field];c[field]='different';
   assert.equal(c.guard.pending('c'),false);assert.throws(()=>t.check());
   c[field]=old;
 }
 t.check();
 for(const list of [[c.row('after',{branchId:'next'})],[c.row('after',{parentId:'new'})],[c.detail,c.detail],
   [c.row('next input',{id:'u',role:'user',parentId:'unrelated'}),c.detail]]){
   await assert.rejects(c.guard.reconcile('c',list,{dispatch:true}));
 }
 c.detail=c.row('after',{chatId:'other'});
 await assert.rejects(c.guard.reconcile('c',c.list,{dispatch:true}));
});
test('later manual edits supersede a receipt only with independent server confirmation',async()=>{
 const c=correctionBook(),prior=await c.guard.ticket('c'),manual=c.row('manual');
 c.list=[manual];
 await assert.rejects(c.guard.reconcile('c',c.list,{dispatch:true}));
 prior.check();
 c.detail=manual;
 await assert.rejects(c.guard.reconcile('c',c.list,{dispatch:true}));
 assert.throws(()=>prior.check());
 const next=await c.guard.ticket('c');
 assert.equal((await c.guard.reconcile('c',c.list,{dispatch:true}))[0].content,'manual');
 next.check();next.sent();assert.equal(c.guard.pending('c'),false);
});
test('missing rows alone cannot retire the guard, confirmed deletion cancels the queued send',async()=>{
 const c=correctionBook(),t=await c.guard.ticket('c');
 c.list=[];
 await assert.rejects(c.guard.reconcile('c',[],{dispatch:true}));
 assert.equal(c.guard.pending('c'),true);
 c.detail=c.row('',{deleted:true});
 await assert.rejects(c.guard.reconcile('c',[],{dispatch:true}));
 assert.throws(()=>t.check());
 assert.equal(c.guard.pending('c'),false);
});
