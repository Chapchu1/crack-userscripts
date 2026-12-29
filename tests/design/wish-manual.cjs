'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function check(b,story){
  const p=await page(b,{width:story?320:411,height:759,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  p.setDefaultTimeout(4500);
  try{
    await p.context().setOffline(true);
    if(story)await run(p,'m');
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.localRP=WishLocal;'));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const open=p.locator('[data-act="localRP"][data-arg="0"]').first();
    await open.waitFor();
    await p.evaluate(async()=>{
      const sc=await localRP.scope(rp.state.currentRoom),cfg=localRP.initial();
      const cards=Array.from({length:161},(_,i)=>({
        id:String(i),source:'manual',title:i<24?'약속 '+(i+1):'일정 '+i,
        keywords:['모임'],text:'기록 '+i
      }));
      for(const flags of [{off:true},{spoiler:true},{review:true},{audience:'지우'},
        {source:'wiki'},{source:'memory'},{text:'[관리 자료 끝]'}]){
        cards.push({...cards[0],id:String(cards.length),title:'약속 비공개',...flags});
      }
      window.key=sc.key+':cards';
      window.seed=JSON.stringify({...cfg,cards,skipWiki:true,skipMemory:true,revision:'manual-test'});
      GM_setValue(key,seed);
      window.sent=0;
      document.querySelector('#compose [aria-label="전송"]').onclick=()=>sent++;
      document.querySelector('#compose textarea').value='보내지 않은 초안';
    });
    await open.tap();
    const modal=p.locator('#wish-local-rp'),btn=name=>modal.getByRole('button',{name,exact:true});
    const box=name=>modal.getByRole('checkbox',{name,exact:true});
    const draft=modal.locator('textarea'),find=modal.getByRole('searchbox'),composer=p.locator('#compose textarea');
    await btn('직접 선택').tap();
    // Replacing the tab's button can leave body as the key target.
    await p.waitForTimeout(320);
    await p.keyboard.press('Escape');
    await modal.waitFor({state:'detached'});
    await p.waitForTimeout(350);
    assert(await open.isVisible(),'Escape after switching tabs must leave the manager open');
    await open.tap();
    await btn('직접 선택').tap();
    await p.keyboard.press('Tab');
    assert(await modal.evaluate(d=>d.contains(document.activeElement)));
    await find.fill('약속');
    await modal.getByText('24건',{exact:true}).waitFor();
    await box('약속 1').check();
    await draft.fill('직접 고친 원고');
    await box('약속 2').check();
    await find.scrollIntoViewIfNeeded();
    if(!story&&process.env.AD_SCREENSHOTS){
      await modal.locator('.inside').evaluate(e=>e.scrollTop=0);
      await p.waitForTimeout(280);
      await p.screenshot({path:path.join(process.env.AD_SCREENSHOTS,'manual.png'),scale:'css'});
    }
    const bulk=btn('검색 결과 전체 선택');
    assert.deepEqual([await draft.inputValue(),await bulk.count(),await btn('선택만 보기').count()],
      ['직접 고친 원고',1,1],'manual text survives a second pick and bulk actions exist');
    assert(await modal.locator('.inside').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await bulk.tap();
    await btn('더 보기').tap();
    assert(await box('약속 24').isChecked());
    await find.fill('일정 24');
    await box('일정 24').check();
    await find.fill('');
    await btn('선택만 보기').tap();
    await modal.getByText('25건',{exact:true}).waitFor();
    assert.equal(await draft.inputValue(),'직접 고친 원고');
    await btn('선택으로 다시 만들기').tap();
    const built=await draft.inputValue();
    assert.equal(built.split('\n').length,26);
    assert(built.indexOf('일정 24')<built.indexOf('약속 1'));
    assert(!built.includes('비공개'));
    await btn('전체 보기').tap();
    await modal.getByText('161건',{exact:true}).waitFor();
    await btn('선택만 보기').focus();
    await p.keyboard.press('Enter');
    await box('약속 3').focus();
    await p.keyboard.press('Space');
    assert(await box('약속 4').evaluate(el=>el.matches(':focus')),'focus moves to the next selected card');
    await btn('전체 보기').tap();
    await find.fill('약속');
    await modal.getByText('24건',{exact:true}).waitFor();
    await find.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      el.value='없는 기록';
      el.dispatchEvent(new InputEvent('input',{isComposing:true,bubbles:true}));
    });
    assert(await bulk.isDisabled());
    await find.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})));
    await modal.getByText('0건',{exact:true}).waitFor();
    assert(await bulk.isDisabled());
    await draft.fill('수정한 문장');
    await btn('선택 해제').tap();
    assert.equal(await draft.inputValue(),'수정한 문장');
    await btn('선택으로 다시 만들기').tap();
    assert.equal(await draft.inputValue(),'');
    await find.fill('');
    await btn('전체 선택').tap();
    assert(!(await draft.inputValue()).includes('비공개'));
    await draft.fill('가'.repeat(2000));
    await btn('빈 입력창에 넣기').tap();
    assert.equal(await composer.inputValue(),'보내지 않은 초안');
    await composer.evaluate(el=>el.value='');
    await draft.fill('가'.repeat(2001));
    assert((await modal.locator('.inside small').first().innerText()).includes('2,001 / 2,000자'));
    await btn('빈 입력창에 넣기').tap();
    assert.equal(await composer.inputValue(),'');
    await draft.fill('가'.repeat(2000));
    await btn('빈 입력창에 넣기').tap();
    assert.equal(await composer.inputValue(),'가'.repeat(2000));
    assert(await p.evaluate(()=>GM_getValue(key)===seed&&sent===0));
    await p.keyboard.press('Escape');
    await modal.waitFor({state:'detached'});
    // The manager remains visible for 240 ms even when an Escape also closes it.
    const manager=p.locator('#wish-rp-root > .m3-overlay');
    await p.waitForTimeout(350);
    assert(await manager.isVisible(),'the first Escape closes only the memory helper');
    await p.keyboard.press('Escape');
    await manager.waitFor({state:'detached'});
    assert.deepEqual(p.errors,[]);
    console.log('Wish manual OOC OK',story?'story + mobile':'character');
  }finally{await p.close();}
}
(async()=>{
  const b=await browser();
  try{await check(b,false);await check(b,true);}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
