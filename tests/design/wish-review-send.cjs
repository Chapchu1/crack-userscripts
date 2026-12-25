// Submit a real correction, then enter the actual WebSocket send path offline.
'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
let b;
before(async()=>{b=await browser();});
after(async()=>{await b?.close();});

const id='abcdefabcdefabcdefabcdef',other='e'.repeat(24);
const original='폐역 입구에 도착했다.',corrected='등대 입구에 도착했다.';
const priorCard='폐역 열쇠 표식은 적색이다.',currentCard='등대 열쇠 표식은 은빛이다.';
const draft='열쇠 위치를 알려줘.';
const frameFor=rid=>'42/character-chats,5'+JSON.stringify(['send',{chatId:rid,message:draft}]);

async function setup(p,mode){
  await p.context().setOffline(true);
  await p.evaluate(({id,R,other,original,corrected,mode})=>{
    const row=(_id,role,content)=>({_id,role,content,chatId:R});
    const answer=row(id,'assistant',original),carrier=row('a'.repeat(24),'assistant','첫 장면');
    const rows=[answer,row('b'.repeat(24),'user','길을 걷는다.'),carrier];
    const mock=window.mock={answer,carrier,sent:[],writes:[],reads:[],phase:'review'};
    document.querySelector('[data-role=assistant] .wrtn-markdown p').textContent=original;
    window.WebSocket=class extends EventTarget{
      static OPEN=1;
      readyState=1;
      send(frame){mock.sent.push({frame,carrier:carrier.content});}
    };
    async function serve(method,url,data){
      const u=new URL(url,location.href),limit=Number(u.searchParams.get('limit'));
      const path=u.pathname.split('/'+R+'/messages')[1];
      const hit=rows.find(r=>path==='/'+r._id);
      let result={items:[],messages:[],chats:[],hasNext:false};
      if(method==='PATCH'){
        const raw=data instanceof Blob?new TextDecoder('utf-16le').decode(await data.arrayBuffer()):data;
        const {message}=JSON.parse(raw);
        mock.writes.push({id:hit?._id,message,phase:mock.phase});
        if(mode==='in-flight'&&hit===answer)
          await new Promise(resolve=>{mock.releasePatch=resolve;});
        if(hit)hit.content=message;
        result=hit||{};
      }else if(method==='GET'&&(hit||path==='')){
        let content=answer.content;
        const newer=mock.phase==='send'&&!hit&&(mode==='new-head'&&limit===20||
          mode==='lag-head'&&mock.staleDetail&&limit===50);
        if(content===corrected){
          // The verification can see a newer small window than the ordinary
          // 50-row list. Two identical reads of the old list are still stale.
          if(['cache','new-head'].includes(mode)&&!hit&&limit===50)content=original;
          if(['unverified','other-room','reroll'].includes(mode)||mode==='late'&&mock.phase==='review')content=original;
          if(mock.phase==='send'){
            if(mode==='rollback')content=original;
            if(['lag','lag-head','lag-armed'].includes(mode)){
              if(mode==='lag-armed'&&!hit&&limit===50&&!mock.staleDetail)content=original;
              if(hit===answer&&!mock.staleDetail){mock.staleDetail=true;content=original;}
            }
            if(mode==='draft-conflict'){
              content=original;
              if(hit===answer)document.querySelector('#compose textarea').value='새로 입력한 내용';
            }
            if(mode==='conflict'&&hit===answer)content='다른 사람이 고쳤다.';
            if(mode==='conflict'&&!hit)content=original;
          }
          if(!hit||hit===answer)mock.reads.push({phase:mock.phase,limit:hit?'detail':limit,content,newer});
        }
        const current=m=>m===answer?{...m,content}:m;
        result=hit?current(hit):{messages:rows.map(current),hasNext:false,nextCursor:null};
        if(newer)result.messages.unshift(row('d'.repeat(24),'user','다른 화면에서 이미 보냈다.'));
      }else if(u.pathname.includes('/'+other+'/messages')){
        const messages=rows.map(r=>({...r,chatId:other,content:r===answer?original:r.content}));
        result={messages,hasNext:false,nextCursor:null};
      }
      return {status:200,responseText:JSON.stringify({result:'SUCCESS',data:result})};
    }
    window.fetch=async(url,o={})=>{
      const response=await serve(o.method||'GET',url,o.body);
      return new Response(response.responseText,{status:response.status});
    };
    GM.xmlHttpRequest=window.GM_xmlhttpRequest=o=>{
      serve(o.method,o.url,o.data).then(o.onload,o.onerror);
      return {abort(){}};
    };
  },{id,R,other,original,corrected,mode});
  await run(p,'rp',undefined,s=>s
    .replace('WUI=createWishUI(WUI_ADAPTER);',
      '$& window.sendTest={L:WishLocal,armInjection,sharedPendingSends,close:()=>WUI.close()};')
    .replace('WSUITE.coreRefiner=',
      'window.review={normalizeMessage,normalizeReviewResult,showCorrectionConfirm,chatStateKey};$&'));
  await p.waitForFunction(()=>rp.state.routeReady);
  const armed=['current','cache','lag-armed','rollback','new-head'].includes(mode);
  await p.evaluate(async({armed,priorCard,currentCard})=>{
    const {L,armInjection,close}=sendTest;
    close();
    const room=rp.state.currentRoom;
    if(armed){
      // Both cards share one word in the outgoing draft. Only the corrected
      // scene supplies the second word needed to select the silver key.
      const sc=await L.scope(room),cfg=L.load(sc);
      const card=(id,title,text)=>({id,source:'manual',title,text,keywords:[]});
      await L.write(sc,cfg,{...cfg,enabled:true,cards:[
        card('station','북쪽 단서',priorCard),card('tower','남쪽 단서',currentCard)
      ]});
      Object.assign(room.slots.find(s=>s.group==='extra'),{enabled:true,content:'기본 지침 유지'});
      await armInjection(room);
    }
    if(!!room.pending!==armed)throw Error('unexpected carrier setup');
  },{armed,priorCard,currentCard});
  await p.waitForSelector('#wish-rp-root > .m3-overlay',{state:'detached'});
  await p.evaluate(corrected=>{
    const target=review.normalizeMessage(structuredClone(mock.answer));target.reviewScope=review.chatStateKey();
    const parsed=review.normalizeReviewResult({reason:'약속 장소',replacements:[{from:'폐역',to:'등대'}]});
    review.showCorrectionConfirm({target,corrected,reason:parsed.reason,parsed}).then(ok=>{mock.approved=ok;});
  },corrected);
  const dialog=p.locator('#wish-rpcore-refiner-confirm');
  await dialog.locator('[data-act=apply]').tap();
  if(mode==='in-flight'){
    await p.waitForFunction(()=>!!mock.releasePatch);
    await p.evaluate(({frame,rid})=>{
      new WebSocket().send(frame);
      mock.attempt=sendTest.sharedPendingSends().get(rid);
      mock.releasePatch();
    },{frame:frameFor(R),rid:R});
    await p.evaluate(()=>mock.attempt);
  }
  const pending=['unverified','other-room','reroll','late'].includes(mode);
  if(pending){
    await dialog.locator('[data-stale]').waitFor({state:'visible'});
    await dialog.locator('[data-close]').tap();
  }
  await dialog.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>mock.approved),!pending);
  if(mode==='in-flight'){
    // Completing the correction must never release an earlier attempted send.
    assert.equal(await p.evaluate(()=>mock.sent.length),0);
    assert.equal(await p.locator('#compose textarea').inputValue(),draft);
  }
}

async function check(mode){
  const p=await page(b);
  p.setDefaultTimeout(12500);
  try{
    await setup(p,mode);
    const rid=mode==='other-room'?other:R;
    if(rid!==R){
      await p.evaluate(path=>{
        history.pushState({},'',path);
        document.body.append('방 전환');
      },'/characters/'+C+'/chats/'+rid);
      await p.waitForFunction(r=>rp.state.routeReady&&rp.state.currentRoom?.chatId===r,rid);
    }
    const reroll=mode==='reroll';
    const frame=reroll?'42/character-chats,5'+JSON.stringify(['reroll',{chatId:rid}]):frameFor(rid);
    const state=await p.evaluate(async({frame,rid,reroll,draft})=>{
      mock.phase='send';
      // A normal send clears the composer. A reroll leaves an unrelated draft alone.
      document.querySelector('#compose textarea').value=reroll?draft:'';
      new WebSocket().send(frame);
      await sendTest.sharedPendingSends().get(rid);
      return {sent:mock.sent,reads:mock.reads,writes:mock.writes,draft:document.querySelector('#compose textarea').value};
    },{frame,rid,reroll,draft});
    assert.deepEqual(state.writes.filter(w=>w.id===id),[{id,message:corrected,phase:'review'}]);
    const blocked=['lag-head','draft-conflict','rollback','unverified','conflict','reroll','new-head'].includes(mode);
    if(blocked){
      assert.equal(state.sent.length,0,'never dispatch from unconfirmed or conflicting history');
      assert.equal(state.draft,mode==='draft-conflict'?'새로 입력한 내용':draft,'recover unsent text without overwriting new input');
    }else{
      assert.deepEqual(state.sent.map(s=>s.frame),[frame]);
      if(['current','cache','lag-armed'].includes(mode)){
        assert(state.sent[0].carrier.includes(currentCard),'the new scene must select the corrected supplement');
        assert(!state.sent[0].carrier.includes(priorCard));
        assert.equal(state.writes.filter(w=>w.phase==='send').length,1,'one supplement update');
      }
    }
    if(['lag','lag-armed'].includes(mode)){
      const sentReads=state.reads.filter(r=>r.phase==='send'&&r.limit==='detail');
      assert(sentReads.some(r=>r.content===original)&&sentReads.some(r=>r.content===corrected),'fresh proof after stale detail');
      assert(sentReads.length<=4,'bounded verification');
    }
    if(mode==='lag-head')assert(state.reads.some(r=>r.newer),'new head detected on recheck');
    if(mode==='cache'){
      assert(state.reads.some(r=>r.limit===50&&r.content===original));
      assert(state.reads.some(r=>r.phase==='send'&&r.content===corrected),'reconfirm the correction for this send');
    }
    if(mode==='new-head'){
      assert(state.reads.some(r=>r.newer),'the fresh window contains a newer unanswered user message');
      assert(!state.writes.some(w=>w.phase==='send'),'do not inject into a conversation that advanced');
    }
    if(mode==='late'){
      const fresh=state.reads.filter(r=>r.phase==='send'&&r.content===corrected);
      assert(fresh.some(r=>r.limit==='detail')&&fresh.some(r=>typeof r.limit==='number'),
        'verify the late correction in both views before dispatch');
      assert.equal(state.writes.length,1,'a late acknowledgement must not replay the correction');
    }
    assert(!state.writes.some(w=>w.message.includes(priorCard)),'do not inject the obsolete scene');
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
}

for(const mode of ['lag','lag-armed','lag-head','draft-conflict','current','cache','rollback','unverified','conflict','other-room','in-flight','reroll','late','new-head']){
  test('next send after response correction · '+mode,()=>check(mode));
}
