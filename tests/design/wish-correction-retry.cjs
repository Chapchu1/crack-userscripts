// A pre-extraction correction hold can outlive the tab that saved the edit.
// Keep U3, history, correction guards, the Home button and IndexedDB intact.
const assert = require('node:assert/strict');
const { browser, page, run, R, route } = require('./fixture.cjs');
const pending = 'WISH_CORRECTION_PENDING';
const message = '교정본과 현재 대화가 일치하는지 아직 확인하지 못해 보내지 않았어요. 교정 저장 상태를 다시 확인해 주세요.';

async function check(b, mode) {
  const p = await page(b, {width: 390, height: 805, path: mode.startsWith('branch')?route+'?branchId=one':route});
  try {
    // Use an existing unarmed room. New-chat auto-injection independently
    // writes its carrier during startup; keep the write detector live here.
    await p.evaluate(()=>localStorage.setItem('wish-suite-auto-start-new-chats','0'));
    await run(p, 'rp', undefined, s => s
      .replace("function schedule(room,delay=900,force='',carry=null) {", "$& if(!window.retryTest?.mode?.startsWith('post')&&window.retryTest?.mode!=='afterPaid')return;")
      .replace("async function apiRequest(method, url, body = undefined, options = {}) {", `$&
        const t=window.retryTest;
        if(method!=='GET'){if(t)t.writes++;throw Error('No remote writes');}
        if(!t?.rows||!url.includes('/messages'))return {result:'SUCCESS',data:{messages:[],items:[],chats:[],hasNext:false}};
        t.reads++;
        if(t.mode==='timeout')throw Object.assign(Error('API 요청 시간 초과'),{code:'CRACK_TIMEOUT'});
        if(t.mode==='switch')state.routeEpoch++;
        const rows=structuredClone([...t.rows].reverse());
        if(t.calls.length&&t.mode==='postWrong')rows[0].chatRoomId='other';
        if(t.calls.length&&t.mode==='postAmbiguous')rows.find(m=>m._id==='a8').message='다른 편집';
        if(t.calls.length&&['postList','postOld'].includes(t.mode))
          rows.find(m=>m._id==='a8').content=t.mode==='postOld'?'책을 읽었다.':'다른 편집';
        if(url.includes('/messages?'))return {result:'SUCCESS',data:{messages:rows.slice(0,Number(new URL(url).searchParams.get('limit'))),hasNext:false}};
        const row=rows.find(r=>url.endsWith('/'+r._id));
        if(t.mode==='detail'||t.mode==='sentDetail'||t.calls.length&&t.mode==='postDetail')row.content='교정 전 문장';
        return {result:'SUCCESS',data:row};
      `)
      .replace("async function run(room,force='') {", `
        const t=window.retryTest={VERSION,saveRoom,view,stableFrame,updateCounts,reads:0,writes:0,calls:[],resumes:0,
          readDraft,get guard(){return WishCorrections},get idle(){return !running.has(state.currentRoom.chatId)},
          paint(){WSUITE.host.aiReady=()=>true;WUI.paint()},
          stored:()=>new Promise((ok,fail)=>{
            const q=state.db.transaction(APP.storeName).objectStore(APP.storeName).get(state.currentRoom.chatId);
            q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
          })};
        $&
        const isAiProviderReady=()=>true,ensureAutoLorePack=async()=>{
          if(t.mode==='lateSwitch')state.routeEpoch++;
          if(t.mode==='lateEdit')t.finish=t.guard.start();
        },saveMemoryCheckpoint=async()=>{},notifyTidyResult=()=>{};
      `)
      // The relation size check can throw before a staged result exists.
      // Interrupt immediately after the real durable checkpoint.
      .replace('async function stageWithResponseRepair(room,cog,packs,p,req,data,options={}){',
        "$& if(window.retryTest.mode==='overflow')throw Object.assign(Error('관계 이력 초과'),{code:'WISH_RELATION_TRAJECTORY'});")
      .replace("async function runDraftCycle(room,cog,frame,list,d,force=''){",
        "$& window.retryTest.resumes++;if(window.retryTest.mode==='overflow')return false;")
      .replace('async function callTidyBatch(room,p,cfg,system,req,options={}){', `$&
        const callAiProvider=async()=>{
          if(t.mode==='afterPaid')t.finish=t.guard.start();
          t.calls.push([p.memory?p.mem.length:0,p.observe?p.obs.length:0]);
          const out={schema_version:'1'};
          if(p.memory){
            const title='정리',body=p.mem[0].userText;
            out.memory={events:{updates:[],additions:[],invalidated:[]},state:req.stateDelta?
              {base_token:req.stateDeltaToken,updates:[],additions:[{ref:'NEW_STATE_1',title,body,evidence:body}],retired:[]}:
              {sections:[...req.db.stateSections.map(({id:ref,title,body})=>({ref,title,body})),{ref:'NEW_STATE_1',title,body}],retired:[]},
              references:{upsert:[]},threads:{upsert:[],close:[]},timeline:{upsert:[]}};
          }
          if(p.observe)out.observe={people_upsert:[],facts_upsert:[],speech_upsert:[],concealment_changes:[],relationship_upsert:[]};
          return {text:JSON.stringify(out)};
        };
      `));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const before = await p.evaluate(async ({rid,mode,pending,message})=>{
      const r=rp.state.currentRoom,t=retryTest;
      t.pair=n=>[{chatId:rid,_id:'u'+n,role:'user',content:'독서 모임 '+n+'회에 참가했다.'},
        {chatId:rid,_id:'a'+n,role:'assistant',content:'책을 읽었다.'}];
      await t.saveRoom(r);
      t.rows=Array.from({length:mode==='due'?11:10},(_,i)=>t.pair(i+1)).flat();
      r.unified={version:t.VERSION,settings:{enabled:true,memoryEnabled:true,observeEnabled:true,memoryEvery:10,observeEvery:5},
        memoryCursor:'',observeCursor:'a7',lastError:message,lastErrorCode:pending,failedKind:'',retry:{policy:2,at:0,count:1,kind:'transport'}};
      if(mode==='overflow'||mode==='people')r.unified.observeCursor='a4';
      if(mode.startsWith('branch'))t.rows.forEach(m=>m.branchId=mode==='branchOk'?'one':'two');
      if(mode==='blank')t.rows.forEach(m=>{if(m.role==='assistant')delete m.content});
      if(mode==='wrongRoom')t.rows[0].chatRoomId='different-room';
      if(mode==='paused')r.unified.userPaused=true;
      if(mode.startsWith('post')||['lateSwitch','lateEdit','afterPaid'].includes(mode))r.unified.settings.memoryEvery=9;
      if(mode==='other')Object.assign(r.unified,{lastErrorCode:'WISH_REVIEW_PROVIDER_OUTPUT',lastError:'원문 인용 오류'});
      if(mode==='partial')r.unified.partialFailure={kind:'observe',message:'원문 확인 필요'};
      if(mode==='editing')t.finish=t.guard.start();
      if(mode.startsWith('post')||['verified','unverified','missing','old','detail','sent','sentDetail'].includes(mode)){
        const raw=mode.startsWith('post')?t.rows[15]:t.rows.at(-1),after='교정된 문장';
        t.entry=t.guard.stage(rid,{id:raw._id,content:raw.content,raw},after).entry;
        t.entry.verified=mode!=='unverified';t.entry.sent=mode==='sent'||mode==='sentDetail';
        if(mode==='missing')raw._id='a10b';
        if(mode!=='old')raw.content=after;
      }
      await t.saveRoom(r);
      t.updateCounts(r,t.stableFrame([...t.rows].reverse()));t.paint();
      if(mode==='abort'||mode==='concurrent'){
        const native=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(value,...args){
          if(value?.chatId===r.chatId&&value.unified&&!value.unified.lastError&&mode==='abort'){
            t.aborted=true;this.transaction.abort();return;
          }
          return native.call(this,value,...args);
        };
        if(mode==='concurrent'){
          const read=IDBObjectStore.prototype.get;
          IDBObjectStore.prototype.get=function(key){
            if(key===r.chatId&&this.transaction.mode==='readwrite'){
              t.changed=true;r.unified.lastError='새 보류';r.unified.lastErrorCode='WISH_REVIEW_PROVIDER_OUTPUT';
            }
            return read.call(this,key);
          };
        }
      }
      t.reads=0;t.mode=mode;
      return t.stored();
    },{rid:R,mode,pending,message});
    const home=p.locator('#wish-rp-root .m3-home-auto');
    const retry=home.locator('[data-act=unifiedRetry]');
    assert.equal(await retry.innerText({timeout:5000}),'다시 정리');
    await retry.tap();
    await p.waitForFunction(()=>retryTest.idle&&(retryTest.reads||document.querySelector('.m3-toast')),null,{timeout:8000});
    const read=()=>p.evaluate(async()=>{
      const t=retryTest,r=rp.state.currentRoom,u=t.view(r),s=await t.stored();
      return {live:u.errorCode,error:u.error,db:s.unified,slots:s.slots,counts:[u.memoryPending,u.observePending],
        sent:t.entry?.sent,calls:t.calls,writes:t.writes,aborted:!!t.aborted,changed:!!t.changed};
    });
    const paidHold=mode==='afterPaid'||mode.startsWith('post');
    if(paidHold)await p.waitForTimeout(1800); // Include the automatic draft and stale retry timers.
    const after=await read();
    console.log(mode,after.live,after.counts,after.calls);
    assert.equal(after.writes,0);
    if(paidHold){
      assert.deepEqual(after.calls,[[9,0]]);
      assert.equal(after.db.lastErrorCode,pending);
      assert.equal(await p.evaluate(()=>retryTest.resumes),0);
      assert.equal(await retry.innerText(),'이어서 정리·검증');
      await retry.tap();
      await p.waitForFunction(()=>retryTest.idle);
      const again=await read();
      assert.equal(again.live,pending);
      assert.equal(again.db.draft.rev,after.db.draft.rev);
      assert.equal(await p.evaluate(()=>retryTest.resumes),0);
      assert.deepEqual(again.calls,after.calls);
      if(mode!=='afterPaid')assert.ok(await p.evaluate(()=>retryTest.guard.display(retryTest.rows[0].chatId,'a8','교정된 문장')));
      assert.deepEqual(after.slots,before.slots);
      assert.deepEqual([after.db.memoryCursor,after.db.observeCursor],['','a7']);
      assert.ok(await p.evaluate(async()=>
        !!(await retryTest.readDraft(rp.state.currentRoom))?.pendingBatch?.data?.memory));
      if(mode==='postDetail'){
        await p.evaluate(()=>{retryTest.mode='resolved'});
        await retry.tap();
        await p.waitForFunction(()=>retryTest.idle&&retryTest.resumes>0,null,{timeout:8000});
        const resumed=await read();
        assert.equal(resumed.live,'');
        assert.equal(resumed.db.draft.phase,'review');
        assert.deepEqual(resumed.calls,after.calls);
        assert.deepEqual(resumed.slots,before.slots);
      }
    }else if(mode==='overflow'){
      assert.deepEqual(after.calls,[[0,5]]);
      assert.deepEqual(after.slots,before.slots);
      assert.deepEqual([after.db.memoryCursor,after.db.observeCursor],['','a4']);
      assert.ok(after.db.draft,after.error);
      assert.ok(await p.evaluate(async()=>
        !!(await retryTest.readDraft(rp.state.currentRoom))?.pendingBatch?.data?.observe));
    }else if(mode==='people'){
      assert.deepEqual(after.calls,[[0,5]]);
      assert.deepEqual(after.counts,[9,0]);
      assert.deepEqual([after.db.memoryCursor,after.db.observeCursor],['','u9']);
      assert.equal(after.db.lastErrorCode,'');
    }else if(mode==='due'){
      assert.deepEqual(after.calls,[[10,0]]);
      assert.deepEqual(after.counts,[0,3]);
      assert.deepEqual([after.db.memoryCursor,after.db.observeCursor],['u10','a7']);
      assert.equal(after.db.lastErrorCode,'');
    }else{
      assert.deepEqual(after.calls,[]);
      assert.deepEqual(after.slots,before.slots);
      assert.deepEqual([after.db.memoryCursor,after.db.observeCursor],['','a7']);
      assert.deepEqual(after.counts,[9,2]);
      if(mode==='paused')assert.ok(after.db.userPaused);
      if(['plain','branchOk','verified','sent','paused'].includes(mode)){
        assert.deepEqual([after.live,after.error,after.db.lastError,after.db.lastErrorCode,after.db.retry],['','','','',null]);
        if(mode==='verified'||mode==='sent')assert.equal(after.sent,mode==='sent');
        await p.getByText(/기억은 1턴, 인물은 3턴/).first().waitFor({timeout:3000});
        if(mode==='plain'){
          await p.evaluate(async()=>{retryTest.rows.push(...retryTest.pair(11));await rp.U3.run(rp.state.currentRoom)});
          const next=await read();
          assert.deepEqual(next.calls,[[10,0]]);
          assert.deepEqual(next.counts,[0,3]);
          assert.equal(next.db.lastError,'');
        }
      }else{
        if(mode==='abort')assert.ok(after.aborted);
        if(mode==='concurrent')assert.ok(after.changed);
        assert.equal(after.live,mode==='concurrent'?'WISH_REVIEW_PROVIDER_OUTPUT':before.unified.lastErrorCode);
        assert.equal(after.db.lastErrorCode,before.unified.lastErrorCode);
        assert.ok(after.db.lastError);
        assert.deepEqual(after.db.partialFailure,before.unified.partialFailure);
      }
    }
    assert.deepEqual(p.errors,[]);
  }finally{await p.close()}
}
(async()=>{
  const b=await browser();
  try{
    const cases=process.argv.length>2?process.argv.slice(2):
      ['plain','due','people','overflow','verified','sent','editing','unverified','missing','old','detail','timeout','switch','abort','concurrent','partial','other',
       'wrongRoom','lateSwitch','lateEdit','afterPaid','sentDetail','paused',
       'branch','branchOk','blank','postList','postOld','postDetail','postWrong','postAmbiguous'];
    for(const mode of cases)await check(b,mode);
  }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
