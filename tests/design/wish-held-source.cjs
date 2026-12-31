// Offline integration: real run, request parsing, live staging, source guards,
// IndexedDB transaction, restart and cursor handling. No provider or site calls.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
async function tapReviewRetry(p){
  const button=p.locator('#wish-rp-root .m3-home-auto [data-act=unifiedRetry]');
  assert.equal(await button.innerText({timeout:6000}),'이어서 정리·검증');
  await button.tap();
  await p.waitForFunction(()=>holdTest.idle&&(holdTest.reviews||holdTest.calls.length),null,{timeout:10000});
}
async function checkReviewRetry(p,mode,before){
  await tapReviewRetry(p);
  const result=await p.evaluate(async()=>{
    const t=holdTest,r=rp.state.currentRoom,saved=await t.getRoom(r.chatId),u=saved.unified;
    const cog=await t.bridge().snapshotRaw(t.apiChatIdOf(r));
    return {reviews:t.reviews,extractions:t.calls.length,archives:await t.archives(),replay:!!u.heldReplay,
      scope:t.scope,atReview:t.atReview,slots:saved.slots,memory:u.memoryCursor,observe:u.observeCursor,analysis:cog.lastAnalysis,
      error:u.lastErrorCode,draft:!!await t.readDraft(r),summary:!!u.draft,restart:!!u.draft?.restartRequired};
  });
  const {reviews,extractions,archives,replay,scope,atReview,slots,memory,...published}=result;
  assert.deepEqual({reviews,extractions,archives,replay},{reviews:1,extractions:0,archives:0,replay:false});
  assert.deepEqual(scope.memory,[]);
  assert.deepEqual(scope.observe,['u6','u7','u8','u9','u10']);
  assert.equal(atReview,'a5');
  assert.equal(memory,'u10');
  assert.deepEqual(slots,before.slots);
  assert.deepEqual(published,!['reviewRetry','reviewRetryAppend','reviewRetryKept'].includes(mode)?
    {observe:'a5',analysis:before.analysis,error:'WISH_DRAFT_CHANGED',draft:true,summary:true,restart:true}:
    {observe:'u10',analysis:'u10',error:'',draft:false,summary:false,restart:false});
  return {reviews,extractions,archives,...published};
}
async function checkCitationRetry(p,mode){
  await tapReviewRetry(p);
  const read=()=>p.evaluate(async()=>{
    const t=holdTest,r=rp.state.currentRoom,saved=await t.getRoom(r.chatId),u=saved.unified,d=await t.readDraft(r);
    const archive=u.heldReplay&&await t.getRuntimeRecord(u.heldReplay.id);
    // Replay may attach a hold to the archived copy. The paid draft must otherwise be intact.
    const original=archive?.draft?{...archive.draft,reviewHold:t.original.reviewHold}:d;
    return {scopes:t.scopes,calls:t.calls,archives:await t.archives(),replay:!!u.heldReplay,
      unchanged:JSON.stringify(original)===JSON.stringify(t.original),
      memory:u.memoryCursor,observe:u.observeCursor,error:u.lastErrorCode,draft:!!d,summary:!!u.draft,
      content:saved.slots.find(s=>s.id==='currentState').content,rulings:(u.reviewRulings||[]).map(x=>[x.source,x.note])};
  });
  const first=await read(),mem=Array.from({length:10},(_,i)=>'u'+(i+1)),obs=mem.slice(5);
  assert.deepEqual(first.scopes,[[mem,obs],[mem,obs]]);
  if(mode==='citationCorrect'||mode==='citationThreadFixed'){
    assert.deepEqual([first.memory,first.observe,first.error,first.draft,first.summary,first.replay,first.archives,first.calls],
      ['u10','u10','',false,false,false,0,[]]);
    assert.deepEqual(first.rulings,(mode==='citationThreadFixed'?['u1','u3']:['u6','u7','u9']).map(key=>[key,'확인된 주석']));
    return first.rulings;
  }
  assert.deepEqual(first.rulings,[]);
  assert.ok(!first.content.includes('보류된잘못된내용'));
  if(['citationOther','citationThreadOther','citationThreadNegation'].includes(mode)){
    assert.deepEqual([first.memory,first.observe,first.error,first.draft,first.summary,first.replay,first.archives,first.calls,first.unchanged],
      ['','a5','WISH_REVIEW_PROVIDER_OUTPUT',true,true,false,0,[],true]);
    return first.error;
  }
  if(mode==='citationSwitch'||mode==='citationThreadSwitch'){
    assert.deepEqual([first.memory,first.observe,first.error,first.draft,first.summary,first.replay,first.archives,first.calls,first.unchanged],
      ['','a5','WISH_DRAFT_CHANGED',true,true,false,0,[],true]);
    return first.error;
  }
  assert.deepEqual([first.memory,first.observe,first.error,first.draft,first.summary,first.replay,first.archives,first.unchanged],
    ['u5','a5','',false,false,true,1,true]);
  assert.deepEqual(first.calls,[{mem:mem.slice(0,5),obs:[],leak:false}]);
  assert.ok(await p.evaluate(()=>holdTest.scheduled.some(s=>!s.force)),'second batch queued');
  await p.evaluate(()=>holdTest.run(rp.state.currentRoom));
  const last=await read();
  assert.deepEqual(last.scopes,first.scopes);
  assert.deepEqual(last.calls,[...first.calls,{mem:obs,obs,leak:false}]);
  assert.deepEqual([last.memory,last.observe,last.error,last.draft,last.summary,last.replay,last.archives,last.rulings],
    ['u10','u10','',false,false,false,1,[]]);
  assert.ok(!last.content.includes('보류된잘못된내용')&&last.content.includes('1회에')&&last.content.includes('6회에'));
  return last.calls;
}
async function checkDriftingRef(p,mode){
  const history=mode.startsWith('driftHistory');
  await p.locator('#wish-rp-root .m3-home-auto [data-act=unifiedRetry]').tap();
  // Let the real scheduler drive all continuations. Four reviews would
  // exceed the initial assessment, optional history and location pass.
  await p.waitForFunction(({goal,during})=>holdTest.reviews>=4||during&&holdTest.calls.length>1||holdTest.idle&&holdTest.reviews&&
    (rp.state.currentRoom.unified.observeCursor===goal||rp.state.currentRoom.unified.lastErrorCode==='WISH_DRAFT_CHANGED'),{goal:history?'u20':'u15',during:mode==='driftDuring'},{timeout:15000});
  const result=await p.evaluate(async()=>{
    const t=holdTest,r=rp.state.currentRoom,saved=await t.getRoom(r.chatId),u=saved.unified;
    return {locations:t.locations,calls:t.calls,memory:u.memoryCursor,observe:u.observeCursor,
      archives:await t.archives(),draft:!!await t.readDraft(r),replay:!!u.heldReplay,error:u.lastErrorCode,
      content:saved.slots.find(s=>s.id==='currentState').content};
  });
  assert.equal(result.locations.at(-1),'@1',JSON.stringify(result.locations));
  assert.equal(result.locations.filter(Boolean).length,1);
  assert.ok(result.locations.length<=3);
  if(mode==='driftDuring'){
    assert.deepEqual([result.memory,result.observe,result.archives,result.draft,result.replay,result.error,result.calls.length],
      ['','a5',1,false,true,'WISH_DRAFT_CHANGED',1],JSON.stringify(result));
    return result.locations;
  }
  if(history||['driftReroll','driftAmbiguous','driftMemory'].includes(mode)){
    assert.deepEqual([result.memory,result.observe,result.archives,result.draft,result.replay,result.error,result.calls.length],
      [history?'a5':'',history?'a10':'a5',0,true,false,'WISH_DRAFT_CHANGED',0],JSON.stringify(result));
    assert.ok(!result.content.includes('보류된잘못된내용'));
    return result.locations;
  }
  if(mode==='driftKept'){
    assert.deepEqual([result.memory,result.observe,result.archives,result.draft,result.replay,result.error,result.calls.length],
      ['u15','u15',0,false,false,'',0]);
    return result.locations;
  }
  assert.equal(result.calls[0].key,'보류본 별도 보관 · 원문 다시 정리 중 · 기억 5턴');
  assert.match(result.calls[0].label,/이번 기억 5턴 · 이후 기억 10턴·인물 10턴/);
  assert.match(result.calls.at(-1).label,/이후 기억 0턴·인물 0턴/);
  const keys=Array.from({length:15},(_,i)=>'u'+(i+1));
  assert.deepEqual(result.calls.flatMap(x=>x.mem),keys);
  assert.deepEqual(result.calls.flatMap(x=>x.obs),keys.slice(5));
  assert.ok(result.calls.every(x=>!x.leak)&&!result.content.includes('보류된잘못된내용'));
  assert.deepEqual([result.memory,result.observe,result.archives,result.draft,result.replay,result.error],['u15','u15',1,false,false,'']);
  return result.locations;
}
async function check(b,mode){
  const p=await page(b);
  try{
    await run(p,'rp',undefined,s=>s
      .replace("function schedule(room,delay=900,force='',carry=null) {","$& if(window.holdTest&&!window.holdTest.locations){window.holdTest.scheduled.push({delay,force});return;}")
      .replace("async function run(room,force='') {",`
        const test=window.holdTest={scheduled:[],memoryWire,callTidyBatch,canResumeReviewLocation,run,readDraft,writeDraft,persistDraft,saveRoom,draftId,rawSignature,stableFrame,turns,groupDraftReviewPackets,
          draftSettingsStamp,sourceManifestOf,createDraft,copy,bridge,getRuntimeRecord,VERSION,apiChatIdOf,visibleLorePacksForRoom,resumeDraft,
          showHome:()=>{WSUITE.host.aiReady=()=>true;WUI.paint();},get idle(){return !running.has(state.currentRoom.chatId);},
          archives:()=>new Promise((ok,fail)=>{const q=state.db.transaction(APP.runtimeStoreName).objectStore(APP.runtimeStoreName).getAllKeys();
            q.onsuccess=()=>ok(q.result.filter(id=>String(id).startsWith('wish-held-source:')).length);q.onerror=()=>fail(q.error);}),
          getRoom:async id=>new Promise((ok,fail)=>{const q=state.db.transaction(APP.storeName).objectStore(APP.storeName).get(id);q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);})};
        $&
        const isAiProviderReady=()=>true,observeFullRoomHistory=async()=>test.history,ensureAutoLorePack=async()=>{},
          notify=()=>{},saveMemoryCheckpoint=async()=>{},notifyTidyResult=()=>{};
      `)
      .replace('if(staged.draftRecord)tx.objectStore(APP.runtimeStoreName).delete(staged.draftRecord.id);',
        '$& if(staged.heldSourceArchive&&window.holdTest.abort){tx.abort();return;}')
      .replace('async function recheckCleanupSource(room,frame,list,p,mutationMark,{full=false,cleanupCorrection=false}={}) {',`$&
        const fetchAllRoomMessages=async()=>{
          test.proofReads++;
          if(test.timeouts-->0)throw Object.assign(Error('API 요청 시간 초과'),{code:'CRACK_TIMEOUT'});
          return test.history;
        };
      `)
      .replace("async function runDraftCycle(room,cog,frame,list,d,force=''){",`$&
        const fetchAllRoomMessages=async()=>test.history;
      `)
      .replace('async function callTidyBatch(room,p,cfg,system,req,options={}){',`$&
        const callAiProvider=async(cfg,guide,prompt,options)=>{
          test.wire={guide,prompt,legacy:options.legacyBridgeInput};
          test.calls.push({...(test.locations?{label:options.progressLabel,key:options.operationLabel}:{}),mem:p.mem.map(x=>x.key),obs:p.obs.map(x=>x.key),leak:req.prompt.includes('보류된잘못된내용')});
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
        const isAiProviderReady=()=>true,callAiProvider=async(_,guide,prompt)=>{
          test.reviews++;if(test.onReview)await test.onReview(data.scope,prompt);
          if(test.pass)return {text:JSON.stringify({status:'pass',issues:[]})};
          return {text:JSON.stringify({status:'blocked',issues:test.issues||(test.double?[test.block,{...test.block,message:'대상 2 불명'}]:[test.block])})};
        };
      `));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    let result=await p.evaluate(async mode=>{
      const t=holdTest,room=rp.state.currentRoom,driftRef=mode.startsWith('drift')&&mode!=='drift',citation=mode.startsWith('citation');
      const offset=mode==='offset'||driftRef||citation;
      const ok=(cond,label)=>{if(!cond)throw Error(label+' / '+String(room.unified?.lastError||'')+' / '+JSON.stringify({
        calls:t.calls,timers:t.scheduled,same:room===rp.state.currentRoom,ready:t.canResumeReviewLocation(room),
        code:room.unified?.lastErrorCode,cursor:room.unified?.memoryCursor,review:t.reviews}));};
      const slot=r=>r.slots.find(s=>s.id==='currentState');
      t.calls=[];t.reviews=0;t.proofReads=0;
      if(mode==='compact'){
        const facts=Array.from({length:100},(_,i)=>({ref:'F'+i,title:'정보 '+i,content:'장소에 관한 단서',keywords:[],
          knows:['A'],doesNotKnow:[],suspects:[],denies:[],misbelieves:[],knowsPart:[],forgot:[],heardOnly:i===5?[{who:'B',note:'전언'}]:[]}));
        const system='검증 지시',prompt=JSON.stringify({observe:{facts},rp:{observe:'대화 원문'}});
        const prior=t.memoryWire(system,prompt);
        await t.callTidyBatch(room,{observe:true,memory:false,mem:[],obs:[{key:'u1'}]}, {},system,{prompt,schema:{},db:{facts}});
        const w=t.wire,decoded=JSON.parse(w.prompt);
        const saved=prior.system.length+prior.prompt.length-w.guide.length-w.prompt.length;
        ok(saved>10000&&w.guide.includes('observe.facts')&&w.legacy?.prompt===prior.prompt&&w.legacy.system===prior.system,'compact, bridge compatible '+saved);
        for(const f of decoded.observe.facts)for(const k of decoded._empty_fact_lists)if(!(k in f))f[k]=[];
        delete decoded._empty_fact_lists;
        const sort=x=>JSON.stringify(x,(_,o)=>o&&typeof o==='object'&&!Array.isArray(o)?Object.fromEntries(Object.entries(o).sort()):o);
        ok(sort(decoded)===sort(JSON.parse(prompt)),'all facts round trip');
        return {saved};
      }
      const pending=mode.startsWith('pending'),reviewRetry=mode.startsWith('reviewRetry');
      const people=reviewRetry||pending||['timeout','twice','replayTail','replayEdit','nested','stale','oldtimeout','mismatch','single','drift'].includes(mode);
      t.history=Array.from({length:21},(_,i)=>[
        {_id:'u'+(i+1),role:'user',content:'독서 모임 '+(i+1)+'회에 참가했다.'},
        {_id:'a'+(i+1),role:'assistant',content:'의자에 앉아 책을 읽었다.'}
      ]).flat();
      const older=mode.startsWith('driftHistory');
      if(driftRef&&!older)t.history=t.history.slice(0,36);
      const thread=citation&&mode.startsWith('citationThread');
      if(citation){
        t.history=t.history.slice(0,26); // u11 and u12 are confirmed but outside the saved draft.
        if(thread){
          t.history[5].content='현관에서 “잠시 기다렸다.”';
          t.history[17].content='문 앞에서 “잠시 기다렸다.”';
          if(mode==='citationThreadOther'){
            t.history[5].content='책을 빌렸다.';
            t.history[7].content='다른 곳에서 “잠시 기다렸다.”';
          }
          if(['citationThreadMixed','citationThreadShape'].includes(mode))t.history[5].content+=' 마당에서 “잠시 기다렸다.”';
        }else if(mode==='citationOther'){
          for(const i of [11,13])t.history[i].content+=' 잠시  기다렸다.';
        }else t.history[17].content='문 앞에서 잠시 기다렸다. 현관에서 잠시 기다렸다.';
      }
      if(people){t.history=t.history.slice(0,22);t.double=true;}
      if(older||['driftReroll','driftMemory','driftKept','pendingSwitch','reviewRetryReroll','reviewRetryKept','reviewRetryBranch','citationSwitch','citationThreadSwitch'].includes(mode))t.history.forEach((m,i)=>{
        m.turnId=m._id;if(i)m.parentTurnId=t.history[i-1]._id;
      });
      const switchReply=(at=20)=>{
        // Both versions still exist, but u11 now continues the other reply.
        t.history.splice(at,0,{...t.history[at-1],_id:'a10new',turnId:'a10new',content:'다른 답변'});
        t.history[at+1].parentTurnId='a10new';
      };
      t.block={kind:'uncertain',ref:'',message:'이전 판정에서 위치를 찾지 못함',source_quote:'',source_turn_key:'',
        memory_note:'검증되지 않은 주석',candidate_quote:'',action:'qualify'};
      await t.saveRoom(room);
      const cfg={enabled:true,memoryEnabled:true,observeEnabled:true,memoryEvery:10,observeEvery:5};
      room.unified={version:t.VERSION,settings:cfg,memoryCursor:people?'u10':'',observeCursor:offset||people?'a5':''};
      if(older)Object.assign(room.unified,{memoryCursor:'a5',observeCursor:'a10'});
      slot(room).content='## 1. 출발\n도서관에 간다.';
      await t.saveRoom(room);
      const size=older?20:driftRef?15:10,goal='u'+size;
      const frame=t.stableFrame([...t.history.slice(0,(size+1)*2)].reverse()),rows=t.turns(frame);
      ok(rows.length===size,'fixture rows '+rows.length);
      if(pending){
        // Allow both proof reads to time out. A busy host can defer after the first.
        t.timeouts=2;t.pass=true;
        await t.run(room);
        if(!t.calls.length&&t.scheduled.some(s=>s.delay===3000||s.delay===1500)){
          await new Promise(resolve=>setTimeout(resolve,3000));await t.run(room);
        }
        const paid=await t.readDraft(room);
        ok(paid?.pendingBatch?.data?.observe&&t.calls.length===1&&t.proofReads>0&&
          t.calls[0].obs.join()==='u6,u7,u8,u9,u10'&&room.unified.lastErrorCode==='WISH_HISTORY_PROOF_TIMEOUT','saved paid candidate');
        const latest=t.history.pop(); // Only a11 was unconfirmed. Now a10 is temporarily unconfirmed.
        if(mode==='pendingReplace')t.history[19]={...t.history[19],_id:'a10new',content:'다른 답변'};
        if(mode==='pendingDelete')t.history.splice(19,1);
        if(mode==='pendingSwitch')switchReply();
        if(mode==='pendingOoc')t.history.push({_id:'uooc',role:'user',content:'[OOC: 요약해 줘.]'},{_id:'aooc',role:'assistant',content:'요약'});
        t.scheduled=[];
        await t.run(room,'retry');
        const current=async()=>(await t.getRoom(room.chatId)).unified;
        let saved=await current(),draft=await t.readDraft(room);
        ok(saved.memoryCursor==='u10'&&saved.observeCursor==='a5'&&t.calls.length===1&&!t.reviews,'no early publication or repeat');
        if(['pendingReplace','pendingDelete','pendingSwitch'].includes(mode)){
          ok(saved.lastErrorCode==='WISH_DRAFT_CHANGED'&&saved.draft.restartRequired&&draft.pendingBatch,'changed paid source must block');
          return t.calls;
        }
        if(mode==='pendingTail'){
          ok(!saved.lastError&&!saved.draft.restartRequired&&draft.phase==='waiting'&&
            JSON.stringify(draft.pendingBatch)===JSON.stringify(paid.pendingBatch),'unchanged paid source must wait');
          t.history.push({...latest,_id:'a11new',content:'새 답변'});
          t.scheduled=[];
          rp.U3.observeFrame(room,t.stableFrame([...t.history].reverse()));
          ok(t.scheduled.some(s=>!s.force),'new answer wakes the waiting draft');
          await t.run(room);
          draft=await t.readDraft(room);
        }
        ok(draft.phase==='review'&&draft.packets[0].obs.at(-1).assistantId==='a10'&&t.calls.length===1,'review original five turns');
        await t.run(room);
        saved=await current();
        ok(saved.memoryCursor==='u10'&&saved.observeCursor==='u10'&&!saved.draft&&!saved.lastError&&
          !await t.readDraft(room)&&t.calls.length===1&&t.reviews===1,'publish once through original goal');
        return t.calls;
      }
      const cog=await t.bridge().snapshotRaw(t.apiChatIdOf(room));
      const packet=people?{memory:false,observe:true,mem:[],obs:rows.slice(5)}:{memory:true,observe:true,mem:rows,obs:offset?rows.slice(5):rows.slice(0,5)};
      if(older)Object.assign(packet,{mem:rows.slice(5),obs:rows.slice(10)});
      const packs=t.visibleLorePacksForRoom(room).filter(p=>(room.activeLorePackIds||[]).includes(p.scopeId));
      const d=t.createDraft(room,cog,packs,frame,{plan:packet,targets:people?{observe:goal}:{memory:goal,observe:offset?goal:'u5'}});
      d.packets=[packet];d.phase='review';d.memoryChanged=!people;d.observeChanged=true;
      d.room.unified.memoryCursor=goal;d.room.unified.observeCursor=offset||people?goal:'u5';
      if(reviewRetry||driftRef||citation)d.cog.lastAnalysis=d.cog.tip=goal;
      if(!reviewRetry)slot(d.room).content='## 1. 출발\n보류된잘못된내용';
      if(!driftRef&&!citation)d.reviewHold={version:3,index:0,attempted:true,count:1,issues:[{kind:'uncertain',ref:'',message:'대상 불명',unlocated:true}],
        candidateSignature:t.rawSignature(d.room,d.cog,d.packs),packetKey:JSON.stringify(t.groupDraftReviewPackets(d.packets,0).packet)};
      if(reviewRetry||driftRef||citation){
        // Only reviewRetry starts with an attempted location check.
        await t.persistDraft(room,d);
        Object.assign(room.unified,{lastErrorCode:'WISH_REVIEW_PROVIDER_OUTPUT',failedKind:'all',
          lastError:'최종 검토의 원문 인용을 해당 작업 범위에서 확인하지 못했습니다. 임시 결과를 유지했습니다.'});
        await t.saveRoom(room);
        if(citation){
          t.original=await t.readDraft(room);t.scopes=[];t.scheduled=[];
          t.onReview=scope=>{
            t.scopes.push([scope.memory,scope.observe]);
            if(thread){
              // Memory #3 is outside the five observation turns. Both scopes
              // contain #9, which must not be used to repair the #3 ruling.
              const fixed=mode==='citationThreadFixed'&&t.reviews===2;
              const quote=fixed?'현관에서 “잠시 기다렸다.”':
                mode==='citationThreadMixed'&&t.reviews===1?'약속을 잊었다.':
                mode==='citationThreadNegation'&&t.reviews===2?'기다리지 않았다.':'"잠시 기다렸다."';
              if(mode==='citationThreadSwitch'&&t.reviews===2)switchReply();
              t.issues=['u1','u3'].map((key,i)=>({...t.block,kind:i?'thread':'uncertain',ref:'row_'+i,
                memory_note:fixed?'확인된 주석':'검증되지 않은 주석',source_turn_key:key,
                source_quote:i?quote:'독서 모임 1회에 참가했다.'}));
              if(mode==='citationThreadShape'&&t.reviews===1)delete t.issues[0].message;
              return;
            }
            const corrected=mode==='citationCorrect'&&t.reviews===2;
            if(mode==='citationSwitch'&&t.reviews===2)switchReply();
            t.issues=['u6','u7','u9'].map((key,i)=>({...t.block,kind:i===2?'relationship':'uncertain',ref:'row_'+i,
              memory_note:corrected?'확인된 주석':'검증되지 않은 주석',source_turn_key:key,
              source_quote:i===2?(corrected?'현관에서 잠시 기다렸다.':'잠시 기다렸다.'):'독서 모임 '+key.slice(1)+'회에 참가했다.'}));
          };
          t.showHome();
          return;
        }
        if(driftRef){
          t.locations=[];
          if(mode==='driftDuring')t.onCall=()=>{t.onCall=null;switchReply(4);};
          t.onReview=(scope,prompt)=>{
            const wire=JSON.parse(prompt);
            t.locations.push(wire.prior_decision?.locate_issues&&wire.final_candidate.current_state[0].review_ref);
            t.block={...t.block,action:'repair',ref:'missing_'+t.reviews};
            if(wire.prior_decision?.locate_issues&&!['driftRef','driftDuring'].includes(mode)){
              // Switch in expanded history, memory alone or both ranges.
              switchReply(older||mode==='driftMemory'?4:20);
              if(mode==='driftKept')t.history[21].parentTurnId='a10';
              t.pass=mode!=='driftAmbiguous'&&mode!=='driftHistoryReplay';
            }
          };
          t.showHome();
          return;
        }
        t.pass=true;
        t.onReview=async scope=>{
          t.scope=scope;t.atReview=(await t.getRoom(room.chatId)).unified.observeCursor;
          if(mode==='reviewRetryBranch')t.history[20].parentTurnId='a9';
          if(mode==='reviewRetryChanged')t.history[19]={...t.history[19],_id:'a10new',content:'교체된 답변'};
          if(['reviewRetryReroll','reviewRetryKept','reviewRetryAmbiguous'].includes(mode)){
            switchReply();
            if(mode==='reviewRetryKept')t.history[21].parentTurnId='a10';
          }
          if(mode==='reviewRetryInsert'||mode==='reviewRetryAppend'){
            t.history.splice(mode==='reviewRetryInsert'?16:t.history.length,0,
              {_id:'ux',role:'user',content:'추가 대화'},{_id:'ax',role:'assistant',content:'추가 답변'});
          }
        };
        t.showHome();
        return {slots:(await t.getRoom(room.chatId)).slots,analysis:cog.lastAnalysis};
      }
      if(people)d.reviewHold.issues.push({kind:'uncertain',ref:'',message:'두 번째 대상 불명',unlocated:true});
      if(mode==='new')d.reviewHold.attempted=false;
      if(mode==='offset')d.total.memory=20;
      await t.persistDraft(room,d);
      // Prior .148 stored no resume flag for an exhausted v3 hold.
      delete room.unified.draft.locate;
      delete room.unified.draft.sourceRetry;
      Object.assign(room.unified,{lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true,lastError:'보류 항목 1건'});
      await t.saveRoom(room);
      t.scheduled=[];
      if(people&&!['stale','oldtimeout'].includes(mode))t.timeouts=mode==='timeout'?1:2;
      if(mode==='oldtimeout'){
        Object.assign(room.unified,{lastError:'API 요청 시간 초과',lastErrorCode:'CRACK_TIMEOUT',lastErrorNoAutoRetry:false,retry:{policy:2,at:0}});
        await t.saveRoom(room);
      }
      if(mode==='stale'){
        Object.assign(room.unified,{lastError:'',lastErrorCode:'',lastErrorNoAutoRetry:false});
        await t.saveRoom(room);
      }
      const auto=mode!=='manual';
      if(auto){
        ok(await t.resumeDraft(room)&&t.scheduled.some(s=>!s.force),'old .148 must wake automatically');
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
        if(auto&&!t.calls.length&&t.scheduled.slice(since).some(x=>[1500,3000].includes(x.delay)&&!x.force)){
          await new Promise(resolve=>setTimeout(resolve,3000));await t.run(room);
        }
      };
      if(mode==='manual')await Promise.all([runOnce(),runOnce()]);
      else await runOnce();
      if(people){
        const current=()=>t.getRoom(room.chatId);
        const safe=r=>r.unified.memoryCursor==='u10'&&!slot(r).content.includes('보류된잘못된내용');
        const clean=r=>safe(r)&&!r.unified.lastError&&!r.unified.draft&&!r.unified.heldReplay&&r.unified.observeCursor==='u10';
        if(['timeout','stale','oldtimeout'].includes(mode)){
          ok(clean(await current())&&t.calls.length===1&&!t.reviews&&t.proofReads===(mode==='timeout'?2:1),'one read retry, no second AI');
          return t.calls;
        }
        const checkpoint=await t.readDraft(room);
        ok(checkpoint?.pendingBatch?.data?.observe&&room.unified.retry?.at&&t.proofReads===2&&t.calls.length===1,'paid result retained after two timeouts');
        const parent=room.unified.heldReplay.id;
        const replayTail=mode==='replayTail'||mode==='replayEdit';
        if(replayTail){
          const last=t.history.pop();
          if(mode==='replayEdit')t.history[19]={...t.history[19],content:'변경된 답변'};
          await t.run(room,'retry');
          const wait=await t.readDraft(room),saved=(await current()).unified;
          ok(saved.observeCursor==='a5'&&saved.heldReplay.id===parent&&t.calls.length===1&&!t.reviews&&
            JSON.stringify(wait.pendingBatch)===JSON.stringify(checkpoint.pendingBatch),'keep recovery and paid response');
          if(mode==='replayEdit'){
            ok(saved.lastErrorCode==='WISH_DRAFT_CHANGED'&&saved.draft.restartRequired,'edited recovery source blocked');
            return t.calls;
          }
          ok(wait.phase==='waiting'&&!saved.lastError&&!saved.draft.restartRequired,'recovery also waits on unchanged tail');
          t.history.push({...last,_id:'a11new',content:'다시 쓴 답변'});
          t.scheduled=[];
          rp.U3.observeFrame(room,t.stableFrame([...t.history].reverse()));
          ok(t.scheduled.some(s=>!s.force),'new answer wakes recovery');
        }
        await t.run(room,replayTail?'':'retry');
        const child=await t.readDraft(room);
        ok(t.calls.length===1&&child?.phase==='review','resume paid answer');
        if(mode==='twice'||replayTail){
          t.pass=true;
          await t.run(room);
          ok(t.reviews===1&&t.calls.length===1&&clean(await current()),'one saved response, one review');
          return t.calls;
        }
        // Simulate .149 after the location pass on the saved, verified-scope child.
        const blockChild=async c=>{
          c.reviewHold={...t.copy(d.reviewHold),candidateSignature:t.rawSignature(c.room,c.cog,c.packs),
            packetKey:JSON.stringify(t.groupDraftReviewPackets(c.packets,0).packet)};
          await t.persistDraft(room,c);
          Object.assign(room.unified,{lastError:'보류 항목 2건',lastErrorCode:'WISH_DRAFT_REVIEW_HELD',lastErrorNoAutoRetry:true});
          await t.saveRoom(room);
        };
        if(mode==='mismatch')child.baseRoom.unified.heldReplay.id='another';
        await blockChild(child);
        if(mode==='drift')t.history.splice(12,0,{_id:'ux',role:'user',content:'삽입'},{_id:'ax',role:'assistant',content:'답변'});
        if(mode==='single')t.timeouts=2;
        ok(await t.resumeDraft(room),'nested 5-turn hold must wake automatically');
        await t.run(room);
        if(mode==='mismatch'||mode==='drift'){
          ok(t.calls.length===1&&room.unified.lastErrorCode==='WISH_DRAFT_CHANGED'&&!!await t.readDraft(room)&&
            room.unified.observeCursor==='a5'&&room.unified.heldReplay.id===parent,'wrong root/changed branch pauses with both archives');
          return t.calls;
        }
        const marker=room.unified.heldReplay;
        ok(marker?.id===parent&&marker.maxTurns===2&&marker.goals.observe==='u10'&&
          (await t.getRuntimeRecord(marker.lastArchive))?.draft.reviewHold.issues.length===2,'retain parent and child');
        ok(t.reviews===0&&t.calls.length===2&&t.calls[1].obs.length===2,'shrink after nested hold');
        if(mode==='single'){
          for(const width of [2,1]){
            await t.run(room,'retry');
            const saved=await t.readDraft(room);
            ok(saved.phase==='review'&&saved.packets[0].obs.length===width,'resume smaller checkpoint');
            await blockChild(saved);
            if(width===1){
              ok(!await t.resumeDraft(room)&&!room.unified.draft.locate&&!room.unified.draft.sourceRetry&&
                room.unified.heldReplay.maxTurns===1&&t.calls.length===3,'exhausted single turn has no automatic loop');
              return t.calls;
            }
            t.timeouts=2;await t.run(room);
          }
        }
        for(let i=0;i<2;i++)await t.run(room);
        ok(clean(await current())&&t.calls.map(c=>c.obs.length).join()==='5,2,2,1'&&
          t.calls.slice(1).flatMap(c=>c.obs).join()==='u6,u7,u8,u9,u10','smaller replay ends at original goal');
        return t.calls;
      }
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
    const large=mode.startsWith('drift')&&mode!=='drift';
    if(large)result=await checkDriftingRef(p,mode);
    if(mode.startsWith('reviewRetry'))result=await checkReviewRetry(p,mode,result);
    if(mode.startsWith('citation'))result=await checkCitationRetry(p,mode);
    console.log(large?'PASS held 15/10':'PASS held 10/5',mode,JSON.stringify(result||[]));
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const mode of (process.env.HOLD_CASE||"auto manual fail abort insert edit lateInsert offset new timeout stale oldtimeout twice replayTail replayEdit compact nested single mismatch drift pendingTail pendingReplace pendingDelete pendingSwitch pendingOoc reviewRetry reviewRetryChanged reviewRetryReroll reviewRetryInsert reviewRetryAppend reviewRetryKept reviewRetryAmbiguous reviewRetryBranch citationThreadCross citationThreadMixed citationThreadShape citationThreadFixed citationThreadNegation citationThreadOther citationThreadSwitch citationOther citationReplay citationSwitch citationCorrect driftRef driftReroll driftAmbiguous driftMemory driftKept driftHistory driftHistoryReplay driftDuring").split(" "))await check(b,mode)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
