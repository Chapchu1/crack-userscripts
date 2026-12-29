'use strict';
// Real edit/picker actions and IndexedDB, no connected account or service.
const assert = require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
const prefix='항구 지도와 서문\r\n\r\n',first='[2026년 1월 1일｜약속]',second='[2026년 2월 2일｜출항]';
const start=prefix+first+'\r\n  등대\r\n\r\n\r\n'+second+'\r\n항구\r\n';
async function check(b,story){
  const p=await page(b,{width:story?320:390,height:830,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  try{
    await p.context().setOffline(true);
    p.removeAllListeners('dialog');
    p.on('dialog',d=>d.type()==='confirm'&&d.message().includes('삭제')?d.accept():d.dismiss());
    await p.emulateMedia({reducedMotion:'reduce'});
    p.setDefaultTimeout(10000);
    if(story)await run(p,'m');
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);',`$&
      window.logTest={parseDatedLogBlocks,WUI,saveRoom,storageWrites,APP,finished:0};
      for (const [obj,key] of [[WUI_ADAPTER,'save'],[WUI_ADAPTER,'remove'],[WUI_ADAPTER.act,'lrApply']]){
        const f=obj[key];
        obj[key]=async function(...args){try{return await f.apply(this,args);}finally{logTest.finished++;}};
      }`));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const act=(a,id)=>p.locator('#wish-rp-root [data-act="'+a+'"]'+(id==null?'':'[data-arg="'+id+'"]')).last();
    const tap=(a,id)=>act(a,id).tap();
    const field=k=>p.locator('.m3-sheet [data-bind$=".'+k+'"]').last();
    const seed=(content,selected=[[],[],[]])=>p.evaluate(async({content,selected})=>{
      const r=rp.state.currentRoom,blocks=logTest.parseDatedLogBlocks(content);
      r.slots.find(s=>s.id==='logSummary').content=content;
      [r.manualLogSelectedKeys,r.autoLogPinnedKeys,r.autoLogExcludedKeys]=selected.map(ids=>ids.map(i=>blocks[i].key));
      await logTest.saveRoom(r);logTest.WUI.paint();
    },{content,selected});
    const snapshot=(setting=false)=>p.evaluate(async setting=>{
      const room=rp.state.currentRoom;
      const saved=await new Promise((resolve,reject)=>{
        const req=rp.state.db.transaction(logTest.APP.storeName).objectStore(logTest.APP.storeName).get(room.chatId);
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      if(setting)return [room,saved].map(r=>[r.injectionPolicy.currentStateEvery,r.slots.find(s=>s.id==='currentState').enabled]);
      return [room,saved].map(r=>{
        const text=r.slots.find(s=>s.id==='logSummary').content,blocks=logTest.parseDatedLogBlocks(text);
        const keys=[r.manualLogSelectedKeys,r.autoLogPinnedKeys,r.autoLogExcludedKeys];
        return [text,...keys.map(set=>set.map(key=>blocks.findIndex(b=>b.key===key)))];
      });
    },setting);
    const verify=async(label,text,manual=[],pinned=[],excluded=[])=>{
      const expected=[text,manual,pinned,excluded];
      assert.deepEqual(await snapshot(),[expected,expected],label);
    };
    const submit=async(button='eSave')=>{
      const old=await p.evaluate(()=>logTest.finished);
      await tap(button);await p.waitForFunction(n=>logTest.finished>n,old);
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    };
    const edit=async(id=0)=>{
      const fold=p.locator('[data-open="lg-'+id+'"]');
      if(!await fold.evaluate(el=>el.open))await fold.locator('summary').tap();
      await tap('lgEdit',id);
    };
    const raw=async()=>{
      const more=p.locator('[data-key="log-more"]');
      if(!await more.evaluate(el=>el.open))await more.locator('summary').tap();
      await tap('raw','log');
    };
    const cancel=async()=>{await p.locator('.m3-sheet footer [data-act=closeDlg]').last().tap();await p.locator('.m3-sheet').waitFor({state:'detached'});};
    const pick=async()=>{
      await tap('logPick');
      const flip=p.locator('.m3-sheet [data-act="lrFlip"][data-arg$="|0|ex"]').first();
      if(!await flip.evaluate(el=>el.closest('details').open))await p.locator('.m3-sheet summary').first().tap();
      await flip.tap();
    };
    const abort=()=>p.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        if(this.name===logTest.APP.storeName){
          IDBObjectStore.prototype.put=put;logTest.aborted=true;this.transaction.abort();return;
        }
        return put.apply(this,args);
      };
      logTest.aborted=false;
    });
    await seed(start,[[0],[1],[0]]);
    await p.locator('.m3-bottomnav [data-arg=memory]').tap();await tap('memSub','log');
    await raw();await field('content').fill('[시점: 제국력 봄 | 축제]\n점심\n\n[제국력 봄｜축제]\n저녁');
    await submit();await verify('custom date duplicate rejected',start,[0],[1],[0]);await cancel();
    await raw();await field('content').fill(first+'\n  등대');await submit();
    await verify('removed title does not affect a new date',first+'\n  등대',[0],[],[0]);
    const unknown='[날짜 미상｜편지]\n봉투';
    await seed(first+'\n만남\n\n'+unknown,[[1],[],[1]]);
    await edit();await tap('eDel');await submit('cfOk');
    await verify('undated choices survive removal before them',unknown,[0],[],[0]);
    await seed('[날짜 미상｜편지]\n첫 편지\n\n'+unknown,[[0],[1],[0]]);
    await edit();await tap('eDel');await submit('cfOk');
    await verify('deleted undated key must not follow its old index',unknown,[],[0],[]);
    await seed(start,[[0],[1],[0]]);
    await edit(1);await tap('eDel');await submit('cfOk');
    await verify('delete last with CRLF preserves first body',start.slice(0,start.indexOf(second)),[0],[],[0]);
    await seed(start,[[0],[1],[0]]);
    await edit();await tap('eDel');await submit('cfOk');
    await verify('deleting one CRLF block keeps the prefix and the other block',prefix+second+'\r\n항구\r\n',[],[0]);
    await seed(start,[[0],[1],[0]]);
    await edit();await field('title').fill('저녁 약속');await submit();
    await act('eSave').waitFor({state:'detached'});
    if(!story&&process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/date.png',scale:'css'});
    let text=start.replace('｜약속','｜저녁 약속');
    await verify('title preserves prefix, original separators and keys',text,[0],[1],[0]);
    await edit(1);await field('date').fill('2026년 3월 1일');await field('body').fill('항구를 떠남');await submit();
    text=text.replace('2월 2일','3월 1일').replace('항구\r\n','항구를 떠남\r\n');
    await verify('date & body keep always-recall',text,[0],[1],[0]);
    await edit();await field('body').fill('먼 등대');await submit();
    text=text.replace('  등대','  먼 등대');
    await verify('body-only edit preserves other blocks',text,[0],[1],[0]);
    await edit(1);await field('date').fill('2026년 1월 1일');await field('title').fill('저녁 약속');await submit();
    assert.equal(await field('title').inputValue(),'저녁 약속');
    await verify('duplicate rejected',text,[0],[1],[0]);await cancel();
    const reordered='서문 유지\n'+second+'\n항구를 떠남\n\n'+first+'\n먼 등대';
    await raw();await field('content').fill(reordered);await submit();
    await verify('raw reorder and rename',reordered,[1],[0],[1]);
    await raw();await field('content').fill(reordered+'\n[2026-01-01 | 약속]\n다른 사건');await submit();
    await verify('legacy duplicate rejected',reordered,[1],[0],[1]);await cancel();
    await edit();await field('title').fill('보류 초안');await abort();await submit();
    assert(await p.evaluate(()=>logTest.aborted));assert.equal(await field('title').inputValue(),'보류 초안');
    await verify('failed title write',reordered,[1],[0],[1]);await cancel();
    const legacy=first+'\n기록 A\n\n'+first+'\n기록 B';
    await seed(legacy,[[0],[],[]]);await edit();await field('title').fill('구분');await submit();
    await verify('split old duplicate, keep selection for both',legacy.replace('약속','구분'),[0,1]);
    const a=first+'\n약속',b2=second+'\n항구';
    await seed(a);await pick();await seed(b2);await submit('lrApply');
    await verify('changed target while choosing',b2);await cancel();
    await pick();await seed(b2,[[0],[],[]]);await submit('lrApply');
    await verify('another selection changed',b2,[0]);await cancel();
    await pick();await abort();await submit('lrApply');assert(await p.evaluate(()=>logTest.aborted));
    await verify('failed picker write',b2,[0]);
    await submit('lrApply');await verify('retry retained picker draft',b2,[0],[],[0]);
    await pick();await cancel();await verify('cancelled picker',b2,[0],[],[0]);
    // Keep the submitted selection stable until IndexedDB finishes.
    await seed(b2);await pick();
    const prev=await p.evaluate(()=>{
      const id=rp.state.currentRoom.chatId;
      logTest.barrier=new Promise(resolve=>{logTest.release=resolve;});
      logTest.storageWrites.set(id,logTest.barrier);
      return logTest.finished;
    });
    await tap('lrApply');
    await p.waitForFunction(()=>logTest.storageWrites.get(rp.state.currentRoom.chatId)!==logTest.barrier);
    const excluding=p.locator('.m3-sheet [data-act="lrFlip"][data-arg$="|0|ex"]').first();
    const box=await excluding.boundingBox();
    await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await excluding.getAttribute('aria-pressed'),'true','queued selection changed after Apply');
    await p.evaluate(()=>logTest.release());
    await p.waitForFunction(n=>logTest.finished>n,prev);
    await verify('submitted picker result',b2,[],[],[0]);
    await seed(start,[[0],[1],[0]]);
    await edit(1);await tap('eDel');
    await p.evaluate(()=>{
      const original=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,...args){
        const write=original.call(this,row,...args);
        if(this.name===logTest.APP.storeName&&row.chatId===rp.state.currentRoom.chatId){
          IDBObjectStore.prototype.put=original;
          write.addEventListener('success',()=>{
            logTest.setting=rp.WUI_ADAPTER.bind['state.inject'](false);
          });
        }
        return write;
      };
    });
    await submit('cfOk');
    await p.evaluate(()=>logTest.setting);
    assert.deepEqual(await snapshot(true),[[0,false],[0,false]],'log deletion must keep a concurrent setting on a different slot');
    await verify('log deletion with concurrent setting',start.slice(0,start.indexOf(second)),[0],[],[0]);
    assert.deepEqual(p.errors,[]);
    console.log(story?'story with Mobile Utility':'character','date edits, recall selection and rollback passed');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const story of [false,true])await check(b,story);}finally{await b.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
