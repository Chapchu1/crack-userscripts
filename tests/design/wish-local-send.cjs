// Run the userscript's real carrier preparation, server read-back and socket handler offline.
'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
const base='기본 지침 유지', light='금요일 저녁의 약속', train='열차 시간은 열두 시';
const old='a'.repeat(24);

async function check(b,mode){
  const story=mode==='reroll';
  const p=await page(b,{path:story?'/stories/'+C+'/episodes/'+R:undefined});
  try {
    // fixture.cjs fulfills every navigation locally. Disable connectivity in Chromium too,
    // before evaluating any userscript. The mocks below never fall back to native I/O.
    await p.context().setOffline(true);
    assert.equal(await p.evaluate(()=>navigator.onLine),false);
    await p.evaluate(({R,old,mode,light})=>{
      const row=(_id,role,content)=>({_id,role,content,chatId:R});
      const messages=[row('abcdefabcdefabcdefabcdef','assistant','바람이 불어왔다.'),
        row('bcd123abcdefabcdefabcdef','user','기차역으로 가자.'),row(old,'assistant','첫 장면')];
      const carrier=messages.at(-1);
      const mock=window.mock={carrier,events:[],unexpected:[],sent:[]};
      window.WebSocket=class extends EventTarget {
        static OPEN=1;
        readyState=1;
        send(frame){
          mock.events.push('send');
          mock.sent.push({frame,content:carrier.content});
        }
      };
      const serve=async (method,url,data)=>{
        const u=new URL(url,location.href);
        let status=200,result={items:[],chats:[],messages:[],hasNext:false};
        const allowed=['crack-api.wrtn.ai','contents-api.wrtn.ai'].includes(u.hostname);
        const route=allowed&&u.pathname.split('/'+R+'/messages')[1];
        const msg=route&&messages.find(m=>route==='/'+m._id);
        if(method==='GET'&&route===''){
          mock.events.push('list');
          result={messages,hasNext:false,nextCursor:null};
          if(mode.startsWith('lag')&&carrier.content.includes(light)){
            mock.reads=(mock.reads||0)+1;
            if(mock.reads===1||mode==='lag-stuck')
              result.messages=messages.map(m=>m===carrier?{...m,content:mock.before}:m);
            else if(mode==='lag-move')history.replaceState(null,'',location.pathname+'?branchId=other');
          }
          if(['change','server','branch'].includes(mode)&&carrier.content.includes(light)&&!mock.changed){
            // Race the final server read after the previous PATCH was verified.
            if(mode==='change'){
              const key=mock.key+':cards',cfg=JSON.parse(GM_getValue(key));
              GM_setValue(key,JSON.stringify({...cfg,enabled:false,revision:crypto.randomUUID()}));
            }else if(mode==='branch')history.replaceState(null,'',location.pathname+'?forkId=another');
            else carrier.content=carrier.content.replace(light,'수정된 약속');
            mock.changed=true;
          }
        }else if(method==='GET'&&msg){
          mock.events.push('detail');
          result=msg;
        }else if(method==='PATCH'&&msg===carrier){
          const raw=data instanceof Blob?new TextDecoder('utf-16le').decode(await data.arrayBuffer()):data;
          const {message}=JSON.parse(raw);
          if(['413','500'].includes(mode)&&message.includes(light))status=Number(mode);
          else {
            mock.before=carrier.content;
            carrier.content=message;
            // A background tick queued while the real send owns the carrier lease.
            if(mode==='tick'&&message.includes(light)&&!mock.tick)
              mock.tick=sendTest.checkPendingRoom(rp.state.currentRoom);
          }
          mock.events.push({status,message});
          result=carrier;
        }else if(method==='GET'&&['api.frankfurter.app','open.er-api.com','api.exchangerate-api.com'].includes(u.hostname)){
          // Stub the existing UI's exchange-rate lookup and both alternate providers.
          return {status,responseText:JSON.stringify({rates:{KRW:1300}})};
        }else if(method!=='GET'||!allowed) {
          mock.unexpected.push([method,u.hostname,u.pathname]);
          status=400;
        }
        return {status,responseText:JSON.stringify({result:status===200?'SUCCESS':'ERROR',data:result})};
      };
      window.fetch=async(url,opts={})=>{
        const {status,responseText}=await serve(opts.method||'GET',url,opts.body);
        return new Response(responseText,{status,headers:{'Content-Type':'application/json'}});
      };
      GM.xmlHttpRequest=window.GM_xmlhttpRequest=opts=>{
        serve(opts.method,opts.url,opts.data).then(opts.onload,opts.onerror);
        return {abort(){}};
      };
    },{R,old,mode,light});
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);',
      '$& window.sendTest={L:WishLocal,checkPendingRoom,armInjection,restorePending,withCarrierOperation,reconcileStableCarrier,sharedPendingSends,close:()=>WUI.close()};'));
    await p.waitForFunction(()=>rp.state.routeReady);
    const r=await p.evaluate(async({mode,base,R,light,train})=>{
      const {L,armInjection,withCarrierOperation,reconcileStableCarrier,sharedPendingSends,close}=sendTest;
      close();
      const room=rp.state.currentRoom, sc=await L.scope(room);
      mock.key=sc.key;
      const cfg=L.load(sc);
      const card=(id,title,text)=>({id,source:'manual',title,text,keywords:[]});
      const saved=await L.write(sc,cfg,{...cfg,enabled:true,cards:[card('l','등대',light),card('t','기차역',train)]});
      Object.assign(room.slots.find(s=>s.group==='extra'),{enabled:true,content:base});
      await armInjection(room);
      const original=mock.carrier.content;
      let seeded;
      if(['reroll','disabled','poll','missing'].includes(mode)){
        rp.state.recallDraftByApiChatId.set(R,'등대로 가자.');
        await withCarrierOperation(room,()=>reconcileStableCarrier(room,'before-send',null,{localQuery:'등대'}));
        seeded=mock.carrier.content;
        if(mode==='disabled')await L.write(sc,saved,{...saved,enabled:false});
      }
      mock.events.length=0;
      const event=mode==='reroll'?'reroll':'send';
      const payload={chatId:R};
      if(mode!=='missing')payload.message='등대로 가자.';
      const frame='42'+(mode==='reroll'?'/v3/chats,':'/character-chats,')+'5'+JSON.stringify([event,payload]);
      if(mode==='poll')await withCarrierOperation(room,()=>reconcileStableCarrier(room,'poll'));
      else{
        new WebSocket().send(frame);
        const task=sharedPendingSends().get(R);
        if(!task)throw Error('Missing socket preparation');
        await task;
        if(mock.tick)await mock.tick;
      }
      const pending=room.pending;
      return {frame,original,seeded,content:mock.carrier.content,events:mock.events,unexpected:mock.unexpected,sent:mock.sent,
        changed:mock.changed,log:L.last.get(sc.key),local:pending?.localWish?.items?.map(i=>i.slotId),
        verified:pending?.verified,plan:pending?.items.map(i=>i.slotId),draft:document.querySelector('#compose textarea').value};
    },{mode,base,R,light,train});
    assert.deepEqual(r.unexpected,[],mode);
    assert.deepEqual(p.errors,[]);
    assert(r.original.startsWith('첫 장면\n')&&r.original.includes(base)&&!r.original.includes(light)&&!r.original.includes(train));
    assert.deepEqual(r.plan,['extra-default'],'supplements must stay out of the saved plan');
    assert.equal(r.verified,true);
    if(['reroll','disabled','poll','missing'].includes(mode))assert(r.seeded.includes(light),'missing prior turn');
    const patches=r.events.filter(e=>e.status);
    if(['413','500'].includes(mode)){
      assert(patches.length>=2&&patches.slice(0,-1).every(e=>e.status===Number(mode)&&e.message.includes(light)&&e.message.includes(base)));
      assert.equal(r.log.titles.length,0);
      assert.match(r.log.why.join(' '),/용량/);
    }else assert.equal(patches.length,1,mode);
    const write=patches.at(-1);
    assert.equal(write.status,200);
    const after=r.events.slice(r.events.lastIndexOf(write)+1);
    assert.equal(after[0],'detail','verify the accepted message');
    if(['change','server','branch','lag-move','lag-stuck'].includes(mode)){
      if(!mode.startsWith('lag'))assert.equal(r.changed,true);
      assert.deepEqual(r.sent,[],'no dispatch after a concurrent edit');
      assert.equal(r.log,undefined);
      assert.equal(r.draft,'등대로 가자.');
      if(mode==='change'){
        const restored=await p.evaluate(async()=>{
          const room=rp.state.currentRoom;
          await sendTest.restorePending(room);
          return {pending:room.pending,content:mock.carrier.content,sent:mock.sent};
        });
        assert.deepEqual(restored,{pending:null,content:'첫 장면',sent:[]});
      }
    }else{
      assert.equal(write.message,r.content);
      if(mode==='poll')assert.deepEqual(r.sent,[]);
      else{
        assert.deepEqual(r.sent,[{frame:r.frame,content:r.content}],'send the original frame only once');
        assert.deepEqual(after.slice(-2),['list','send'],'check the latest messages before dispatch');
      }
      if(['normal','reroll','lag','tick'].includes(mode)){
        const [selected,other]=story?[train,light]:[light,train];
        assert.equal(r.content.split(selected).length,2);
        assert(!r.content.includes(other));
        assert(r.content.includes(base)&&r.content.indexOf(selected)<r.content.indexOf(base));
        assert.equal(r.content.split('RP_CONTEXT_MANAGER_START').length,2);
        assert.equal(r.content.split('RP_CONTEXT_MANAGER_END').length,2);
        assert.deepEqual(r.local,[story?'local:t':'local:l']);
        assert.equal(r.log.titles.length,1);
      }else{
        assert.equal(r.local,undefined);
        assert.equal(r.content,r.original,'restore the precise original injection');
      }
    }
    console.log('Wish local send OK',mode);
  }finally{await p.close();}
}

(async()=>{
  const b=await browser();
  try{
    for(const mode of ['tick','lag','lag-move','lag-stuck','normal','413','500','reroll','disabled','poll','change','server','branch','missing'])await check(b,mode);
  }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
