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
        const test=window.reviewTest={WLOG,recoverReviewCitation,run,runDraftCycle,rawSignature,draftSettingsStamp,checkpointDraftReviewProjection,
          draftId,readDraft,writeDraft,normalizeRoomSlots,saveRoom,
          activeDraftReviewProjection,inventory,draftSummary,resumeDraft,groupDraftReviewPackets};
        $&
        const bridge=()=>({snapshotRaw:async()=>cog,refresh:async()=>{}}),
          fetchAllRoomMessages=async()=>[],stableFrame=()=>frame,turnKeys=()=>list,sourceStillPresent=()=>!test.edited,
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
          callAiProvider=async(_,system,prompt,options)=>{
            test.kinds=options.responseJsonSchema.properties.issues.items.properties.kind.enum;
            test.labels.push(options.progressLabel||options.operationLabel);
            test.keys.push(options.operationLabel);
            test.guides.push(system);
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
        Object.assign(t,{calls:[],guides:[],labels:[],keys:[],replies,cog,onCall:null,onWrite:null,storageFail:false,edited:false,saved:null,published:null,scheduled:0});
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
      const cycle=(d,force='')=>t.runDraftCycle(room,cog,{messages:[],stable:[]},d.packets.flatMap(p=>p.memory?p.mem:p.obs),d,force);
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
      // v0.5.146/147 persisted an exhausted version 2 hold after the second
      // location check. Reuse the real grouped key, including all source rows.
      const legacy=(d,issues=[uncertain,{...uncertain,message:'두 번째 위치 미확인'}])=>{
        const g=t.groupDraftReviewPackets(d.packets,0);
        d.reviewHold={version:2,index:0,count:g.count,attempted:true,candidateSignature:sig(d),packetKey:JSON.stringify(g.packet),issues};
        t.saved=d;
        Object.assign(room.unified,{draft:t.draftSummary(d),lastError:'추가 확인 후에도 2건의 위치가 불분명',lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true});
        return d;
      };
      const current=ref=>({...uncertain,kind:'current_state',ref});
      d=legacy(fresh([pass]),[current('state_0'),current('state_1')]);
      slot(d.room).content=slot(d.room).content.replace(example,'기존 기록');
      d.reviewHold.candidateSignature=sig(d);
      await t.resumeDraft(room);
      check(t.scheduled===1,'exhausted legacy hold is eligible for the new strategy');
      await t.run(room);
      check(t.calls.length===1&&t.published?.draftReviewExclusionArchive?.projection.targets.length===1&&
        slot(t.published.room).content===slot(d.baseRoom).content,'unchanged entry no longer blocks another exact target');
      d=legacy(fresh([blocked(issue({kind:'current_state',ref:'@2'})),pass]));
      await t.run(room,'retry');
      check(t.calls.length===2&&t.calls[0].prior_decision.locate_issues.length===0&&
        slot(t.published.room).content.includes(example)&&!slot(t.published.room).content.includes('확인한 내용'),
        'retry reads actual row number independently of old hints and checks restored draft');
      check(!t.published.room.unified.reviewRulings?.length,'no unverified notes after numbered recovery');
      d=legacy(fresh([blocked(issue(),issue({message:'두 번째 미상'}))]));
      await rejects(()=>cycle(d),'WISH_DRAFT_REVIEW_HELD');
      check(t.saved.reviewHold.version===3&&t.saved.reviewHold.attempted&&!t.draftSummary(t.saved).locate&&!t.published,
        'spent migration is durable when even the independent check cannot locate two issues');
      await rejects(()=>cycle(clone(t.saved)),'WISH_DRAFT_REVIEW_HELD');
      check(t.calls.length===1,'no second charge on re-entry');
      d=legacy(fresh([blocked(issue({kind:'promise',ref:'missing'}))]));
      await rejects(()=>cycle(d),'WISH_DRAFT_REVIEW_HELD');
      check(!t.published,'unknown ID never passes as unchanged');
      d=legacy(fresh([pass]));
      d.packets[0].mem[0].userText='변경된 원문';
      await rejects(()=>cycle(d,'retry'),'WISH_DRAFT_CHANGED');
      check(!t.published&&!t.calls.length,'stale prior version stays guarded');
      const tenFive=(replies,split=true,held=true)=>{
        const d=fresh(replies);
        const rows=Array.from({length:10},(_,i)=>({key:'t'+(i+1),assistantId:'a'+(i+1),userText:'오늘 '+i,assistantText:'확인 '+i}));
        const a={memory:true,observe:true,mem:split?rows.slice(0,5):rows,obs:rows.slice(0,5)};
        d.packets=split?[a,{memory:true,observe:false,mem:rows.slice(5),obs:[]}]:[a];
        d.observeChanged=true;d.goals={memory:{messageId:'a10'},observe:{messageId:'a5'}};
        d.room.unified.memoryCursor='a10';d.room.unified.observeCursor='a5';
        d.total={memory:10,observe:5};
        return held?legacy(d):d;
      };
      // Unusable target IDs can change on every reply. No candidate was
      // repaired, so the next check must locate rows, even on a saved draft.
      for(const kind of ['uncertain','knowledge','event']){
        const miss=ref=>blocked(issue({kind,ref,action:'repair'}));
        d=tenFive([miss('unknown_1'),pass],false,false);
        d.heldReviewIssues=[];
        await cycle(d);
        if(!t.published)await cycle(clone(t.saved));
        check(t.calls.length===2&&t.calls[1].prior_decision?.locate_issues?.[0]?.ref==='unknown_1'&&
          t.calls[1].final_candidate.current_state[0].review_ref==='@1'&&t.published,
          kind+' switches to indexed review instead of another unnumbered request');
        check(t.labels[0]==='기억 일관성 최종 검토 · 1/1'&&t.labels[1]==='기억 위치 다시 확인 · 1/1'&&
          t.keys.every(label=>label==='기억 일관성 최종 검토 · 1/1'),
          kind+' distinguishes final review from location in the provider status');
        d=tenFive([miss('unknown_2'),miss('unknown_3')],false,false);
        d.heldReviewIssues=[{...uncertain,kind,ref:'unknown_1'}];
        await rejects(async()=>{
          await cycle(d);
          if(!t.published)await cycle(clone(t.saved));
        },'WISH_DRAFT_REVIEW_HELD');
        await rejects(()=>cycle(clone(t.saved)),'WISH_DRAFT_REVIEW_HELD');
        check(!t.published&&t.saved.reviewIndex===0&&t.saved.reviewHold.attempted&&t.calls.length===2&&
          !room.unified.memoryCursor&&sig(t.saved)===sig(d),kind+' repeated misses keep existing memory and candidate without another request');
      }
      // An old location hint must not open a disabled or absent thread lane.
      for(const [memory,threads] of [[false,true],[true,false],[true,true]]){
        d=tenFive([pass],false);
        const packet=d.packets[0];
        if(!memory){
          packet.memory=false;packet.mem=[];d.total.memory=0;d.memoryChanged=false;
          delete d.goals.memory;d.room.unified.memoryCursor='';
          slot(d.room).content=slot(d.baseRoom).content;
        }
        if(!threads)packet.areas={memory:{threads:false}};
        d.heldReviewIssues=[];
        oldHold(d,[{...uncertain,kind:'promise'},{...uncertain,kind:'knowledge'}]);
        await cycle(d,'retry');
        const active=memory&&threads,wire=t.calls[0];
        check(t.published&&t.calls.length===1&&t.kinds.includes('promise')===active&&
          t.kinds.includes('thread')===active&&!!wire.final_candidate.threads===active&&
          t.kinds.includes('knowledge')&&t.kinds.includes('relationship')&&
          wire.prior_decision.locate_issues.map(row=>row.kind).join(',')===(active?'promise,knowledge':'knowledge'),
          'review scope and prior hints match active lanes '+memory+'/'+threads);
      }
      // An unrelated later quote must not close a disabled thread ruling.
      for(const threads of [false,true]){
        const proof={source_turn_key:'t4',role:'ASSISTANT',quote:'확인 3'};
        d=tenFive([{...pass,resolved_rulings:[0,1,2].map(index=>({...proof,index}))}],false);
        d.packets[0].areas={memory:{threads}};
        d.room.unified.reviewRulings=['promise','knowledge','thread'].map(kind=>({kind,ref:'old',note:'보류',source:'t1'}));
        d.sourceManifest=d.packets[0].mem.map(row=>({id:row.key,role:'user'}));
        legacy(d);
        await cycle(d,'retry');
        const sent=t.calls[0].saved_rulings.map(row=>row.index).join(',');
        const kept=t.published.room.unified.reviewRulings.map(row=>row.kind).join(',');
        check(threads?sent==='0,1,2'&&!kept:sent==='1'&&kept==='promise,thread',
          'resolve only in-scope saved rulings at original indices '+threads+' sent='+sent+' kept='+kept);
      }
      for(const quote of ['앞에서 보자.','부두 앞에서 보자.']){
        d=tenFive([{...pass,resolved_rulings:[{index:0,source_turn_key:'t5',role:'ASSISTANT',quote}]}],false);
        d.packets[0].mem[4].assistantText='등대 앞에서 보자. 부두 앞에서 보자.';
        d.room.unified.reviewRulings=[{kind:'promise',ref:'old',note:'약속 장소 미정',source:'t1'}];
        d.sourceManifest=d.packets[0].mem.map(row=>({id:row.key,role:'user'}));
        legacy(d);
        await cycle(d,'retry');
        check(t.published.room.unified.reviewRulings.length===(quote==='앞에서 보자.'?1:0),
          'closing an old promise needs a unique quote from the specified speaker '+quote);
      }
      for(const quote of ['앞에서 보자.','부두 앞에서 보자.']){
        d=tenFive([blocked(issue({kind:'promise',source_turn_key:'t5',source_quote:quote}))],false);
        d.packets[0].mem[4].assistantText='등대 앞에서 보자. 부두 앞에서 보자.';
        legacy(d);
        if(quote==='앞에서 보자.'){
          await rejects(()=>cycle(d,'retry'),'WISH_REVIEW_PROVIDER_OUTPUT');
          check(!t.published&&t.saved.reviewHold&&t.calls.length===1,'repeated promise quote cannot pass active thread review');
        }else{
          await cycle(d,'retry');
          check(t.published&&t.calls.length===1,'unique local context resolves an active promise citation');
        }
      }
      // A blocked 10/5 final review can be resumed without re-extraction.
      const raw='그는 “한  권만\n읽자”라고 말했다.';
      const cited=(change={})=>blocked(issue({kind:'current_state',ref:'state_0',candidate_quote:example,
        source_turn_key:'t6',source_quote:'그는 "한 권만 읽자"라고 말했다.',...change}));
      const citationDraft=replies=>{
        const draft=tenFive(replies,false);
        delete draft.reviewHold;
        draft.heldReviewIssues=[];
        draft.packets[0].mem[5].assistantText=raw;
        room.unified.lastErrorCode='WISH_REVIEW_PROVIDER_OUTPUT';
        room.unified.draft=t.draftSummary(draft);
        return draft;
      };
      const span=t.recoverReviewCitation({source_turn_key:'t6',source_quote:'"한 권만 읽자"'},
        [{key:'t6',assistantId:'a6',assistantText:'📚  앞부분\r\n  그는 “한  권만\n읽자”라고 말했다.'}],['t6']);
      check(span.quote==='“한  권만\n읽자”'&&span.role==='ASSISTANT','preserve the actual UTF-16 source slice');
      for(const source_turn_key of ['a6','t7']){
        d=citationDraft([cited({source_turn_key,source_quote:raw})]);
        await cycle(d,'retry');
        check(t.published?.room.unified.reviewRulings[0].source==='t6'&&t.calls.length===1,
          'preserve verified alias or unique literal correction '+source_turn_key);
      }
      for(const source_quote of [raw,'그는 "한 권만 읽자"라고 말했다.','  한 권만 읽자  ','한\t권만 읽자']){
        d=citationDraft([cited({source_quote})]);
        await cycle(d,'retry');
        check(t.published?.room.unified.reviewRulings?.some(r=>r.source==='t6')&&t.calls.length===1&&
          t.saved.reviewIndex===1&&t.published.room.unified.memoryCursor==='a10'&&t.published.room.unified.observeCursor==='a5',
          'literal evidence retained without another review '+JSON.stringify(source_quote));
      }
      for(const [reason,change,setup] of [
        ['범위 밖',{kind:'knowledge',source_turn_key:'t6',source_quote:raw}],
        ['없는 대화',{source_turn_key:'private-turn-id'}],
        ['두 글자',{source_quote:'한'}],
        ['두 글자',{source_quote:'📚'}],
        ['여러 곳',{},d=>{d.packets[0].mem[6].assistantText='그는 "한 권만 읽자"라고 말했다.';}],
        ['여러 곳',{source_quote:raw},d=>{d.packets[0].mem[5].userText=raw;}],
        ['여러 곳',{source_quote:raw},d=>{d.packets[0].mem[5].assistantText+=raw;}],
        ['다른 메시지',{source_turn_key:'t7'}],
        ['여러 곳',{},d=>{d.packets[0].mem[5].assistantText+=raw;}],
        ['여러 곳',{},d=>{d.packets[0].mem[5].userText=raw;}],
        ['여러 곳',{},d=>{d.packets[0].mem[6].assistantText=raw;}],
        ['일치하지',{source_quote:'그는 “한 권도 읽지 말자”라고 말했다.'}],
        ['일치하지',{source_quote:'한권만 읽자'}],
        ['일치하지',{source_quote:'“한 권만 … 말했다.'}],
        ['일치하지',{source_quote:'읽자”라고 말했다. 확인 6'}],
        ['일치하지',{source_quote:'개인대화비공개'}],
        ['인용문과 대화 번호',{source_quote:''}]
      ]){
        d=citationDraft([cited(change),cited(change)]);
        setup?.(d);
        let failure;
        try{await cycle(d,'retry');}catch(e){failure=e;}
        check(failure?.code==='WISH_REVIEW_PROVIDER_OUTPUT'&&!t.published&&!d.reviewIndex&&t.calls.length===2,
          'bad source retains draft, one retry only '+reason);
        const row=t.WLOG.fail('기억·인물 통합 정리',failure,{outcome:'not-applied'}),info=t.WLOG.describe(row);
        check(info.cause.includes(reason)&&info.cause.includes('10턴')&&info.cause.includes('5턴')&&info.outcome.includes('임시')&&
          info.next.includes('복사')&&row.stage.includes('1/1')&&t.calls[1].prior_decision.citation_error.includes(reason),
          'stage, cause and scoped retry '+reason+' '+info.cause);
        check(!/개인대화비공개|private-turn-id|한 권만|읽지 말자|초록 수첩/.test(JSON.stringify([row,info,t.calls[1].prior_decision])),
          'diagnostic includes no private input');
      }
      d=citationDraft([cited({source_quote:'없는 원문'}),cited({source_quote:raw})]);
      await cycle(d,'retry');
      check(t.calls.length===2&&t.published?.room.unified.reviewRulings[0].source==='t6','retry receives guidance and independently verifies corrected quote');
      // A saved ordinary citation failure must not replay the same two
      // completed bridge jobs. Context is a hint, never a proof or a ruling.
      const duplicate='잠시 기다렸다.',full='현관에서 잠시 기다렸다.';
      const relationIssue=quote=>blocked(issue({kind:'relationship',ref:'rel1',source_turn_key:'t4',source_quote:quote}));
      function resumeCitation(replies,acrossSpeakers=false){
        const d=tenFive(replies,false,false);
        d.heldReviewIssues=[];
        const row=d.packets[0].obs[3];
        row.userText=acrossSpeakers?'방 안에서 '+duplicate:'친구를 찾았다.';
        row.assistantText=acrossSpeakers?full:'방 안에서 '+duplicate+' '+full;
        d.packets[0].mem[7].assistantText='다른 작업의 비공개 원문 '+duplicate;
        Object.assign(room.unified,{lastErrorCode:'WISH_REVIEW_PROVIDER_OUTPUT',
          lastError:'최종 검토의 원문 인용을 해당 작업 범위에서 확인하지 못했습니다. 임시 결과를 유지했습니다.',
          draft:t.draftSummary(d)});
        return d;
      }
      for(const both of [false,true]){
        d=resumeCitation([relationIssue(duplicate),relationIssue(duplicate)],both);
        await rejects(()=>cycle(d),'WISH_REVIEW_PROVIDER_OUTPUT');
        const normal=t.guides.slice();
        check(t.calls.length===2&&!t.published&&!t.calls[1].citation_matches,'ordinary citation error stays bounded');
        d=resumeCitation([relationIssue(duplicate),relationIssue(full)],both);
        await cycle(d,'retry');
        check(t.calls.length===2&&t.guides.every((guide,i)=>guide!==normal[i]),
          'explicit resume changes both rejected provider inputs');
        const hints=t.calls[1].citation_matches;
        check(hints?.length===2&&hints.every(h=>h.source_turn_key==='t4')&&
          hints[0].role===(both?'USER':'ASSISTANT')&&hints[1].role==='ASSISTANT'&&
          hints[0].before.endsWith('방 안에서 ')&&hints[1].before.endsWith('현관에서 ')&&
          !JSON.stringify(hints).includes('비공개')&&!JSON.stringify(t.calls[1].prior_decision).includes('현관'),
          'only in-turn speaker context is offered for a fresh quote '+both);
        check(t.published?.room.unified.reviewRulings?.[0]?.source==='t4'&&t.saved.reviewIndex===1,
          'accept only a rechecked unique quote on manual resume '+both);
      }
      d=resumeCitation([relationIssue(duplicate),relationIssue('현관에서 기다리지 않았다.')]);
      await rejects(()=>cycle(d,'retry'),'WISH_REVIEW_PROVIDER_OUTPUT');
      check(!t.published&&t.calls.length===2&&!room.unified.memoryCursor,'changed negation still cannot pass');
      d=resumeCitation([relationIssue(duplicate),relationIssue(duplicate)]);
      await rejects(()=>cycle(d,'retry'),'WISH_REVIEW_PROVIDER_OUTPUT');
      check(!t.published&&t.calls.length===2&&!room.unified.memoryCursor,'duplicate without replayable source stays held');
      d=resumeCitation([relationIssue(duplicate),relationIssue(full)],true);
      d.packets[0].obs[3].userText+=' 문 앞에서 '+duplicate;
      await cycle(d,'retry');
      check(t.calls[1].citation_matches?.map(h=>h.role).join()==='USER,ASSISTANT','show both speakers when one repeats');
      d=resumeCitation([relationIssue('잠시  기다렸다.'),relationIssue(full)],true);
      for(const row of d.packets[0].obs.slice(0,2))row.assistantText='먼저 '+duplicate;
      await cycle(d,'retry');
      check(t.calls[1].citation_matches?.map(h=>h.source_turn_key+'/'+h.role).join()==='t4/USER,t4/ASSISTANT'&&
        t.published?.room.unified.reviewRulings?.[0]?.source==='t4','other turns cannot crowd out named speaker context');
      for(const named of [false,true]){
        const repeated=relationIssue('잠시  기다렸다.');
        d=resumeCitation([repeated,repeated],true);
        const rows=d.packets[0].obs;
        rows[3].userText='새 대화';
        if(!named)rows[3].assistantText='다른 답변';
        for(const row of rows.slice(0,2))row.assistantText='다른 턴의 원문 '+duplicate;
        let failure;
        try{await cycle(d,'retry');}catch(e){failure=e;}
        check(failure?.code==='WISH_REVIEW_PROVIDER_OUTPUT'&&t.calls.length===2&&!t.published,'never publish an ambiguous normalized quote '+named);
        const row=t.WLOG.fail('기억·인물 통합 정리',failure,{outcome:'not-applied'}),info=t.WLOG.describe(row);
        check(info.cause.includes(named?'지정한 턴과 다른 턴':'다른 턴에만')&&
          !/잠시 기다렸다|현관|다른 턴의 원문/.test(JSON.stringify([row,info,t.calls[1].prior_decision])),
          'diagnose collisions across turns without exposing text '+named);
        const matches=t.calls[1].citation_matches||[];
        check(matches.length===Number(named)&&matches.every(m=>m.source_turn_key==='t4'&&m.role==='ASSISTANT'),
          'never suggest a speaker from another turn '+named);
      }
      for(const firstDuplicate of [true,false]){
        const cutoff=Object.assign(Error('출력 한도'),{code:'AI_OUTPUT_LIMIT',diagnostic:{finishReason:'MAX_TOKENS'}});
        const pair=[relationIssue(duplicate),cutoff];
        d=resumeCitation(firstDuplicate?pair:pair.reverse());
        d.packets.push({memory:true,observe:false,mem:d.packets[0].mem.splice(5),obs:[]});
        t.onCall=()=>{if(t.replies[0]===cutoff)throw t.replies.shift()};
        await rejects(()=>cycle(d,'retry'),firstDuplicate?'AI_OUTPUT_LIMIT':'WISH_REVIEW_PROVIDER_OUTPUT');
        check(t.calls.length===2&&!t.published&&!room.unified.memoryCursor,'no third review after output limit '+firstDuplicate);
      }
      const older=t.WLOG.describe({code:'WISH_REVIEW_PROVIDER_OUTPUT',message:'최종 검토의 원문 인용을 해당 작업 범위에서 확인하지 못했습니다. 임시 결과를 유지했습니다.'});
      check(older.category==='원문 인용 확인'&&older.cause.includes('이전')&&older.outcome.includes('임시'),'legacy failure has help without an invented reason');
      d=tenFive([pass,pass]);
      await t.run(room,'retry');
      check(t.calls.length===2&&t.calls[0].scope.memory.length===5&&t.calls[0].scope.observe.length===5&&
        t.calls[1].scope.memory.join() ==='t6,t7,t8,t9,t10'&&!t.calls[1].scope.observe.length,'legacy 10/5 covered once in two independent source groups');
      check(t.published?.room.unified.memoryCursor==='a10'&&t.published.room.unified.observeCursor==='a5'&&t.saved.reviewIndex===2&&!t.saved.reviewHold,
        '10/5 publishes both cursors only after both halves pass');
      d=tenFive([pass,blocked(issue())]);
      await rejects(()=>cycle(d,'retry'),'WISH_DRAFT_REVIEW_HELD');
      check(t.saved.reviewIndex===1&&t.saved.reviewHold.index===1&&t.saved.reviewHold.attempted&&
        !t.published&&!t.saved.reviewRulings.length,'second half remains strict and no cursor commits early');
      t.replies.push(pass);
      await cycle(clone(t.saved),'retry');
      check(t.published&&t.calls.length===3&&t.calls[2].scope.memory[0]==='t6','retry after a partial pass reads only the remaining group');
      d=tenFive([pass,pass]);
      t.onCall=()=>{room.unified.userPaused=true;};
      await cycle(d,'retry');
      check(!t.published&&t.calls.length===1&&t.saved.reviewIndex===1&&t.saved.reviewHold.tail,'pause between halves keeps second half');
      t.onCall=null;room.unified.userPaused=false;
      await cycle(clone(t.saved),'retry');
      check(t.published&&t.calls.length===2,'resume after first half does not repeat it');
      d=tenFive([pass]);
      d.packets[1].mem[0].assistantText='수정';
      await rejects(()=>cycle(d,'retry'),'WISH_DRAFT_CHANGED');
      check(!t.calls.length&&!t.published,'entire old held span checked before splitting');
      d=tenFive([pass],false);
      await t.resumeDraft(room);await t.run(room);
      check(t.published&&t.calls.length===1&&t.calls[0].scope.memory.length===10&&t.calls[0].scope.observe.length===5,
        'legacy one-packet 10/5 can recover on automatic wake');
      d=tenFive([blocked(issue({kind:'knowledge',ref:'unknown-fact'}))],false);
      await rejects(()=>cycle(d,'retry'),'WISH_DRAFT_REVIEW_HELD');
      check(!t.published,'no phantom unchanged fact');
      d=legacy(fresh([pass]),[{...uncertain,candidate_quote:'확인한 내용'}]);
      await cycle(d,'retry');
      check(t.published?.draftReviewExclusionArchive?.projection.targets[0]?.ref==='state_1'&&t.calls.length===1,
        'short, unique complete field restored without guessing a substring');
      d=legacy(fresh([blocked(issue({kind:'event',ref:'@2'}))]));
      await rejects(()=>cycle(d,'retry'),'WISH_REVIEW_PROVIDER_OUTPUT');
      check(!t.published&&t.saved.reviewHold.attempted,'alias for a different kind not accepted');
      // An observe-only location check sent @1 for a fact and @2 for a relationship.
      const relation={id:'r1',speaker:'지아',target:'동호',current:'친구가 되어 매주 모임에 나간다.',trajectory:'처음 같이 책을 읽었다.',unresolved:''};
      const obs=Array.from({length:5},(_,i)=>({key:'u'+(i+6),assistantId:'a'+(i+6),userText:'독서 모임 '+(i+6)+'회에 참가했다.',assistantText:'책을 읽었다.'}));
      const misplaced=issue({kind:'relationship',ref:'@1',relationship_field:'current',candidate_quote:relation.current,
        source_turn_key:'u6',source_quote:'독서 모임 6회에 참가했다.',memory_note:'모임에 참가했다. 매주 참석할지는 미정이다.'});
      const observeHold=(change={},setup=()=>{})=>{
        const d=fresh([blocked({...misplaced,...change})]);
        d.room=clone(d.baseRoom);d.room.relationships=[{...relation}];
        d.cog.facts=[{id:'f1',label:'수첩',content:example,automatic:true}];d.cog.state.catalog.facts=['f1'];
        d.packets=[{memory:false,observe:true,mem:[],obs:clone(obs)}];
        d.memoryChanged=false;d.observeChanged=true;d.goals={observe:{messageId:'u10'}};
        d.room.unified.observeCursor='u10';d.total={memory:0,observe:5};
        setup(d);
        return legacy(d);
      };
      for(const [ref,kind,quote,field,id] of [
        ['@2','relationship',relation.current,'current','r1'],
        ['@1','relationship',relation.current,'current','r1'],
        ['@99','relationship',relation.trajectory,'trajectory','r1'],
        ['@2','knowledge',example,'','f1']
      ]){
        d=observeHold({ref,kind,candidate_quote:quote,relationship_field:field});
        try{await cycle(d);}catch(e){throw Error(kind+' '+ref+' '+e.code+' '+e.message);}
        const sent=t.calls[0],u=t.published?.room.unified,r=u?.reviewRulings?.[0];
        check(t.calls.length===1&&!sent.scope.memory.length&&sent.scope.observe.join()==='u6,u7,u8,u9,u10'&&
          sent.final_candidate.facts[0].review_ref==='@1'&&sent.final_candidate.relationships[0].review_ref==='@2'&&
          u?.observeCursor==='u10'&&!u.memoryCursor&&r?.kind===kind&&r.ref===id&&r.source==='u6'&&r.quote===quote&&
          (r.relationship_field||'')===field&&!t.saved.reviewHold,'five-turn location '+kind+' '+ref+' uses verified target '+id);
      }
      for(const [label,change,setup] of [
        ['partial',{candidate_quote:'친구가 되어 매주 모임에'}],
        ['whitespace',{candidate_quote:relation.current+' '}],
        ['short',{candidate_quote:'친구'},d=>{d.room.relationships[0].current='친구';}],
        ['metadata',{candidate_quote:'동호와 지아'},d=>{d.room.relationships[0].unresolved='동호와 지아';}],
        ['different kind',{candidate_quote:example}],
        ['conflicting field',{relationship_field:'trajectory'}],
        ['disabled row',{},d=>{d.room.relationships[0].enabled=false;}],
        ['invalid target ID',{},d=>{d.room.relationships[0].id='r'.repeat(201);}],
        ['duplicate field',{},d=>{d.room.relationships[0].trajectory=relation.current;}],
        ['duplicate row',{},d=>{d.room.relationships.push({...relation,id:'r2',target:'우진'});}],
        ['same quote in fact',{},d=>{d.cog.facts[0].content=relation.current;}],
        ['same quote inside longer body',{},d=>{d.cog.facts[0].content='이후 '+relation.current;}],
        ['no source',{source_turn_key:'',source_quote:''}],
        ['unknown key',{source_turn_key:'u99'}],
        ['different turn',{source_turn_key:'u7'}],
        ['incorrect quote',{source_quote:'모임에 참석하지 않았다.'}],
        ['ambiguous speaker',{},d=>{d.packets[0].obs[0].assistantText=obs[0].userText;}]
      ]){
        d=observeHold(change,setup);
        try{await rejects(()=>cycle(d),'WISH_REVIEW_PROVIDER_OUTPUT');}catch(e){throw Error(label+' '+e.message);}
        check(t.calls.length===1&&!t.published&&!t.saved.reviewProjection&&!t.saved.reviewRulings.length&&
          t.saved.reviewHold.attempted&&!t.saved.reviewIndex,'unproven location stays held: '+label);
      }
      d=fresh([pass]);
      slot(d.room).content+='\n\n## 3. 계획\n불확실한 계획';
      d=t.checkpointDraftReviewProjection(d,[current('state_0')]);
      d=t.checkpointDraftReviewProjection(d,[current('state_1')]);
      legacy(d,[current('state_2')]);
      d.reviewHold.candidateSignature=d.reviewProjection.to;
      await cycle(d,'retry');
      check(t.published?.draftReviewExclusionArchive?.projection.targets.length===3&&
        !slot(t.published.room).content.includes('불확실한 계획')&&t.calls.length===1,
        'old two-round cap cannot leave a newly identified third target in live content');
      const broken=clone(t.saved);broken.reviewProjection.rounds++;
      await rejects(()=>t.activeDraftReviewProjection(broken),'WISH_DRAFT_CHANGED');
      d=tenFive([blocked(issue({kind:'current_state',ref:'@1'}),issue({kind:'current_state',ref:'@2'})),pass],false);
      await cycle(d,'retry');
      check(t.published?.draftReviewExclusionArchive?.projection.targets.length===2&&
        slot(t.published.room).content===slot(d.baseRoom).content&&!t.published.room.unified.reviewRulings?.length&&t.calls.length===2,
        'two unresolved changes resolved by actual IDs, full review passes and old values survive');
      for(const candidate_quote of [example,'@2']){
        d=legacy(fresh([blocked(issue({kind:'current_state',ref:'@2',candidate_quote,source_turn_key:'t1',source_quote:'좋아.'}))]));
        await rejects(()=>cycle(d,'retry'),'WISH_DRAFT_REVIEW_HELD');
        check(!t.published&&!t.saved.reviewProjection&&!t.saved.reviewRulings.length,
          'matching source alone cannot bind a quote from another row or a generated label');
      }
      d=fresh([blocked(issue({kind:'event',ref:'event_raw'}))]);
      slot(d.room,'logSummary').content='바뀐 날짜 기록';
      d.packets[0].areas={memory:{events:false}};
      legacy(d,[{...uncertain,kind:'event',ref:'event_raw'}]);
      await rejects(()=>cycle(d,'retry'),'WISH_REVIEW_PROVIDER_OUTPUT');
      check(!t.published&&!t.saved.reviewProjection&&!t.calls[0].final_candidate.memory_events,
        'old or newly invented target in disabled area cannot remove that area');
      d=legacy(fresh([pass]));
      t.onCall=()=>{const err=Error('대기열 가득 참');err.code='AI_QUEUE_FULL';throw err;};
      await rejects(()=>cycle(d),'AI_QUEUE_FULL');
      check(t.saved.reviewHold.attempted===false&&t.draftSummary(t.saved).locate,'queue rejection before dispatch leaves indexed check available');
      t.onCall=null;
      await cycle(clone(t.saved));
      check(t.published&&t.calls.length===2,'automatic resume after queue rejection');
      d=tenFive([pass,blocked(issue(),issue({message:'두 번째 대상 미확인'}))]);
      d.id=t.draftId(room);d.rev=0;t.durable=true;
      await t.writeDraft(room,d);
      const awaited=await t.readDraft(room);
      await rejects(()=>cycle(awaited,'retry'),'WISH_DRAFT_REVIEW_HELD');
      const left=await t.readDraft(room);
      check(left.reviewIndex===1&&left.reviewHold.attempted&&left.reviewHold.version===3&&left.reviewHold.issues.length===2&&
        left.total.memory===10&&left.total.observe===5&&!t.published,'IndexedDB stores the remaining part and both goals after a late hold');
      await rejects(()=>cycle(left),'WISH_DRAFT_REVIEW_HELD');
      check(t.calls.length===2,'IndexedDB reload does not spend the location budget again');
      t.replies.push(pass);
      await cycle(await t.readDraft(room),'retry');
      const complete=await t.readDraft(room);
      check(complete.reviewIndex===2&&!complete.reviewHold&&t.published&&t.calls.length===3,
        'IndexedDB durable retry resumes only the unresolved half');
      await t.writeDraft(room,complete,true);t.durable=false;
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
    assert.ok(results.length>=92);
    console.log('PASS',results.length,results);
    assert.deepEqual(p.errors,[]);
  }finally{await p.close()}
}
(async()=>{const b=await browser();try{await check(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
