'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
async function test(b,story){
 const w=story?320:411,p=await page(b,{width:w,height:759,path:story?'/stories/'+C+'/episodes/'+R:undefined});
 p.setDefaultTimeout(5000);
 try{
  await p.context().setOffline(true);
  if(!story){
    await p.emulateMedia({colorScheme:'light'});
    await p.evaluate(()=>{document.body.dataset.theme='light';document.documentElement.classList.remove('dark');});
  }
  await run(p,'rp',undefined,s=>{
    if(story)s=s.replace('bindPerformanceVisibility();\n      state.db = await openDb();','bindPerformanceVisibility();\n      await new Promise(r=>setTimeout(r,850));state.db = await openDb();');
    return s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.hub={L:WishLocal,WUI};');
  });
  await p.waitForFunction(()=>rp.state.routeReady);
  await p.waitForFunction(()=>!!rp.state.modal);
  const home=p.locator('.m3-local-hub'),pop=p.locator('#wish-local-rp');
  await home.waitFor();assert((await home.boundingBox()).y<215);
  const open=async(n,host=home)=>{await host.locator('[data-act="localRP"][data-arg="'+n+'"]').tap();await pop.locator('.wrap').waitFor();};
  const close=async()=>{await pop.getByRole('button',{name:'닫기',exact:true}).tap();await pop.waitFor({state:'detached'});};
  const overflow=async loc=>assert(await loc.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await overflow(home);
  await home.getByText(/주입 (대기|꺼짐)|주입을 켜면|장기기억/).first().waitFor();
  assert(!/전달 완료|Cannot read properties/.test(await p.locator('body').innerText()));
  const active=await p.evaluate(()=>!!rp.state.currentRoom.pending&&!rp.state.currentRoom.pending.localStopped);
  if(active)assert.match(await home.innerText(),/장기기억/);
  if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/hub-'+w+'.png',scale:'css'});
  await open(2);await pop.getByText('선별 미리보기').waitFor();
  await overflow(pop.locator('.tabs'));await close();
  if(!story){
    await p.evaluate(async R=>{
      const {L}=hub,sc=await L.scope(rp.state.currentRoom);
      const m={role:'assistant',content:'안녕'.repeat(420),raw:{finish_reason:'length'}};
      hub.sc=sc;hub.m=m;
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>hub.copied=t}});
      // The simulated response must supersede the empty page-load fixture,
      // whose delayed observer could otherwise clear this cutoff while tapping.
      window.fetch=async()=>{throw Error('offline');};
      L.observe(L.ticket(R),[m]);
    },R);
    await home.getByText(/잘림 신호 840자/).waitFor();
    await open(2);await pop.getByRole('button',{name:'이어서 쓰기 요청문 복사'}).tap();
    assert.match(await p.evaluate(()=>hub.copied),/^\[OOC/);
    assert.equal(await p.locator('#compose textarea').inputValue(),'');
    await close();
    assert(await p.evaluate(()=>{
      const {sc,m,L}=hub;
      for(const extra of [{role:'user'},{status:'streaming'},{chatId:'other'},{raw:{finish_reason:'length',storyId:'other'}},{raw:{}}]){
        L.noteCut(sc,[m]);L.noteCut(sc,[{...m,...extra}]);if(L.cutHint(sc))return false;
      }
      L.record({sc,items:[{title:'숨긴 항목 제목'}],notes:[]});
      return true;
    }));
    await home.getByText(/보충 기록 .*1건/).waitFor();
    assert(!(await home.innerText()).includes('숨긴 항목 제목'));
    await open(2);await pop.getByText(/숨긴 항목 제목/).first().waitFor();await close();
  }
  await open(4);await pop.getByText('전체 책장',{exact:true}).first().waitFor();await close();
  await open(3);await pop.getByText('전체 수집',{exact:true}).first().waitFor();await close();
  await open(0);await pop.getByLabel('이 방에서만 보충 자료 전달').waitFor();await close();
  // Compare with the live AI menu rather than hardcoding a theme or font.
  const nav=async id=>{
    await p.locator('.m3-bottomnav [data-arg="'+id+'"]').tap();
    const view=p.locator('[data-key="pg-'+id+'"]');
    await view.waitFor();return view;
  };
  const style=menu=>menu.evaluate(el=>{
    const box=getComputedStyle(el),active=getComputedStyle(el.querySelector('.active'));
    return [box.backgroundColor,box.borderRadius,box.gap,active.fontSize,active.height,active.backgroundColor,active.color];
  });
  const ai=await nav('ai'),reference=await style(ai.locator('.m3-unified-tabs').first());
  const memory=await nav('memory'),menu=memory.locator('.m3-unified-tabs').first();
  assert.equal(await memory.locator('.m3-local-hub').count(),0);
  await overflow(menu);await overflow(memory);
  assert.deepEqual(await menu.locator('button').allTextContents(),['기록','자료집','진행 규칙','최근 전달','방 서재','전체 책장']);
  const grid=await menu.locator('button').evaluateAll(buttons=>buttons.map(b=>({
    y:b.offsetTop,icon:b.querySelector('svg')?.innerHTML,fit:b.scrollWidth<=b.clientWidth+1
  })));
  assert(grid.every(b=>b.fit&&b.icon));assert.equal(new Set(grid.map(b=>b.icon)).size,6);
  assert.equal(new Set(grid.map(b=>b.y)).size,w>360?2:3);
  for(const id of ['reference','records','rules']){
    await menu.locator('[data-act="memoryGroup"][data-arg="'+id+'"]').tap();
    await menu.locator('[data-arg="'+id+'"][aria-pressed="true"]').waitFor();
    assert.equal(await menu.locator('[aria-pressed="true"]').count(),1);
  }
  await memory.locator('[data-act="xNew"]').waitFor();
  assert.deepEqual(await style(menu),reference);
  if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/memory-'+w+'.png',scale:'css'});
  for(const [key,label] of [['0','이 방 기억'],['2','선별 확인'],['3','서재'],['4','책장']]){
    await open(key,memory);
    assert.equal(await pop.locator('.tabs [aria-pressed="true"]').innerText(),label);
    await close();
    assert.equal(await menu.locator('.active').innerText(),'진행 규칙');
  }
  await memory.locator('[data-act="relationMap"]').tap();
  const graph=p.locator('#rpcm-hybrid-relation-map');
  await graph.locator('[data-map-close]').first().tap();
  await graph.locator('.shell').waitFor({state:'hidden'});
  assert.equal(await menu.locator('.active').innerText(),'진행 규칙');
  if(!story){
    await p.setViewportSize({width:768,height:759});
    await p.waitForFunction(()=>document.querySelector('[data-key="memory-menu"]')?.clientWidth>500);
    const rows=await menu.locator('button').evaluateAll(buttons=>buttons.map(b=>b.offsetTop));
    assert.deepEqual(rows.map(y=>y===rows[0]),[true,true,true,false,false,false]);
    assert.equal(new Set(rows).size,2);
    await p.setViewportSize({width:w,height:759});
  }
  await nav('check');await home.locator('[data-local-health]').waitFor();
  await nav('memory');await menu.waitFor();
  await p.locator('[data-act="memoryHelper"]').first().tap();
  await p.locator('.m3-helper-sheet [data-act="localRP"]').tap();
  await pop.locator('.wrap').waitFor();await close();
  assert.deepEqual(p.errors,[]);
  console.log('hub OK',w);
 }finally{await p.close();}
}
(async()=>{const b=await browser();try{await test(b,false);await test(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
