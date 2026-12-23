// Only the validated active room may expose a transient, read-only book.
'use strict';
const {browser,page,run,R}=require('./fixture.cjs');
const assert=require('node:assert/strict');
async function check(b){
  const p=await page(b,{width:411,height:759});
  p.setDefaultTimeout(7000);
  try{
    await p.context().setOffline(true);
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.sessionLocal=WishLocal;'));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    await p.evaluate(async R=>{
      const L=sessionLocal,r=rp.state.currentRoom,scope=await L.scope(r);
      // All later responses come from send(). Do not inject unrelated empty fixture reads.
      window.fetch=async()=>{throw Error('offline');};
      r.pending={awaitingItems:true,items:[]};
      const list=(text,flags={})=>[{id:'3',role:'assistant',content:text,...flags},{id:'2',role:'user',content:'오늘은 어디에서 만나?'},{id:'1',role:'assistant',content:'약속 장소를 정했다.'}];
      const send=(text,flags={},wrap={},ticket=L.ticket(R))=>L.observe(ticket,list(text,flags),wrap);
      const earlier=L.ticket(R);
      send('도서관 앞에서 만나자.');
      send('늦게 도착한 예전 답변',{}, {},earlier);
      window.probe={L,scope,r,list,send,book:()=>GM_getValue(scope.key+':book',null),texts:()=>L.recent(scope).map(x=>x.text)};
    },R);
    await p.waitForFunction(()=>probe.texts().length===3);
    assert.equal(await p.evaluate(()=>probe.texts().at(-1)),'도서관 앞에서 만나자.');
    await p.evaluate(()=>probe.L.open(3));
    const dlg=p.locator('#wish-local-rp'),preview=dlg.locator('.session-read');
    await preview.locator('summary').first().tap();
    // The native details toggle handler paints the rows asynchronously.
    await preview.locator('article').first().waitFor();
    assert.match(await preview.innerText(),/도서관 앞에서/);
    assert.equal(await p.evaluate(()=>probe.book()),null);
    if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/wish-411-recent.png',scale:'css'});
    await p.evaluate(()=>probe.send('<b>새로 받은 답변</b>',{finishReason:'length'}));
    await preview.getByText(/새로 받은/).waitFor();
    assert.equal(await preview.locator('article b').count(),0);
    assert.match(await preview.innerText(),/잘림/);
    await p.evaluate(()=>{
      const {send}=probe;
      send('다른 방',{}, {data:{chatId:'another'}});
    });
    await p.waitForTimeout(1100);
    assert.doesNotMatch(await preview.innerText(),/다른 방/);
    await p.evaluate(()=>probe.send('다른 분기',{raw:{branch:'other'}}));
    await p.waitForTimeout(1100);
    assert.doesNotMatch(await preview.innerText(),/다른 방|다른 분기/);
    assert.equal(await p.evaluate(()=>probe.book()),null);
    await p.evaluate(async()=>{
      const {L,scope}=probe;
      const cfg=L.load(scope);await L.write(scope,cfg,{...cfg,autoSave:true});
      probe.send('저장할 답변');
    });
    await p.waitForTimeout(1150);
    assert.equal(await p.evaluate(()=>probe.book()),null);
    await dlg.getByRole('button',{name:'닫기',exact:true}).tap();
    await p.waitForFunction(()=>probe.book());
    assert.equal(await p.evaluate(()=>JSON.parse(probe.book()).rows.at(-1).text),'저장할 답변');
    await p.evaluate(()=>probe.L.open(3));
    await dlg.locator('.lr-reader').waitFor();
    await p.evaluate(()=>{
      const edited=probe.list('저장할 답변');
      edited[1].content='앞 문장을 고쳤어요.';
      probe.L.observe(probe.L.ticket(probe.scope.chatId),edited);
    });
    await preview.locator('summary').tap();
    await preview.getByText('앞 문장을 고쳤어요.').waitFor();
    // A subsequent full collection in another tab wins over the pending passive read.
    const revision=await p.evaluate(async()=>{
      const {L,scope}=probe,book=L.load(scope,'book');
      return (await L.write(scope,book,{...book,rows:book.rows.map((row,i)=>i===2?{...row,text:'다른 탭의 새 답변'}:row)},'book')).revision;
    });
    await dlg.getByRole('button',{name:'닫기',exact:true}).tap();
    await dlg.waitFor({state:'detached'});
    await p.waitForTimeout(200);
    assert.equal(await p.evaluate(()=>JSON.parse(probe.book()).revision),revision);
    await p.evaluate(async()=>{
      const {L,scope}=probe,cfg=L.load(scope);
      await L.write(scope,cfg,{...cfg,autoSave:false});
      await L.collect(scope,probe.list('탭에서만 보기'));
      await L.open(3);
    });
    await preview.locator('summary').tap();
    await preview.getByText('탭에서만 보기').waitFor();
    await p.evaluate(()=>{probe.r.memoryBranchBlocked=true;});
    await preview.waitFor({state:'hidden'});
    assert.equal(await preview.locator('article').count(),0);
    assert.deepEqual(await p.evaluate(()=>probe.texts()),[]);
    await p.evaluate(()=>{probe.r.memoryBranchBlocked=false;probe.L.drop(probe.scope);});
    assert.deepEqual(await p.evaluate(()=>probe.texts()),[]);
    assert.deepEqual(p.errors,[]);
    console.log('Session reader, stale response, scope and opt-in archive OK');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await check(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
