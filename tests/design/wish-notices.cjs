const assert = require('node:assert/strict');
const {browser, page, run} = require('./fixture.cjs');

async function checkTidy(p) {
  const status='원문 대조 1묶음 통과 · 인물 이번 목표 반영 완료 · 이번 저장 인물 1턴 · 남은 기억 8턴·인물 1턴';
  await p.evaluate(status=>{
    probe.calls=[];
    const room={...rp.state.currentRoom,unified:{status,lastError:''}};
    window.tidyRoom=room;
    tidyProbe.result(room,'',[],false);
  },status);
  const ok=p.locator('#wish-rp-root .m3-toast.tidy.ok');
  await ok.waitFor({timeout:3000});
  assert.equal(await ok.textContent(),'자동정리 완료');
  assert.equal(await ok.locator('svg.ic-check').count(),1);
  await ok.waitFor({state:'detached',timeout:3700});

  const warn=p.locator('#wish-rp-root .m3-toast.tidy.warn');
  await p.evaluate(()=>tidyProbe.result(tidyRoom,'',['시험용 주의 문구'],false));
  await warn.waitFor({timeout:3000});
  assert.equal(await warn.textContent(),'자동정리 완료 · 주의 1건');
  assert.equal(await warn.locator('svg.ic-alert').count(),1);
  assert.ok(await warn.evaluate(el=>{
    const style=getComputedStyle(el),rect=el.getBoundingClientRect();
    return rect.left>=0&&rect.right<=innerWidth&&rect.height<48&&el.scrollWidth<=el.clientWidth&&
      style.opacity==='1'&&style.pointerEvents==='none'&&/(?:, |\/ )0\.76\)/.test(style.backgroundColor);
  }));
  const check=await p.evaluate(()=>{
    const {result,rows}=tidyProbe;
    const logged=rows().find(r=>r.message==='시험용 주의 문구');
    const routine='관계 이력 2방향 정리 · 원문 보관·독립 의미 검토 완료';
    result(tidyRoom,'',['확인 A','확인 A',routine,'확인 B'],false);
    result(tidyRoom,'observe',[routine],false);
    result(tidyRoom,'',['확인 C'],false,{kind:'memory'});
    result(tidyRoom,'',[],true);
    return {stored:tidyRoom.unified.status,stage:logged?.stage,calls:probe.calls};
  });
  assert.equal(check.stored,status);
  assert.equal(check.stage,status);
  assert.deepEqual(check.calls.map(c=>c.text),[
    '자동정리 완료','자동정리 완료 · 주의 1건','자동정리 완료 · 주의 2건','정리 완료','정리 일부 보류 · 주의 1건'
  ]);
  assert.deepEqual(check.calls.map(c=>c.type),['ok','warn','warn','ok','warn']);
  await p.waitForFunction(()=>document.querySelector('.m3-toast.tidy')?.textContent==='정리 일부 보류 · 주의 1건',null,{timeout:2000});
  assert.equal(await p.locator('#wish-rp-root .m3-toast.tidy').count(),1);
  await warn.waitFor({state:'detached',timeout:4000});
  console.log('Wish RP tidy completion, warning count, details, partial hold and refresh failure passed');
}

// Only the isolated page gets these hooks. Keep the send queue, timers, failure handling and UI real.
async function check(b) {
  const p = await page(b, {width: 320, height: 740});
  await run(p, 'rp', undefined, js => js
    .replace('function notifyTidyResult(room,', 'window.tidyProbe={result:notifyTidyResult,rows:()=>WLOG.list()}; $&')
    .replace('const previousSend = W.WebSocket.prototype.send;', 'const previousSend = data => probe.sent.push(data);')
    .replace('const passiveSendKinds = new Map();', `$&
      const probe=window.probe={
        sent:[], calls:[], step:null, createSendPreparationNotice, currentChat,
        close:()=>WUI.close(),
        async send(kind='send'){
          const rid=currentChat(), socket=Object.assign(new EventTarget(),{readyState:W.WebSocket.OPEN});
          generationGates.delete(rid);
          W.WebSocket.prototype.send.call(socket,'42'+JSON.stringify([kind,{chatId:rid,message:'연습'}]));
          await sendPreparationQueues.get(rid);
        }
      };`)
    .replace('return reconcileStableCarrier(currentRoom,parsed.event', 'return probe.step(currentRoom,parsed.event')
    .replace('WUI=createWishUI(WUI_ADAPTER);', `$&
      const originalToast=WUI.toast;
      WUI.toast=(text,type,...rest)=>{window.probe.calls.push({text,type});return originalToast(text,type,...rest);};`));
  await p.evaluate(() => probe.close());
  await p.waitForTimeout(450);
  await checkTidy(p);
  await p.evaluate(() => {
    const room=rp.state.currentRoom;
    room.pending={items:[],armedAt:Date.now(),contextBlock:'',sessionStartedAt:Date.now()};
    room.unified={...room.unified,lastError:'',lastErrorCode:''};
    probe.calls=[];
    probe.step=async (_room,reason,_frame,control)=>{
      probe.reason=reason;
      probe.stage=()=>control.onProgress({phase:'selecting',limit:50000});
      probe.stage();
      return await new Promise(resolve=>{probe.finish=()=>resolve({active:1});});
    };
    probe.task=probe.send();
  });
  const toast = p.locator('#wish-rp-root .m3-toast.injection');
  await toast.waitFor({timeout:5000});
  assert.equal(await toast.textContent(),'주입중(기억 선별 · 약 10초 예상)');
  const appearance=await toast.evaluate(el=>{
    const style=getComputedStyle(el), bounds=el.getBoundingClientRect();
    return {bg:style.backgroundColor,opacity:style.opacity,events:style.pointerEvents,
      fit:bounds.left>=0&&bounds.right<=innerWidth&&el.scrollWidth<=el.clientWidth&&bounds.height<48};
  });
  assert.match(appearance.bg,/(?:, |\/ )0\.76\)/);
  assert.equal(appearance.opacity,'1');
  assert.equal(appearance.events,'none');
  assert.equal(appearance.fit,true);
  await p.evaluate(()=>probe.stage());
  await p.waitForTimeout(4200);
  assert.equal(await toast.count(),0);
  await p.evaluate(()=>probe.stage());
  await p.waitForTimeout(4100);
  await p.evaluate(async()=>{probe.finish();await probe.task;});
  const read=()=>p.evaluate(()=>({calls:probe.calls, sent:probe.sent.length, reason:probe.reason}));
  const slow=await read();
  assert.equal(slow.reason,'before-send');
  assert.equal(slow.calls.length,1);
  assert.equal(slow.sent,1);
  await p.evaluate(async()=>{
    probe.step=async(_r,reason)=>{probe.reason=reason;return {active:1};};
    await probe.send();
  });
  await p.waitForTimeout(1350);
  assert.equal((await read()).calls.length,1);
  await p.evaluate(async()=>{
    rp.state.currentRoom.unified.lastError='임시 정리 보류';
    await probe.send('reroll');
  });
  await toast.waitFor({timeout:3000});
  assert.equal(await toast.textContent(),'주입중(정리보류 상태 확인 필요)');
  const held=await read();
  assert.equal(held.reason,'before-reroll');
  assert.equal(held.calls.length,2);
  assert.equal(held.sent,3);
  await p.evaluate(async()=>{
    probe.step=async()=>{throw Error('테스트 전송 실패');};
    await probe.send();
  });
  await p.locator('#wish-rp-root .m3-toast.error').waitFor({timeout:3000});
  assert.equal(await toast.count(),0);
  const failed=await read();
  assert.equal(failed.sent,3);
  assert.deepEqual(failed.calls.map(c=>c.type),['injection','injection','injection','error']);
  assert.deepEqual(p.errors,[]);
  await p.close();
  console.log('Wish RP send, selection, retry, fast send, held reroll, error and mobile toast passed');
}
(async()=>{const b=await browser();try{await check(b);}finally{await b.close();}})()
  .catch(error=>{console.error(error);process.exitCode=1;});
