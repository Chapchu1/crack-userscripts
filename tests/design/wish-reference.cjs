'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function test(b,story){
 const p=await page(b,{width:story?390:320,height:760,path:story?'/stories/'+C+'/episodes/'+R:undefined});
 try{
  p.setDefaultTimeout(5500);
  await p.context().setOffline(true);
  if(!story)await p.evaluate(()=>{localStorage.setItem('wish-rp-display-mode-v1','light');});
  await run(p,'rp');
  await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal&&!rp.state.recovering);
  const snap=async key=>{
   if(!process.env.AD_SCREENSHOTS)return;
   await p.waitForTimeout(350);
   await p.screenshot({path:process.env.AD_SCREENSHOTS+'/cards-'+(story?'story':'char')+'-'+key+'.png',scale:'css'});
  };
  const tap=(act,arg)=>p.locator('.m3-main [data-act="'+act+'"][data-arg="'+arg+'"]').tap();
  const nav=async tab=>{await p.locator('.m3-bottomnav [data-arg="'+tab+'"]').tap();await p.locator('[data-key=pg-'+tab+']').waitFor();};
  const here=view=>p.locator('[data-inline-view="'+view+'"]');
  const act=(name,root=p.locator('.wish-suite-inline'))=>root.locator('[data-ws-action="'+name+'"]');
  const pop=p.locator('#wish-suite-editor');
  const add=()=>act('add-card',p.locator('.ws-toolbar')).tap();
  const card=title=>p.locator('.ws-entry').filter({has:p.getByText(title,{exact:true})});
  const read=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
   const req=rp.state.db.transaction('rooms').objectStore('rooms').get(rp.state.currentRoom.chatId);
   req.onsuccess=()=>resolve(req.result.wishSuite.cards.map(x=>[x.kind,x.title,x.text,x.status]));
   req.onerror=()=>reject(req.error);
  }));
  const save=async(kind,title)=>{
   await pop.locator('[name=kind]').selectOption(kind);
   await pop.locator('[name=title]').fill(title);
   await pop.locator('[name=text]').fill('기록 '+title);
   await pop.getByRole('button',{name:'저장',exact:true}).tap();
   await pop.waitFor({state:'detached'});
  };
  const edit=async title=>{
   const summary=card(title).locator('details[data-ws-detail] > summary');
   if(!await summary.evaluate(el=>el.parentElement.open))await summary.tap();
   await act('edit-card',card(title)).tap();
  };
  const fits=async loc=>{
   const bad=await loc.evaluateAll(xs=>xs.filter(x=>x.getClientRects().length&&
      (x.getBoundingClientRect().right>innerWidth+1||x.getBoundingClientRect().left< -1||x.scrollWidth>x.clientWidth+1)).map(x=>x.className));
   assert.deepEqual(bad,[]);
  };
  await nav('cognition');await tap('cogSub','cards');
  await snap('people');
  const violations=[];
  const expect=(ok,text)=>{if(!ok)violations.push(text);};
  expect(!await p.locator('[data-ws-action="add-card"][data-kind="coreState"]').count(),'coreState opens wrong card kind');
  await add();await save('item','유리 상자');
  assert.deepEqual(await read(),[['item','유리 상자','기록 유리 상자','current']]);
  await p.waitForTimeout(220);
  console.log('Saved item count', (await read()).length, 'visible',await card('유리 상자').isVisible());
  assert(await card('유리 상자').isVisible(),'saved item missing from active view');
  await here('referenceCards').waitFor();
  await card('유리 상자').scrollIntoViewIfNeeded();await snap('item');
  for(const [kind,title] of [['place','기차역'],['lore','분실물 보관 규칙'],['quote','상자를 꼭 돌려줘']]){
   await add();await save(kind,title);await card(title).waitFor();
  }
  assert.equal((await read()).length,4);
  await tap('loreSub','packs');
  await p.locator('[data-act=packImport]').waitFor();
  await tap('loreSub','cards');
  await card('유리 상자').waitFor();
  await fits(p.locator('.ws-chips,.ws-toolbar,.ws-quiet-tabs,.ws-entry,.ws-group,.ws-toolbar button,.ws-quiet-tabs button'));
  const input=p.getByRole('searchbox',{name:'카드 검색'});
  await input.fill('상자를 꼭');
  assert(await card('상자를 꼭 돌려줘').isVisible());
  assert(!await card('유리 상자').isVisible());
  await edit('상자를 꼭 돌려줘');await save('quote','상자를 꼭 돌려줘요');
  expect(await input.inputValue()==='상자를 꼭','matching search cleared after edit');
  await input.fill('');
  await edit('기차역');
  await pop.locator('[name=title]').fill('북쪽 역');
  await pop.locator('[name=text]').fill('기차역의 풍경 '.repeat(220));
  await pop.getByRole('button',{name:'저장',exact:true}).tap();
  await pop.waitFor({state:'detached'});
  await p.waitForFunction(()=>{
   const el=document.activeElement,main=document.querySelector('.m3-main').getBoundingClientRect();
   if(!el.matches('details[data-ws-detail] > summary'))return false;
   const a=el.getBoundingClientRect();
   return a.top>=main.top-1&&a.bottom<=main.bottom+1;
  });
  const toggle=act('toggle-card',card('북쪽 역'));
  await toggle.tap();
  await p.waitForFunction(()=>document.activeElement?.dataset.wsAction==='toggle-card');
  await card('북쪽 역').waitFor();
  await act('retire-card',card('북쪽 역')).tap();
  await card('북쪽 역').waitFor({state:'hidden'});
  const filter=id=>p.locator('.ws-quiet-tabs [data-id="'+id+'"]').tap();
  await filter('retired');await card('북쪽 역').waitFor();
  await edit('북쪽 역');await save('event','역에서 만남');
  await here('events').waitFor();
  expect(await card('역에서 만남').isVisible(),'retired item lost after moving to events');
  if(await card('역에서 만남').isVisible()){
   await edit('역에서 만남');await save('place','북쪽 역');
   await here('referenceCards').waitFor();await card('북쪽 역').waitFor();
  }
  await nav('cognition');await tap('cogSub','cards');
  await here('peopleCards').waitFor();
  assert.equal(await p.locator('.m3-main [data-act=autoPeople]').count(),1);
  const captions=await p.locator('.ws-chips button').evaluateAll(nodes=>nodes.map(n=>n.innerText.replace(/\d+/g,'').trim()));
  assert.equal(new Set(captions).size,captions.length);
  assert.equal(await act('review').count(),0);
  await tap('cogSub','review');await tap('cogSub','cards');
  await nav('memory');await tap('memoryGroup','reference');await tap('loreSub','cards');
  await card('유리 상자').waitFor();
  await edit('유리 상자');await save('alias','별명 카드');
  await here('peopleCards').waitFor();await card('별명 카드').waitFor();
  await edit('별명 카드');await save('item','유리 상자');
  await here('referenceCards').waitFor();await card('유리 상자').waitFor();
  assert.equal((await read()).length,4);
  await add();await pop.locator('[name=title]').fill('취소할 카드');
  await pop.getByRole('button',{name:'취소',exact:true}).tap();
  await pop.waitFor({state:'detached'});assert.equal((await read()).length,4);
  const baseline=await read();
  for(const id of ['9'.repeat(24),R]){
   await p.evaluate(id=>history.pushState({},'',location.pathname.replace(/[^/]+$/,id)),id);
   await p.waitForFunction(id=>rp.state.routeReady&&rp.state.currentRoom?.apiChatId===id&&!rp.state.modal,id,{timeout:10000});
   await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
   await nav('memory');await tap('memoryGroup','reference');await tap('loreSub','cards');
   await here('referenceCards').waitFor();
   if(id!==R){
    assert.equal(await card('유리 상자').count(),0);
    expect(await p.locator('[data-ws-action="add-card"][data-kind="item"]').count()===1,'duplicate item add buttons');
   }else{
    await card('유리 상자').waitFor();
    assert.deepEqual(await read(),baseline);
   }
  }
  assert.deepEqual(violations,[]);
  assert.deepEqual(p.errors,[]);
  console.log(story?'story':'character','reference cards passed');
 }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const story of [true,false])await test(b,story);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
