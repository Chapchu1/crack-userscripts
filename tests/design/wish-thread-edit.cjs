'use strict';
// Offline test of the manager's real sheet actions and IndexedDB transactions.
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
const kinds=['promise','schedule','goal','mystery','danger','foreshadow','other'];
async function check(b,story,archive=false){
  const p=await page(b,{width:story?320:390,height:830,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  p.setDefaultTimeout(12000);
  try{
    await p.context().setOffline(true);
    await p.emulateMedia({reducedMotion:'reduce'});
    const act=(name,arg)=>p.locator('#wish-rp-root [data-act="'+name+'"]'+(arg==null?'':'[data-arg="'+arg+'"]')).last();
    const tap=(...args)=>act(...args).tap();
    const field=k=>p.locator('.m3-sheet [data-bind$=".'+k+'"]').last();
    const start=async()=>{
      if(story)await run(p,'m');
      await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);',`$&
        window.thTest={APP,saveRoom,storageWrites,WUI,finished:0};
        for(const k of ['save','remove']){
          const f=WUI_ADAPTER[k];
          WUI_ADAPTER[k]=async function(...args){try{return await f.apply(this,args);}finally{thTest.finished++;}};
        }`));
      await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
      await p.locator('.m3-bottomnav [data-arg=memory]').tap();
      await tap('memSub','threads');
      await act('thNew').waitFor();
    };
    const rows=()=>p.evaluate(()=>rp.state.currentRoom.threads||[]);
    const dbRows=(roomId)=>p.evaluate(id=>new Promise((ok,fail)=>{
      const q=rp.state.db.transaction(thTest.APP.storeName).objectStore(thTest.APP.storeName).get(id||rp.state.currentRoom.chatId);
      q.onsuccess=()=>ok(q.result?.threads||[]);q.onerror=()=>fail(q.error);
    }),roomId);
    const open=async(id,button)=>{
      const card=p.locator('[data-open="th-'+id+'"]');
      if(!await card.evaluate(el=>el.open))await card.locator('summary').tap();
      await tap(button,id);
    };
    const submit=async(button='eSave')=>{
      const before=await p.evaluate(()=>thTest.finished);
      await tap(button);
      await p.waitForFunction(n=>thTest.finished>n,before);
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    };
    const shot=async file=>{
      if(!story&&process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/'+file+'.png',scale:'css'});
    };
    const queueSave=async(action=()=>tap('eSave'))=>{
      const old=await p.evaluate(()=>new Promise(resolve=>{
        const room=rp.state.currentRoom;
        thTest.lock='wish-rp-room:ai:'+room.apiChatId;
        navigator.locks.request(thTest.lock,()=>new Promise(release=>{
          thTest.release=release;
          resolve({roomId:room.chatId,finished:thTest.finished});
        }));
      }));
      await action();
      await p.waitForFunction(async()=>(await navigator.locks.query()).pending.some(q=>q.name===thTest.lock));
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      return old;
    };
    const testPendingInput=async (value,action)=>{
      const job=await queueSave(action);
      const title=field('title');
      await title.scrollIntoViewIfNeeded();
      const box=await title.boundingBox();
      await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
      await p.keyboard.insertText('대기 중인 다른 제목');
      const pending=await title.inputValue();
      await p.evaluate(()=>thTest.release());
      await p.waitForFunction(n=>thTest.finished>n,job.finished);
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.equal(pending,value,'A pending save must not silently accept a second title');
    };
    await start();
    if(archive==='concurrent'){
        // An unrelated save queued after the thread edit must keep its own fields.
      await tap('thNew');await field('title').fill('다음 항해');
      const before=await p.evaluate(()=>{
        const r=rp.state.currentRoom;
        thTest.held=new Promise(resolve=>{thTest.resume=resolve;});
        thTest.storageWrites.set(r.chatId,thTest.held);
        return thTest.finished;
      });
      await tap('eSave');
      await p.waitForFunction(()=>thTest.storageWrites.get(rp.state.currentRoom.chatId)!==thTest.held);
      await p.evaluate(async()=>{
        const saving=rp.WUI_ADAPTER.bind['state.inject'](false);
        thTest.resume();await saving;
      });
      await p.waitForFunction(n=>thTest.finished>n,before);
      const states=await p.evaluate(async()=>{
        const r=rp.state.currentRoom;
        const stored=await new Promise((ok,fail)=>{
          const q=rp.state.db.transaction(thTest.APP.storeName).objectStore(thTest.APP.storeName).get(r.chatId);
          q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
        });
        return [r,stored].map(v=>[v.threads.at(-1).title,v.injectionPolicy.currentStateEvery,v.slots.find(s=>s.id==='currentState').enabled]);
      });
      assert.deepEqual(states,[['다음 항해',0,false],['다음 항해',0,false]],'Thread write must not revert an unrelated toggle');
      assert.deepEqual(p.errors,[]);return;
    }
    if(archive==='delete'){
      await p.evaluate(async()=>{
        const r=rp.state.currentRoom;
        r.threads=[{id:'letter',title:'편지 쓰기',kind:'goal',origin:'manual',status:'open'}];
        await thTest.saveRoom(r);thTest.WUI.paint();
      });
      const before=await dbRows();
      p.removeAllListeners('dialog');
      let accept=false;
      const dialogs=[];
      p.on('dialog',async d=>{
        dialogs.push(d.type());
        if(accept&&d.type()==='confirm'&&d.message().includes('서사 고리를 삭제'))await d.accept();
        else await d.dismiss();
      });
      await open('letter','thDel');
      assert.deepEqual(await dbRows(),before,'Cancel list deletion');
      accept=true;
      await queueSave(()=>open('letter','thDel'));
      await p.evaluate(async()=>{
        const r=rp.state.currentRoom;
        r.threads=[{...r.threads[0],title:'이미 바뀐 목표'}];
        await thTest.saveRoom(r);
        thTest.release();
        await navigator.locks.request(thTest.lock,()=>{});
      });
      assert.deepEqual((await dbRows()).map(t=>t.title),['이미 바뀐 목표'],'Never delete a row updated after confirmation');
      await open('letter','thDel');
      await p.waitForFunction(()=>rp.state.currentRoom.threads.length===0);
      assert.deepEqual(await dbRows(),[],'Confirm list deletion');
      assert.deepEqual(dialogs,['confirm','confirm','confirm']);
      assert.deepEqual(p.errors,[]);
      console.log('List deletion cancelled, stale, confirmed OK');
      return;
    }
    if(archive){
      await p.evaluate(async()=>{
        const r=rp.state.currentRoom;
        r.threads=Array.from({length:301},(_,i)=>({
          id:'closed'+i,title:'예전 약속 '+i,kind:'promise',origin:'auto',status:'closed',
          closed:{type:'done',turn:i+1,how:'약속을 지킴'}
        })).concat([{
          id:'manual',kind:'promise',origin:'manual',title:'떠난 배',enabled:true,status:'open',
          suggestClose:{type:'done',how:'배가 출항함',evidence:'배는 정각에 출항했다.',date:{kind:'custom',display:'여름'}}
        }]);
        await thTest.saveRoom(r);thTest.WUI.paint();
      });
      const closedIds=list=>list.filter(v=>v.id.startsWith('closed')).map(v=>v.id);
      const before=closedIds(await dbRows());
      assert.equal(before.length,301);
      await open('manual','thInject');
      await p.waitForFunction(()=>rp.state.currentRoom.threads.find(t=>t.id==='manual')?.enabled===false);
      assert.deepEqual(closedIds(await dbRows()),before,'A manual switch must not prune unrelated history');
      await open('manual','thSuggestApply');
      assert.equal(await field('how').inputValue(),'배가 출항함');
      await submit();
      const ended=(await dbRows()).find(v=>v.id==='manual');
      assert.deepEqual([ended.status,ended.closed?.evidence,ended.closed?.date?.display,ended.suggestClose],
        ['closed','배는 정각에 출항했다.','여름',undefined]);
      await tap('thNew');await field('title').fill('연락하기');await testPendingInput('연락하기');
      const stored=await dbRows();
      assert.equal(stored.length,303);assert.deepEqual(closedIds(stored),before);
      assert.equal(stored.at(-1).title,'연락하기');
      // Switching paths while a real room lock is held precedes the next route tick.
      await tap('thNew');await field('title').fill('대기 중인 약속');
      const old=await queueSave();
      await p.evaluate(()=>{
        history.pushState({},'',location.pathname.replace(/[^/]+$/,'f'.repeat(24)));
        thTest.release();
      });
      await p.waitForFunction(n=>thTest.finished>n,old.finished);
      assert.deepEqual(await dbRows(old.roomId),stored,'Do not write to the old room after a route change');
      assert.deepEqual(await dbRows('f'.repeat(24)),[]);
      assert.deepEqual(p.errors,[]);
      console.log('301 closed AI records, accepted suggestion and queued room change OK');
      return;
    }
    await tap('thNew');
    await field('title').fill('저녁 항구에서 만나기');
    await field('due').fill('금요일 여섯 시');
    await field('who').fill('해진, 지호');
    await field('detail').fill('등대를 함께 방문하기');
    await submit();
    await shot('thread');
    const first=await dbRows();
    assert.equal(first.length,1,'Direct add persists one record');
    assert.equal(await act('eSave').count(),0);
    const t=first[0];
    assert.deepEqual([t.kind,t.title,t.who,t.detail,t.due,t.enabled,t.origin,t.status],
      ['promise','저녁 항구에서 만나기',['해진','지호'],'등대를 함께 방문하기','금요일 여섯 시',true,'manual','open']);
    assert.deepEqual(await rows(),first);
    // Revisit through the app router, preserving the same browser's script storage.
    for(const id of ['9'.repeat(24),R]){
      await p.evaluate(id=>history.pushState({},'',location.pathname.replace(/[^/]+$/,id)),id);
      await p.waitForFunction(id=>rp.state.routeReady&&rp.state.currentRoom?.apiChatId===id&&!rp.state.modal,id);
      await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
      await p.locator('.m3-bottomnav [data-arg=memory]').tap();await tap('memSub','threads');
      await act('thNew').waitFor();
      if(id!==R){
        assert.deepEqual(await dbRows(),[],'The other room never receives this thread');
        await tap('thNew');await field('title').fill('이 방의 미완성 초안');
      }
    }
    await p.locator('.wp-th-list').getByText(t.title,{exact:true}).waitFor();
    assert.deepEqual(await rows(),first,'Reopen the same room');
    await open(t.id,'thEdit');await field('title').fill('금요일 약속');await submit();
    assert.deepEqual((await dbRows()).map(v=>[v.id,v.title]),[[t.id,'금요일 약속']]);
    await open(t.id,'thClose');
    await field('type').selectOption('done');
    await field('how').fill('등대에 다녀옴');await field('date').fill('3월 12일');await submit();
    const closed=(await dbRows())[0];
    assert.deepEqual([closed.status,closed.closed.how,closed.closed.date.display],['closed','등대에 다녀옴','3월 12일']);
    await tap('thView','closed');await open(t.id,'thReopen');
    await p.waitForFunction(()=>rp.state.currentRoom.threads[0].status==='open');
    await tap('thView','open');
    await open(t.id,'thEdit');await tap('eDel');await act('cfOk').waitFor();
    await p.keyboard.press('Escape');await act('cfOk').waitFor({state:'detached'});
    assert.equal((await dbRows()).length,1);
    await tap('eDel');await testPendingInput(await field('title').inputValue(),()=>tap('cfOk'));
    assert.deepEqual(await dbRows(),[],'Only delete after confirmation');
    await tap('thNew');await field('title').fill('   ');await submit();
    assert.equal(await act('eSave').count(),1);assert.deepEqual(await dbRows(),[]);
    for(const k of kinds){
      if(k!==kinds[0])await tap('thNew');
      await field('kind').selectOption(k);
      await field('title').fill('시험 '+k);
      if(k==='other')await act('eSave').dblclick();
      else await submit();
      await act('eSave').waitFor({state:'detached'});
    }
    const saved=await dbRows();
    assert.deepEqual(saved.map(v=>v.kind),kinds,'Seven kinds and no duplicate on a double tap');
    const item=saved[0];
    await open(item.id,'thEdit');await field('title').fill('확인되지 않은 변경');
    await p.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,...args){
        if(this.name===thTest.APP.storeName&&row.threads?.[0]?.title==='확인되지 않은 변경'){
          IDBObjectStore.prototype.put=put;
          thTest.aborted=true;this.transaction.abort();return;
        }
        return put.call(this,row,...args);
      };
    });
    await testPendingInput('확인되지 않은 변경');
    assert(await p.evaluate(()=>thTest.aborted));
    assert.deepEqual(await dbRows(),saved);
    assert.deepEqual(await rows(),saved);
    assert.equal(await field('title').inputValue(),'확인되지 않은 변경');
    await field('title').tap();
    assert(await field('title').evaluate(el=>el===document.activeElement && !el.readOnly && !el.disabled));
    await p.evaluate(async()=>{
      const r=rp.state.currentRoom;r.threads=r.threads.map((v,i)=>i?v:{...v,title:'다른 창에서 갱신'});
      await thTest.saveRoom(r);
    });
    await submit();
    assert.equal((await dbRows())[0].title,'다른 창에서 갱신');
    assert.equal(await field('title').inputValue(),'확인되지 않은 변경');
    await tap('eDel');await submit('cfOk');
    assert.equal((await dbRows())[0].title,'다른 창에서 갱신');
    assert.deepEqual(p.errors,[]);
    console.log(story?'story + mobile':'character','thread editor and database OK');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await check(b,false,'concurrent');await check(b,false,'delete');await check(b,false,true);await check(b,false);await check(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
