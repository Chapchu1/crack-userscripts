const assert = require('node:assert/strict');
const {browser, page, run} = require('./fixture.cjs');

// Only the isolated page gets these hooks. Keep the send queue, timers, failure handling and UI real.
async function check(b) {
  const p = await page(b, {width: 320, height: 740});
  await run(p, 'rp', undefined, js => js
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
