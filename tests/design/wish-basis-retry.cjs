// Real U3 timers, locks, UI and IndexedDB. Only remote data and auxiliary
// work (lore creation, backup and result notification) are replaced.
const assert = require('node:assert/strict');
const { browser, page, run, R } = require('./fixture.cjs');
const changed='요청 중 설정·기억·인지가 바뀌어 결과를 적용하지 않았습니다.';

async function check(b,mode){
  const p=await page(b,{width:390,height:805});
  try {
    await p.evaluate(()=>localStorage.setItem('wish-suite-auto-start-new-chats','0'));
    await run(p,'rp',undefined,s=>s
      .replace("async function apiRequest(method, url, body = undefined, options = {}) {", `$&
        const t=window.retryTest;
        if(method!=='GET'){if(t)t.writes++;throw Error('No remote writes');}
        if(t?.mode==='mixedHistory'&&t.calls.length===2&&url.includes('/messages?')&&!t.raised){
          t.raised=true;throw historyReadChanged();
        }
        const messages=t?.rows&&url.includes('/messages?')?structuredClone([...t.rows].reverse()):[];
        return {result:'SUCCESS',data:{messages,items:[],chats:[],hasNext:false}};
      `)
      .replace("async function run(room,force='') {", `
        const t=window.retryTest={VERSION,saveAiSettings,isManualAiProvider,generationGates,timers,wake,saveRoom,view,stableFrame,updateCounts,writes:0,calls:[],
          get idle(){return !running.has(state.currentRoom.chatId)},
          paint(){WSUITE.host.aiReady=()=>true;WUI.paint()},
          stored:()=>new Promise((ok,fail)=>{
            const q=state.db.transaction(APP.storeName).objectStore(APP.storeName).get(state.currentRoom.chatId);
            q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
          })};
        $&
        const isAiProviderReady=()=>true,notifyTidyResult=()=>{},ensureAutoLorePack=async()=>{
          if(t.mode==='lateBusy'&&!t.generated){
            t.generated=true;t.generationGates.set(apiChatIdOf(room),{startedAt:Date.now()});
          }
        },
          saveMemoryCheckpoint=async()=>{if(t.mode==='late'&&t.calls.length===1)t.edit()};
      `)
      .replace('async function callTidyBatch(room,p,cfg,system,req,options={}){', `$&
        const callAiProvider=async()=>{
          if(t.mode==='mixedHistory')t.edit();
          if(t.mode==='mixed'){
            if(t.calls.length===1){t.calls.push({code:503});throw Error('HTTP 503')}
            t.edit();
          }
          if(t.mode==='repeat'||['drift','partialFail'].includes(t.mode)&&!t.calls.length)t.edit();
          t.calls.push({size:[p.memory?p.mem.length:0,p.observe?p.obs.length:0],time:Date.now(),
            updated:JSON.stringify(req.db).includes('사용자가 수정한 새 상태')});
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

    const start=await p.evaluate(async ({rid,mode,changed})=>{
      const r=rp.state.currentRoom,t=retryTest;
      t.edit=()=>{r.slots.find(x=>x.id==='currentState').content='사용자가 수정한 새 상태 '+t.calls.length};
      t.rows=Array.from({length:11},(_,i)=>[
        {chatId:rid,_id:'u'+(i+1),role:'user',content:'독서 모임 '+(i+1)+'회에 참가했다.'},
        {chatId:rid,_id:'a'+(i+1),role:'assistant',content:'책을 읽었다.'}]).flat();
      await t.saveRoom(r);
      const fresh=['drift','repeat','late','normal','mixed','mixedHistory'].includes(mode);
      const u=r.unified={version:t.VERSION,settings:{enabled:mode!=='off',memoryEnabled:mode!=='laneOff',observeEnabled:true,memoryEvery:10,observeEvery:5},
        memoryCursor:'',observeCursor:'a7',lastError:fresh?'':changed,lastErrorCode:'',failedKind:fresh?'':'memory',
        retry:fresh?null:{policy:2,at:0,count:1,kind:'transport',after:Date.now()+900000,sourceKey:'old'}};
      if(mode==='lateBusy'||mode==='claimBusy')u.retry.at=Date.now()-1;
      if(mode==='partialFail')Object.assign(u,{failedKind:'observe',lastError:'인용 오류',lastErrorCode:'WISH_PARTIAL_VALIDATION',
        retry:null,observeCursor:'',partialFailure:{kind:'observe',message:'인용 오류',code:'WISH_PARTIAL_VALIDATION'}});
      if(mode==='paused')u.userPaused=true;
      if(mode==='manual'){
        t.saveAiSettings({provider:'manual'});
        if(!t.isManualAiProvider())throw Error('manual provider not selected');
      }
      if(mode==='delta')u.lastError='변경분 요청 이후 기준 자료 또는 설정이 바뀌었습니다.';
      if(mode==='network'){
        u.lastError='네트워크 오류';u.retry.at=Date.now()+45000;
      }
      if(mode==='partial')u.partialFailure={kind:'memory',message:'원문 확인 필요'};
      if(mode==='draft')u.draft={id:'other',rev:2,phase:'review',remaining:{memory:10,observe:0}};
      if(mode==='quote')Object.assign(u,{lastErrorCode:'WISH_REVIEW_PROVIDER_OUTPUT',lastError:'원문 인용 오류'});
      if(mode==='correct')Object.assign(u,{lastErrorCode:'WISH_CORRECTION_PENDING',lastError:'교정 확인 중'});
      if(mode==='people'){u.observeCursor='a5';u.memoryCursor='a7';u.failedKind='observe'}
      if(mode==='busy')t.generationGates.set(rid,{startedAt:Date.now()});
      if(mode==='abort'||mode==='claimBusy'){
        const put=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(value,...args){
          if(value?.chatId===r.chatId&&value.unified?.lastError===changed&&value.unified?.retry?.count===2){
            if(mode==='abort'){t.aborted=true;this.transaction.abort();return;}
            if(!t.generated){t.generated=true;t.generationGates.set(rid,{startedAt:Date.now()})}
          }
          return put.call(this,value,...args);
        };
      }
      t.mode=mode;
      await t.saveRoom(r);
      t.updateCounts(r,t.stableFrame([...t.rows].reverse()));t.paint();
      const now=Date.now();
      if(fresh||['lateBusy','claimBusy','partialFail'].includes(mode))await rp.U3.run(r);
      else if(mode!=='busy')t.wake(r,'visible');
      return now;
    },{rid:R,mode,changed});
    const snapshot=()=>p.evaluate(async()=>{
      const t=retryTest,r=rp.state.currentRoom,u=t.view(r),s=await t.stored();
      return {db:s.unified,live:u.error,at:u.retryAt,scheduled:t.timers.has(r.chatId),calls:t.calls,writes:t.writes,
        status:u.retryStatus,value:s.slots.find(x=>x.id==='currentState').content};
    });
    const signal=()=>p.evaluate(()=>{
      const t=retryTest,r=rp.state.currentRoom;
      for(const reason of ['online','visible','history','settings'])t.wake(r,reason,'newKey');
    });
    const button=p.locator('#wish-rp-root .m3-home-auto [data-act=unifiedRetry]');
    if(mode==='busy'){
      await button.tap({timeout:4000});await button.tap({timeout:4000});
      await p.waitForTimeout(350);
      const waiting=await snapshot();
      assert.equal(waiting.calls.length,0);
      assert.ok(waiting.scheduled,'busy tap was lost');
      await p.evaluate(rid=>retryTest.generationGates.delete(rid),R);
    }
    await signal();
    const before=await snapshot();
    if(mode==='mixed'||mode==='mixedHistory'){
      const expire=()=>p.evaluate(async()=>{
        const r=rp.state.currentRoom;
        if(r.unified.retry?.at)r.unified.retry.at=Date.now()-1;
        await rp.U3.run(r);
      });
      await expire();
      const transport=await snapshot();
      if(mode==='mixed')assert.equal(transport.calls[1].code,503);
      else assert.equal(transport.db.lastErrorCode,'WISH_HISTORY_CHANGED');
      await expire();
      const held=await snapshot();
      assert.equal(held.calls.length,3);
      assert.equal(held.db.retry.at,0);
      assert.equal(transport.db.retry.count,1);
      await signal();await expire();assert.equal((await snapshot()).calls.length,3);
    }else if(mode==='lateBusy'||mode==='claimBusy'){
      if(mode==='claimBusy')await p.evaluate(async()=>{rp.state.currentRoom.unified=(await retryTest.stored()).unified});
      assert.equal(before.calls.length,0);assert.equal(before.db.retry.count,1);
      await p.evaluate(rid=>retryTest.generationGates.delete(rid),R);
      await p.waitForFunction(()=>retryTest.idle&&retryTest.calls.length===1,null,{timeout:8000});
      assert.equal((await snapshot()).db.memoryCursor,'u10');
    }else if(mode==='partialFail'){
      assert.equal(before.db.partialFailure?.kind,'observe');
      assert.deepEqual(before.calls.map(c=>c.size),[[10,0]]);
      assert.equal(before.db.observeCursor,'');assert.equal(before.live,'인용 오류');
    }else if(mode==='network'){
      assert.ok(before.scheduled);assert.ok(before.at-start>30000);assert.equal(before.calls.length,0);
    }else if(['manual','paused','off','laneOff','partial','draft','quote','correct'].includes(mode)){
      assert.equal(before.scheduled,false);assert.equal(before.calls.length,0);
      assert.equal(before.live,before.db.lastError);assert.ok(before.live);
    }else if(mode!=='normal'){
      assert.ok(before.scheduled,'no automatic retry for '+mode);
      if(mode!=='busy')assert.ok(before.at>=start+5000,'missing 5s delay');
      if(mode==='abort'){
        await p.waitForFunction(()=>retryTest.aborted&&retryTest.idle,null,{timeout:9000});
        await signal();
        const failed=await snapshot();
        assert.equal(failed.db.lastError,changed);assert.equal(failed.db.memoryCursor,'');
        assert.equal(failed.calls.length,0);assert.equal(failed.scheduled,false);
      }else if(mode==='switch'){
        await p.evaluate(()=>{rp.state.currentRoom=null;rp.state.routeEpoch++});
        await p.waitForTimeout(5400);
        assert.equal(await p.evaluate(()=>retryTest.calls.length),0);
      }else{
        const expected=['late','drift','repeat'].includes(mode)?2:1;
        await p.waitForFunction(n=>retryTest.idle&&retryTest.calls.length>=n,expected,{timeout:11500});
        const end=await snapshot();
        assert.equal(end.calls.length,expected);assert.equal(end.writes,0);
        assert.deepEqual(end.calls.at(-1).size,mode==='people'?[0,5]:[10,0]);
        if(mode!=='busy')assert.ok(end.calls.at(-1).time-(expected===2?end.calls[0].time:start)>=4950);
        if(expected===2)assert.ok(end.calls[1].updated);
        if(mode==='repeat'){
          assert.ok(end.db.lastError);assert.equal(end.db.retry.at,0);
          assert.equal(end.db.memoryCursor,'');assert.equal(end.value,'사용자가 수정한 새 상태 1');
          assert.match(end.status,/중단|멈췄/);
          await p.evaluate(async()=>{rp.state.currentRoom.unified=(await retryTest.stored()).unified});
          await signal();await p.evaluate(()=>rp.U3.run(rp.state.currentRoom));
          await p.waitForTimeout(5300);
          assert.equal((await snapshot()).calls.length,2);
          assert.equal((await snapshot()).scheduled,false);
          await p.evaluate(()=>{retryTest.mode='fixed'});
          await button.tap({timeout:4000});
          await p.waitForFunction(()=>retryTest.idle&&retryTest.calls.length===3,null,{timeout:6000});
          const fixed=await snapshot();
          assert.equal(fixed.db.lastError,'');assert.equal(fixed.db.memoryCursor,'u10');
        }else{
          assert.equal(end.live,'');assert.equal(end.db.lastError,'');assert.equal(end.db.retry,null);
          assert.equal(end.db[mode==='people'?'observeCursor':'memoryCursor'],'u10');
        }
      }
    }else{assert.equal(before.live,'');assert.equal(before.calls.length,1)}
    assert.equal(before.writes,0);assert.deepEqual(p.errors,[]);
    console.log('PASS',mode);
  }finally{await p.close()}
}
(async()=>{
  const b=await browser();
  const cases=process.argv.length>2?process.argv.slice(2):
    ['drift','busy','old','repeat','late','people','switch','paused','off','laneOff','partial','draft','quote','correct','manual','delta','network','abort','lateBusy','partialFail','mixed','mixedHistory','claimBusy','normal'];
  try{
    for(const mode of cases)try{await check(b,mode)}catch(e){console.error('FAIL',mode,e);process.exitCode=1}
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
