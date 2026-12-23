// Run the real final review, packet grouping and projection in an isolated room.
// Mock the provider, source loader and publication boundaries. The race test
// uses the real IndexedDB draft reader, revision check and writer.
const assert = require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
async function check(b){
  const p=await page(b);
  try {
    await run(p,'rp',undefined,s=>s
      .replace("async function resumeDraft(room,reason='resume'){",`$&
        const readDraft=async()=>test.saved,schedule=()=>test.scheduled++,wake=()=>{};
      `)
      .replace('async function persistDraft(room,d){',`$&
        const saveRoom=async()=>{},writeDraft=async(_,record)=>{
          if(test.durable)return test.writeDraft(room,record);
          if(test.storageFail)throw Error('storage');
          record.rev++;test.saved=copy(record);test.onWrite?.();
        };
      `)
      .replace("async function runDraftCycle(room,cog,frame,list,d,force=''){",`
        const test=window.reviewTest={run,runDraftCycle,rawSignature,draftSettingsStamp,checkpointDraftReviewProjection,
          draftId,readDraft,writeDraft,normalizeRoomSlots,saveRoom,
          activeDraftReviewProjection,inventory,draftSummary,resumeDraft,groupDraftReviewPackets};
        $&
        const bridge=()=>({snapshotRaw:async()=>cog,refresh:async()=>{}}),
          fetchAllRoomMessages=async()=>[],stableFrame=()=>frame,sourceStillPresent=()=>!test.edited,
          saveMemoryCheckpoint=async()=>{},assertDraftPublishIdle=()=>{},areaSettle=()=>{},
          updateCounts=()=>{},notifyTidyResult=()=>{},draftRemainingTurns=()=>0,
          renderModalIfIdle=()=>{},visibleLorePacksForRoom=()=>[],
          atomicCommit=async(_,c,p,result)=>{test.published=copy(result);};
      `)
      .replace("async function run(room,force='') {", `$&
        const bridge=()=>({snapshotRaw:async()=>test.cog}),observeFullRoomHistory=async()=>[],
          stableFrame=()=>({messages:[],stable:[]}),withRoomExclusive=(_,fn)=>fn(),readDraft=async()=>test.saved,
          initialize=async()=>{},turns=()=>test.saved.packets.flatMap(p=>p.mem),memoryBranchLanesOk=()=>true,
          renderModalIfIdle=()=>{},updateCounts=()=>{},saveRoom=async()=>{},schedule=()=>{},notify=()=>{};
      `)
      .replace(/async function reviewDraftPacket\([^\n]+\{/, `$&
        const loadAiSettings=()=>({}),isAiProviderReady=()=>true,reviewedInput=async()=>null,
          callAiProvider=async(_,system,prompt)=>{
            test.calls.push(JSON.parse(prompt));
            if(test.onCall)test.onCall();
            const reply=test.replies.shift();
            if(!reply)throw Error('unexpected extra provider request');
            return {text:JSON.stringify(reply)};
          };
      `));
    const results=await p.evaluate(async()=>{
      const t=window.reviewTest,clone=structuredClone,done=[];
      // A persisted room with a saved draft is past the first-message guard.
      const room=rp.state.currentRoom;
      await t.saveRoom(room);
      const check=(ok,msg)=>{if(!ok)throw Error(msg);done.push(msg)};
      const rejects=async(fn,code)=>{
        try{await fn()}catch(e){if(e.code===code||e.message===code){done.push(code);return}throw e}
        throw Error('expected '+code);
      };
      const example='초록 수첩의 주인을 아직 누구도 확인하지 못했다.';
      const cog={actors:[],facts:[],state:{catalog:{actors:[],facts:[]},knowledge:{}},rev:1};
      const pass={status:'pass',issues:[]};
      const uncertain={kind:'uncertain',ref:'',message:'위치 미확인',source_turn_key:'',source_quote:''};
      const issue=(change={})=>({...uncertain,candidate_quote:'',action:'qualify',memory_note:'미확인 임시 판정',...change});
      const blocked=(...issues)=>({status:'blocked',issues});
      const slot=(r,id='currentState')=>r.slots.find(x=>x.id===id);
      const sig=d=>t.rawSignature(d.room,d.cog,d.packs);
      const oldHold=(d,issues=[uncertain])=>{d.reviewHold={version:1,index:0,packetKey:JSON.stringify(d.packets[0]),candidateSignature:sig(d),issues};return d};
      const fresh=(replies=[])=>{
        Object.assign(t,{calls:[],replies,cog,onCall:null,onWrite:null,storageFail:false,edited:false,saved:null,published:null,scheduled:0});
        room.unified={settings:{enabled:true,memoryEnabled:true,observeEnabled:true},memoryCursor:'',observeCursor:''};
        room.slots=[{id:'currentState',content:'## 1. 기록\n기존 기록\n\n## 2. 물건\n기존 물건'},{id:'logSummary',content:'이전 날짜 원문'},{id:'extra-default',group:'extra',enabled:false}];
        room.threads=[];room.relationships=[];room.activeLorePackIds=[];
        t.normalizeRoomSlots(room);
        const baseRoom=JSON.parse(JSON.stringify(room)),next=clone(baseRoom);
        slot(next).content='## 1. 기록\n'+example+'\n\n## 2. 물건\n확인한 내용';
        const mem=[{key:'t1',assistantId:'a1',userText:'도서관에서 보자.',assistantText:'좋아.'}];
        next.unified.memoryCursor='a1';
        return {id:'draft',chatId:room.chatId,rev:1,phase:'review',createdAt:1000,settingsStamp:t.draftSettingsStamp(),
          baseRoom,baseCog:clone(cog),basePacks:[],room:next,cog:clone(cog),packs:[],changedPackIds:[],
          memoryChanged:true,goals:{memory:{messageId:'a1'}},total:{memory:1,observe:0},sourceManifest:[],
          packets:[{memory:true,observe:false,mem,obs:[]}],reviewIndex:0,reviewRulings:[],resolvedRulings:[],
          heldReviewIssues:[uncertain],notices:[]};
      };
      const cycle=(d,force='')=>t.runDraftCycle(room,cog,{messages:[],stable:[]},d.packets.flatMap(p=>p.mem),d,force);
      let d=oldHold(fresh([pass]));
      Object.assign(room.unified,{lastError:'이전 오류',lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true,userPaused:true});
      t.saved=d;
      await t.resumeDraft(room);
      check(!t.scheduled,'pause respected');
      room.unified.userPaused=false;
      await t.resumeDraft(room);
      check(t.scheduled===1,'old hold scheduled without forcing');
      await t.run(room);
      check(t.published&&t.calls.length===1&&!t.saved.reviewHold,'old hold can pass automatic run');
      check(t.calls[0].prior_decision.locate_issues[0].reason_hint===uncertain.message,'legacy hold supplies a bounded location hint');
      d=oldHold(fresh([pass]));t.saved=d;
      Object.assign(room.unified,{lastError:'이전 오류',lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true,draft:t.draftSummary(d)});
      await t.run(room,'retry');
      check(t.published&&t.calls.length===1&&!t.saved.reviewHold,'old hold can pass the manual retry entry point');
      d=oldHold(fresh([pass]));d.chatId='other';
      await rejects(()=>cycle(d,'retry'),'WISH_DRAFT_CHANGED');
      check(!t.calls.length&&!t.published,'a different room cannot spend or publish');
      d=oldHold(fresh([pass]));
      Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
      try{await cycle(d)}finally{delete navigator.onLine;}
      check(!t.saved&&!t.calls.length&&!t.published,'offline draft remains unspent');
      d=fresh([blocked(issue({candidate_quote:example})),pass]);
      await cycle(d);
      check(t.calls.length===2&&t.published&&!t.calls[1].prior_decision.locate_issues,'exact source-less quote recovered locally');
      check(slot(t.published.room).content.includes('기존 기록')&&slot(t.published.room).content.includes('확인한 내용'),'only invalid section restored');
      check(slot(t.published.draftReviewExclusionArchive.candidate.room).content.includes(example),'original candidate archived');
      check(!t.published.room.unified.reviewRulings?.length,'no unverified ruling');
      d=oldHold(fresh([blocked(issue({kind:'current_state',ref:'state_0'})),pass]));
      await cycle(d,'retry');
      check(t.calls[0].prior_decision.locate_issues&&t.calls.length===2&&slot(t.published.room).content.includes('기존 기록'),'changed issue identity recovered');
      d=oldHold(fresh([pass]),[{...uncertain,kind:'current_state',ref:'state_0'}]);
      await cycle(d,'retry');
      check(t.calls.length===1&&t.published.draftReviewExclusionArchive,'known target skips location request');
      d=fresh([blocked(issue({candidate_quote:example})),blocked(issue({candidate_quote:example}))]);
      slot(d.room).content+=' '+example;
      await rejects(()=>cycle(d),'WISH_DRAFT_REVIEW_HELD');
      check(t.calls.length===2&&t.saved.reviewHold.attempted&&!t.published,'ambiguous duplicate preserved, bounded retry');
      await rejects(()=>cycle(clone(t.saved)),'WISH_DRAFT_REVIEW_HELD');
      check(t.calls.length===2&&!t.published,'no repeated provider charge after reload');
      const wrong=clone(t.saved);wrong.packets[0].mem[0].userText='수정';
      await rejects(()=>cycle(wrong,'retry'),'WISH_DRAFT_CHANGED');
      t.replies.push(pass);await cycle(clone(t.saved),'retry');
      check(t.calls.length===3&&t.published,'explicit retry still usable');
      d=fresh([blocked(issue()),pass]);await cycle(d);
      check(t.calls.length===2&&t.published,'new hold rechecks in the same run');
      d=oldHold(fresh([pass]));t.edited=true;
      await rejects(()=>cycle(d),'WISH_DRAFT_CHANGED');
      check(!t.calls.length&&!t.published,'source edit stops before provider');
      d=oldHold(fresh([pass]));t.storageFail=true;
      await rejects(()=>cycle(d),'storage');
      check(!t.calls.length&&!t.published,'save failure stops before provider');
      d=oldHold(fresh([pass]));t.onCall=()=>{t.edited=true;};
      await rejects(()=>cycle(d),'WISH_DRAFT_CHANGED');
      check(!t.published,'late source edit prevents promotion');
      d=fresh();
      slot(d.room).content='## 1. 기록\n저장된 기록\n\n## 2. 삽입\n새 내용\n\n## 3. 물건\n확인한 내용';
      const middle=t.checkpointDraftReviewProjection(d,[{kind:'current_state',ref:'state_1'}]);
      check(t.activeDraftReviewProjection(middle).room.slots[0].content===slot(d.baseRoom).content,'middle insertion preserves ordinal identities');
      middle.reviewProjection.to='bad';
      await rejects(()=>t.activeDraftReviewProjection(middle),'WISH_DRAFT_CHANGED');
      check(!t.checkpointDraftReviewProjection(d,[{kind:'current_state',ref:'state_999'}]),'invalid target cannot replace the field');
      d=oldHold(fresh([blocked(issue({kind:'current_state',action:'repair',ref:'state_0'}))]));
      slot(d.room).content=slot(d.room).content.replace(example,'기존 기록');
      d.reviewHold.candidateSignature=sig(d);
      await cycle(d);
      check(t.published&&!t.published.room.unified.reviewRulings?.length,'unchanged record cannot acquire a source-less repair note');
      d=fresh();
      slot(d.room,'logSummary').content='[날짜 미상｜만남]\n처음 만났다.\n\n[날짜 미상｜귀가]\n귀가했다.';
      d.baseRoom.autoLogPinnedKeys=['saved'];d.room.autoLogPinnedKeys=['new'];
      delete d.baseRoom.manualLogSelectedKeys;
      d.room.manualLogSelectedKeys=['new'];d.baseRoom.autoLogExcludedKeys=['previous'];
      const log=t.checkpointDraftReviewProjection(d,[{kind:'event',ref:'event_0'}]);
      const projected=t.activeDraftReviewProjection(log).room;
      check(slot(projected,'logSummary').content==='이전 날짜 원문'&&projected.autoLogPinnedKeys[0]==='saved'&&
        projected.autoLogExcludedKeys[0]==='previous'&&!projected.manualLogSelectedKeys,'restoring dates also restores all selections');
      d=oldHold(fresh([{status:'blocked',issues:[]}]));
      await rejects(()=>cycle(d),'WISH_REVIEW_PROVIDER_OUTPUT');
      check(t.calls.length===1&&t.saved.reviewHold.attempted&&!t.published,'invalid location reply cannot trigger a second call');
      d=oldHold(fresh([blocked(issue({kind:'current_state',ref:'state_1',candidate_quote:example}))]));
      await rejects(()=>cycle(d),'WISH_DRAFT_REVIEW_HELD');
      check(!t.published&&!t.saved.reviewProjection,'contradictory ID and quote cannot remove the wrong section');
      d=oldHold(fresh([blocked(issue({candidate_quote:example})),pass]));
      d.packets.push({memory:true,observe:false,mem:[{key:'t2',assistantId:'a2',userText:'만났어?',assistantText:'아직.'}],obs:[]});
      d.goals.memory.messageId='a2';d.room.unified.memoryCursor='a2';d.total.memory=2;
      slot(d.room).content+=' '+example;d.reviewHold.candidateSignature=sig(d);
      await rejects(()=>cycle(d),'WISH_DRAFT_REVIEW_HELD');
      check(t.saved.reviewHold.count===2&&t.calls.length===1,'a group rechecks together only once');
      const stale=clone(t.saved);stale.packets[1].mem[0].userText='바뀐 원문';
      await rejects(()=>cycle(stale,'retry'),'WISH_DRAFT_CHANGED');
      check(!t.published&&t.calls.length===1,'stale second packet stops before billing');
      d=oldHold(fresh([pass]));
      Object.assign(room.unified,{lastError:'이전 오류',lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true});
      t.saved=d;room.unified.settings.enabled=false;
      await t.resumeDraft(room);
      check(!t.scheduled&&!t.calls.length,'disabled automation never wakes on a hold');
      d=fresh();slot(d.room,'logSummary').content='[날짜 미상｜만남]\n처음 만났다.';
      const only=t.checkpointDraftReviewProjection(d,[{kind:'event',ref:'event_0'}]);
      check(slot(t.activeDraftReviewProjection(only).room,'logSummary').content==='이전 날짜 원문','one event cannot erase a raw prior log');
      check(!t.checkpointDraftReviewProjection(d,[{kind:'event',ref:'event_00'}]),'malformed event ID blocked');
      d=oldHold(fresh([pass]));t.onWrite=()=>{room.unified.userPaused=true;};
      await cycle(d);
      check(!t.calls.length&&!t.saved.reviewHold.attempted&&!t.published,'pause before request retains the attempt');
      d=oldHold(fresh([pass]));t.onCall=()=>{room.unified.userPaused=true;};
      await cycle(d);
      check(t.calls.length===1&&!t.published&&t.saved.reviewIndex===1,'pause after request retains paid work');
      room.unified.userPaused=false;await cycle(t.saved,'retry');
      check(t.published&&t.calls.length===1,'resume after late pause avoids duplicate cost');
      // Model two tabs that read the same revision before either has written.
      d=oldHold(fresh([pass]));d.id=t.draftId(room);d.rev=0;t.durable=true;
      await t.writeDraft(room,d);
      const [tabA,tabB]=await Promise.all([t.readDraft(room),t.readDraft(room)]);
      const races=await Promise.allSettled([cycle(tabA,'retry'),cycle(tabB,'retry')]);
      check(races.filter(r=>r.status==='fulfilled').length===1&&races.some(r=>r.status==='rejected'&&r.reason.message.includes('다른 탭')),'stale concurrent draft rejected by IndexedDB '+JSON.stringify(races.map(r=>[r.status,r.reason?.message]))+' calls '+t.calls.length);
      const saved=await t.readDraft(room);
      check(t.calls.length===1&&!saved.reviewHold&&saved.reviewIndex===1&&t.published,'only one tab checks and reaches publication');
      await t.writeDraft(room,saved,true);t.durable=false;
      return done;
    });
    assert.ok(results.length>=48);
    console.log('PASS',results.length,results);
    assert.deepEqual(p.errors,[]);
  }finally{await p.close()}
}
(async()=>{const b=await browser();try{await check(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
