'use strict';
// Offline smoke/regression test. No provider calls or real conversations.
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
const slots={
  state:{id:'currentState',content:'## 1. 장소\n마을\n\n## 2. 시간\n새벽',chg:'## 1. 오늘\n부두\n\n## 2. 시간\n새벽',fold:'st-0',action:'stEdit',arg:'0'},
  log:{id:'logSummary',content:'[2026년 1월 1일｜약속]\n등대\n\n[2026년 2월 2일｜출항]\n항구',chg:'[2026년 1월 2일｜마을]\n새 집\n\n[2026년 2월 2일｜출항]\n항구',fold:'lg-0',action:'lgEdit',arg:'0'},
  char:{id:'character-qa',title:'하린',content:'안내인',aliases:['린'],fold:'ch-character-qa',action:'charEdit',arg:'character-qa'},
  extra:{id:'extra-qa',title:'규칙',content:'존댓말',action:'xEdit',arg:'extra-qa'}
};
async function check(b,story){
  const p=await page(b,{width:story?320:390,height:830,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  const failures=[];
  try{
    p.setDefaultTimeout(12000);
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.context().setOffline(true);
    p.removeAllListeners('dialog');
    p.on('dialog',async d=>{
      if(d.type()==='confirm' && d.message().includes('삭제'))await d.accept();
      else await d.dismiss();
    });
    if(story)await run(p,'m');
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.testMem={storageWrites,saveRoom,makeDynamicSlot,WUI,APP,restore:()=>localRestoreEpoch++};'));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    // Wait on the selected UI operation itself. Toast notifications may be deduplicated.
    await p.evaluate(()=>{
      testMem.finishes=0;
      for(const key of ['save','remove']){
        const original=rp.WUI_ADAPTER[key];
        rp.WUI_ADAPTER[key]=async function(...args){
          try{return await original.apply(this,args);}
          finally{testMem.finishes++;}
        };
      }
    });
    const act=(key,arg)=>p.locator('#wish-rp-root [data-act="'+key+'"]'+(arg===undefined?'':'[data-arg="'+arg+'"]')).first();
    const tap=(...args)=>act(...args).tap();
    const field=name=>p.locator('.m3-sheet [data-bind$=".'+name+'"]').last();
    const firstDraft='이전 편집창의 초안';
    const update=async(id,patch)=>p.evaluate(async([id,patch])=>{
      const r=rp.state.currentRoom;let slot=r.slots.find(s=>s.id===id);
      if(!slot){slot={...testMem.makeDynamicSlot(id.startsWith("character-")?"character":"extra",patch.title),id};r.slots.push(slot);}
      Object.assign(slot,patch);
      await testMem.saveRoom(r);
      testMem.WUI.paint();
    },[id,patch]);
    const snapshot=()=>p.evaluate(async()=>{
      const r=rp.state.currentRoom;
      const stored=await new Promise((resolve,reject)=>{
        const q=rp.state.db.transaction(testMem.APP.storeName).objectStore(testMem.APP.storeName).get(r.chatId);
        q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
      });
      const view=room=>[room.slots,room.deletedCharacterKeys,room.autoLogExcludedKeys,room.autoLogPinnedKeys,room.manualLogSelectedKeys];
      return [view(r),view(stored)];
    });
    await p.evaluate(async data=>{
      const r=rp.state.currentRoom;
      for(const [kind,{id,title,content,aliases}] of Object.entries(data)){
        let slot=r.slots.find(s=>s.id===id);
        if(!slot){
          slot={...testMem.makeDynamicSlot(kind==='char'?'character':'extra',title),id,aliases:aliases||[]};
          r.slots.push(slot);
        }
        slot.content=content;
      }
      await testMem.saveRoom(r);
      testMem.WUI.paint();
    },slots);
    const round=async(kind,mode,patch,raw=false)=>{
      const normal=!patch;
      const other=kind==='char'?slots.extra:slots.char;
      const row=slots[kind],label=[kind,raw?'raw':'card',mode,normal?'control':typeof patch==='string'?patch:Object.keys(patch).join('+')].join(' ');
      const reset={content:row.content,...(row.title?{title:row.title}:{}),...(row.aliases?{aliases:row.aliases}:{})};
      await update(row.id,reset);
      if(raw){
        if(kind==='log')await p.locator('[data-key="log-more"] summary').tap();
        await tap('raw',kind);
      }else{
        if(row.fold){
          const fold=p.locator('[data-open="'+row.fold+'"]');
          if(!await fold.evaluate(e=>e.open))await fold.locator('summary').tap();
        }
        await tap(row.action,row.arg);
      }
      const draft=field(raw||row.title?'content':'body');
      const text=raw?row.content+' '+firstDraft:firstDraft;
      await draft.fill(text);
      if(normal&&kind==='char'){await field('title').fill('주희');await field('aliases').fill('희, 우주');}
      if(raw)assert.equal(await act('eDel').count(),0,'Raw fields have no whole-slot deletion action');
      if(mode==='delete')await tap('eDel');
      if(normal)await update(other.id,{content:'다른 항목의 변경'});
      else if(patch==='restore')await p.evaluate(()=>testMem.restore());
      else if(patch==='reopen'){
        await p.locator('.m3-dialog').tap({position:{x:3,y:3}});
        await act('eSave').waitFor({state:'detached'});
        await p.evaluate(()=>testMem.restore());
        await tap(row.action,row.arg);
        assert.equal(await draft.inputValue(),text);
      }else if(patch==='abort'){
        await p.evaluate(()=>{
          const put=IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put=function(v,...args){
            if(this.name===testMem.APP.storeName){
              IDBObjectStore.prototype.put=put;
              testMem.aborted=true;
              this.transaction.abort();
              return;
            }
            return put.call(this,v,...args);
          };
        });
      }else await update(row.id,patch);
      const before=await snapshot(),previous=await p.evaluate(()=>testMem.finishes);
      await tap(mode==='save'?'eSave':'cfOk');
      await p.waitForFunction(n=>testMem.finishes>n,previous);
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const after=await snapshot(),open=await act('eSave').isVisible();
      if(!story&&kind==='state'&&mode==='save'&&patch?.content&&!raw&&process.env.AD_SCREENSHOTS){
        await p.waitForTimeout(270);
        await p.screenshot({path:process.env.AD_SCREENSHOTS+'/stale.png',scale:'css'});
      }
      const report=[];
      if(normal){
        if(open)report.push('did not close');
        for(const [i,view] of after.entries()){
          const item=view[0].find(s=>s.id===row.id);
          if(view[0].find(s=>s.id===other.id)?.content!=='다른 항목의 변경')report.push('unrelated card lost');
          if(mode==='save'){
            if(!item?.content?.includes(text))report.push('did not store '+i);
            if(kind==='char'&&(item?.title!=='주희'||item?.aliases.join('/')!=='희/우주'))report.push('character title/aliases not stored');
          }else if(row.title?!!item:(!item?.content?.includes(kind==='log'?'항구':'새벽')||item.content.includes(kind==='log'?'등대':'마을'))){
            report.push('wrong delete '+i);
          }
        }
      }else{
        if(patch==='abort')assert(await p.evaluate(()=>testMem.aborted));
        if(!open||await draft.inputValue()!==text)report.push('draft lost');
        for(const [i,where] of ['live','storage'].entries())
          if(JSON.stringify(before[i])!==JSON.stringify(after[i]))report.push(where+' changed');
      }
      if(report.length)failures.push(label+' '+report.join(', '));
      console.log(story?'story':'character',label,report.join(', ')||'OK');
      if(open)await p.locator('.m3-sheet footer [data-act=closeDlg]').last().tap();
      await act('eSave').waitFor({state:'detached'});
    };
    await p.locator('.m3-bottomnav [data-arg=memory]').tap();
    // The confirmed first item must not follow its numeric position while storage waits.
    await tap('memSub','state');
    const group=p.locator('[data-open="st-0"]');
    if(!await group.evaluate(e=>e.open))await group.locator('summary').tap();
    const initial=await snapshot();
    await p.evaluate(()=>{
      const writes=testMem.storageWrites,id=rp.state.currentRoom.chatId;
      testMem.barrier=new Promise(resolve=>{testMem.resume=resolve;});
      writes.set(id,testMem.barrier);
      const remove=rp.WUI_ADAPTER.act.stDel;
      rp.WUI_ADAPTER.act.stDel=async function(...args){
        try{return await remove.apply(this,args);}finally{testMem.settled=true;}
      };
    });
    await tap('stDel','0');
    await p.waitForFunction(()=>testMem.storageWrites.get(rp.state.currentRoom.chatId)!==testMem.barrier);
    const changed=await p.evaluate(()=>{
      const slot=rp.state.currentRoom.slots.find(x=>x.id==='currentState');
      slot.content='## 1. 새 카드\n바다\n\n'+slot.content;
      testMem.resume();
      return slot.content;
    });
    await p.waitForFunction(()=>testMem.settled);
    const [live,stored]=await snapshot();
    assert.equal(live[0].find(x=>x.id==='currentState').content,changed,'stale list delete must keep the new first card');
    assert.deepEqual(stored,initial[1],'stale list delete must not write an altered room');
    for(const k of ['state','log']){
      await tap('memSub',k);
      if(k==='state'){
        await round(k,'save','abort');
        await round(k,'delete','restore');
        await round(k,'save','reopen');
      }
      const patch={content:slots[k].chg};
      await round(k,'save',patch);await round(k,'delete',patch);await round(k,'save',patch,true);
      await round(k,'save');await round(k,'delete');await round(k,'save',null,true);
    }
    await tap('memoryGroup','rules');
    await round('extra','save',{content:'말투 제한 없음'});await round('extra','delete',{title:'새 규칙'});
    await round('extra','save');await round('extra','delete');
    await p.locator('.m3-bottomnav [data-arg=cognition]').tap();
    await tap('cogSub','char');
    for(const mode of ['save','delete']){
      for(const patch of [{content:'작가'},{title:'채린'},{aliases:['채','린']}])await round('char',mode,patch);
    }
    await round('char','save');await round('char','delete');
    await update(slots.char.id,{content:slots.char.content,title:slots.char.title});
    const fold=p.locator('[data-open="ch-character-qa"]');
    if(!await fold.evaluate(e=>e.open))await fold.locator('summary').tap();
    await tap('charEdit',slots.char.id);
    await field('content').fill('다른 분기로 이동한 뒤 남은 창');
    const outcome=await p.evaluate(async()=>{
      const r=rp.state.currentRoom,url=location.href,previous=testMem.finishes;
      history.pushState({},'',location.pathname+'?branchId=other');
      document.querySelector('.m3-sheet [data-act=eSave]').click();
      while(testMem.finishes===previous)await new Promise(resolve=>requestAnimationFrame(resolve));
      history.replaceState({},'',url);
      const stored=await new Promise((ok,err)=>{
        const req=rp.state.db.transaction(testMem.APP.storeName).objectStore(testMem.APP.storeName).get(r.chatId);
        req.onsuccess=()=>ok(req.result);req.onerror=()=>err(req.error);
      });
      return stored.slots.find(x=>x.id==='character-qa')?.content;
    });
    assert.equal(outcome,slots.char.content,'branch transition must invalidate an old save');
    assert.deepEqual(p.errors,[]);
    return failures;
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{const errors=[];for(const story of [false,true])errors.push(...await check(b,story));assert.deepEqual(errors,[]);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
