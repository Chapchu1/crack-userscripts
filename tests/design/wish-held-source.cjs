// Offline integration: real run, request parsing, live staging, source guards,
// IndexedDB transaction, restart and cursor handling. No provider or site calls.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
async function check(b,mode){
  const p=await page(b);
  try{
    await run(p,'rp',undefined,s=>s
      .replace("function schedule(room,delay=900,force='',carry=null) {","$& if(window.holdTest){window.holdTest.scheduled.push({delay,force});return;}")
      .replace("async function run(room,force='') {",`
        const test=window.holdTest={scheduled:[],canResumeReviewLocation,run,readDraft,writeDraft,persistDraft,saveRoom,draftId,rawSignature,stableFrame,turns,groupDraftReviewPackets,
          draftSettingsStamp,sourceManifestOf,createDraft,copy,bridge,getRuntimeRecord,VERSION,apiChatIdOf,visibleLorePacksForRoom,resumeDraft,
          getRoom:async id=>new Promise((ok,fail)=>{const q=state.db.transaction(APP.storeName).objectStore(APP.storeName).get(id);q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);})};
        $&
        const isAiProviderReady=()=>true,observeFullRoomHistory=async()=>test.history,ensureAutoLorePack=async()=>{},
          notify=()=>{},saveMemoryCheckpoint=async()=>{},notifyTidyResult=()=>{};
      `)
      .replace('if(staged.draftRecord)tx.objectStore(APP.runtimeStoreName).delete(staged.draftRecord.id);',
        '$& if(staged.heldSourceArchive&&window.holdTest.abort){tx.abort();return;}')
      .replace('async function recheckCleanupSource(room,frame,list,p,mutationMark,full=false) {',`$&
        const fetchAllRoomMessages=async()=>test.history;
      `)
      .replace("async function runDraftCycle(room,cog,frame,list,d,force=''){",`$&
        const fetchAllRoomMessages=async()=>test.history;
      `)
      .replace('async function callTidyBatch(room,p,cfg,system,req,options={}){',`$&
        const callAiProvider=async()=>{
          test.calls.push({mem:p.mem.map(x=>x.key),obs:p.obs.map(x=>x.key),leak:req.prompt.includes('보류된잘못된내용')});
          if(test.onCall)test.onCall();
          const out={schema_version:'1'};
          if(p.memory){
            const title='정리 '+p.mem[0].key,body=p.mem[0].userText;
            out.memory={events:{updates:[],additions:[],invalidated:[]},state:req.stateDelta?
              {base_token:req.stateDeltaToken,updates:[],additions:[{ref:'NEW_STATE_1',title,body,evidence:body}],retired:[]}:
              {sections:[...req.db.stateSections.map(({id:ref,title,body})=>({ref,title,body})),{ref:'NEW_STATE_1',title,body}],retired:[]},
              references:{upsert:[]},threads:{upsert:[],close:[]},timeline:{upsert:[]}};
          }
          if(p.observe)out.observe={people_upsert:[],facts_upsert:[],speech_upsert:[],concealment_changes:[],relationship_upsert:[]};
          return {text:JSON.stringify(out)};
        };
      `)
      .replace(/async function reviewDraftPacket\([^\n]+\{/, `$&
        const isAiProviderReady=()=>true,callAiProvider=async()=>{
          test.reviews++;
          return {text:JSON.stringify({status:'blocked',issues:[test.block]})};
        };
      `));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const result=await p.evaluate(async mode=>{
      const t=holdTest,room=rp.state.currentRoom,offset=mode==='offset';
      const ok=(cond,label)=>{if(!cond)throw Error(label+' / '+String(room.unified?.lastError||'')+' / '+JSON.stringify({
        calls:t.calls,timers:t.scheduled,same:room===rp.state.currentRoom,ready:t.canResumeReviewLocation(room),
        code:room.unified?.lastErrorCode,cursor:room.unified?.memoryCursor,review:t.reviews}));};
      const slot=r=>r.slots.find(s=>s.id==='currentState');
      t.calls=[];t.reviews=0;
      t.history=Array.from({length:21},(_,i)=>[
        {_id:'u'+(i+1),role:'user',content:'독서 모임 '+(i+1)+'회에 참가했다.'},
        {_id:'a'+(i+1),role:'assistant',content:'의자에 앉아 책을 읽었다.'}
      ]).flat();
      t.block={kind:'uncertain',ref:'',message:'이전 판정에서 위치를 찾지 못함',source_quote:'',source_turn_key:'',
        memory_note:'검증되지 않은 주석',candidate_quote:'',action:'qualify'};
      await t.saveRoom(room);
      const cfg={enabled:true,memoryEnabled:true,observeEnabled:true,memoryEvery:10,observeEvery:5};
      room.unified={version:t.VERSION,settings:cfg,memoryCursor:'',observeCursor:offset?'a5':''};
      slot(room).content='## 1. 출발\n도서관에 간다.';
      await t.saveRoom(room);
      const frame=t.stableFrame([...t.history.slice(0,22)].reverse()),rows=t.turns(frame);
      ok(rows.length===10,'fixture rows '+rows.length);
      const cog=await t.bridge().snapshotRaw(t.apiChatIdOf(room));
      const packet={memory:true,observe:true,mem:rows,obs:offset?rows.slice(5):rows.slice(0,5)};
      const packs=t.visibleLorePacksForRoom(room).filter(p=>(room.activeLorePackIds||[]).includes(p.scopeId));
      const d=t.createDraft(room,cog,packs,frame,{plan:packet,targets:{memory:'u10',observe:offset?'u10':'u5'}});
      d.packets=[packet];d.phase='review';d.memoryChanged=true;d.observeChanged=true;
      d.room.unified.memoryCursor='u10';d.room.unified.observeCursor=offset?'u10':'u5';
      slot(d.room).content='## 1. 출발\n보류된잘못된내용';
      d.reviewHold={version:3,index:0,attempted:true,count:1,issues:[{kind:'uncertain',ref:'',message:'대상 불명',unlocated:true}],
        candidateSignature:t.rawSignature(d.room,d.cog,d.packs),packetKey:JSON.stringify(t.groupDraftReviewPackets(d.packets,0).packet)};
      if(mode==='new')d.reviewHold.attempted=false;
      if(mode==='offset')d.total.memory=20;
      await t.persistDraft(room,d);
      // Prior .148 stored no resume flag for an exhausted v3 hold.
      delete room.unified.draft.locate;
      delete room.unified.draft.sourceRetry;
      Object.assign(room.unified,{lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true,lastError:'보류 항목 1건'});
      await t.saveRoom(room);
      t.scheduled=[];
      const auto=mode!=='manual';
      if(auto){
        ok(await t.resumeDraft(room)&&t.scheduled.some(s=>s.delay===100&&!s.force),'old .148 must wake automatically');
      }
      if(mode==='abort')t.abort=true;
      if(mode==='insert')t.history.splice(4,0,{_id:'ux',role:'user',content:'삽입'},{_id:'ax',role:'assistant',content:'답변'});
      if(mode==='fail')t.onCall=()=>{throw new Error('simulated provider failure')};
      if(mode==='edit')t.onCall=()=>{t.history[3]={...t.history[3],content:'변경된 답변'};};
      if(mode==='lateInsert')t.onCall=()=>{t.history.splice(4,0,{_id:'ux',role:'user',content:'삽입'},{_id:'ax',role:'assistant',content:'답변'});};
      const runOnce=async()=>{
        const since=t.scheduled.length;
        await t.run(room,auto?'':'retry');
        // Simulate the scheduler when the host was busy during startup.
        if(auto&&!t.calls.length&&t.scheduled.slice(since).some(x=>x.delay===3000&&!x.force)){
          await new Promise(resolve=>setTimeout(resolve,3000));await t.run(room);
        }
      };
      if(mode==='manual')await Promise.all([runOnce(),runOnce()]);
      else await runOnce();
      if(['abort','insert'].includes(mode)){
        const saved=await t.getRoom(room.chatId);
        ok(!t.calls.length&&!!saved.unified.lastError&&!!(await t.readDraft(room))?.reviewHold&&
          !saved.unified.heldReplay&&!saved.unified.memoryCursor,'failed handoff preserves active draft');
        return;
      }
      if(['fail','edit','lateInsert'].includes(mode)){
        const saved=await t.getRoom(room.chatId);
        ok(!saved.unified.memoryCursor&&!saved.unified.observeCursor&&
          !slot(saved).content.includes('1회에')&&t.calls.length===1,'failed extraction never advances');
        if(mode!=='fail'){
          ok(!saved.unified.heldReplay&&!saved.unified.catchup&&saved.unified.lastErrorCode==='WISH_HISTORY_CHANGED','stale recovery released');
          return;
        }
        ok(saved.unified.heldReplay,'transient failure keeps recovery marker');
        ok(saved.unified.lastError.includes('simulated provider failure'),'actual failure stored');
        t.onCall=null;t.calls=[];
        await t.run(room,'retry');
      }
      ok(t.reviews===(mode==='new'?1:0)&&t.calls.length===1,'must start fresh without repeating failed review '+t.reviews);
      const first=await t.getRoom(room.chatId);
      ok(first.unified.memoryCursor==='u5'&&first.unified.observeCursor===(offset?'a5':'u5'),'only first confirmed chunk');
      ok(!first.unified.draft&&!await t.readDraft(room),'old candidate is no longer blocking');
      const archive=await t.getRuntimeRecord(first.unified.heldReplay.id);
      ok(slot(archive.draft.room).content.includes('보류된잘못된내용')&&archive.draft.reviewHold.issues.length===1,'original hold is recoverable');
      ok(!t.calls[0].leak&&!slot(first).content.includes('보류된잘못된내용')&&slot(first).content.includes('1회에'),'fresh live memory only');
      ok(t.scheduled.some(s=>s.delay>100&&!s.force),'next chunk queued');
      t.scheduled=[];
      room.unified=first.unified; // resume from durable state, not a retained draft object
      if(mode==='auto'){
        room.unified.userPaused=true;
        ok(!await t.resumeDraft(room)&&!t.scheduled.length,'pause during recovery');
        room.unified.userPaused=false;
        room.unified.settings.memoryEnabled=false;
        ok(!await t.resumeDraft(room)&&!t.scheduled.length,'finished lane cannot schedule for disabled lane');
        room.unified.settings.memoryEnabled=true;
      }
      ok(await t.resumeDraft(room)&&t.scheduled.some(s=>s.delay===100&&!s.force),'marker alone resumes after reopen');
      await t.run(room);
      const last=await t.getRoom(room.chatId);
      ok(last.unified.memoryCursor==='u10'&&last.unified.observeCursor===(offset?'u10':'u5')&&!last.unified.heldReplay,'independent original goals');
      ok(!last.unified.lastError&&!last.unified.catchup&&slot(last).content.includes('6회에'),'second verified chunk saved');
      ok(t.calls.length===2&&t.calls[1].obs.join()===(offset?'u6,u7,u8,u9,u10':'')&&t.calls[1].mem.join()==='u6,u7,u8,u9,u10','no newer turns and no repeat');
      if(offset){
        ok(t.scheduled.some(s=>s.delay===1200&&!s.force),'later turns queued after original 10/5');
        await t.run(room);
        const caught=await t.getRoom(room.chatId);
        const later='u11,u12,u13,u14,u15,u16,u17,u18,u19,u20';
        ok(caught.unified.memoryCursor==='u20'&&caught.unified.observeCursor==='u20'&&!caught.unified.lastError&&
          t.calls.length===3&&t.calls[2].mem.join()===later&&t.calls[2].obs.join()===later,'next 10 saved, unconfirmed turn excluded');
      }
      return t.calls;
    },mode);
    console.log('PASS held 10/5',mode,JSON.stringify(result||[]));
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const mode of (process.env.HOLD_CASE||"auto manual fail abort insert edit lateInsert offset new").split(" "))await check(b,mode)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
