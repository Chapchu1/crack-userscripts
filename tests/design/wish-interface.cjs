'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
async function check(browser,width,story){
  const p=await page(browser,{width,height:739,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  try{
    await p.context().setOffline(true);
    p.setDefaultTimeout(6000);
    if(!story)await run(p,'m');
    await run(p,'rp',undefined,s=>s.replace('openWork:openWorkPanel,','showParts:longTermShowPacketParts,$&').replace('WSUITE.coreRefiner=', 'window.wishTest=WSUITE; $&'));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const root=p.locator('#wish-rp-root'),main=root.locator('.m3-main');
    const nav=async tab=>{await root.locator('.m3-bottomnav:visible,.m3-nav:visible').first().locator('[data-arg="'+tab+'"]').tap();await main.locator('[data-key="pg-'+tab+'"]').waitFor();};
    const sub=async key=>main.locator('.m3-unified-tabs [data-arg="'+key+'"]').first().tap();
    const problems=[];
    const expect=(ok,label)=>{if(!ok)problems.push(label);};
    await main.locator('.m3-local-hub').waitFor();
    expect(await main.locator('[data-act=localRP]:is([data-arg="0"],:not([data-arg]))').count()===1,'홈 서재 설정 중복');
    await nav('memory');await sub('reference');
    const group=main.locator('.m3-actions:has([data-act=packImport])').first();
    await group.waitFor();
    const grid=await group.locator('button:visible').evaluateAll(xs=>xs.map(e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]));
    expect(grid.length===4&&new Set(grid.map(r=>r[1])).size===(width<=430?2:1)&&Math.max(...grid.map(r=>r[2]))-Math.min(...grid.map(r=>r[2]))<=1,'자료집 '+JSON.stringify(grid));
    await nav('cognition');await sub('cards');
    await main.locator('[data-inline-view=peopleCards]').waitFor();
    assert.equal(await main.locator('[data-act=managerPeople]').count(),0);
    assert.equal(await main.getByRole('button',{name:'인물 상세',exact:true}).count(),0);
    expect(!(await main.innerText()).includes('기존 인물'),'인물 편집 메뉴');
    if(width===320){
      await p.evaluate(()=>wishTest.suite.showParts('장기기억',{text:'가'.repeat(170001),jobId:'test'},'first',true));
      const split=p.locator('#rpcm-ltm-parts-dialog');
      await split.waitFor();
      await p.keyboard.press('Escape');
      await split.waitFor({state:'detached'});
      assert(await main.isVisible());
    }
    await nav('settings');await sub('rebuild');
    expect(!(await main.innerText()).includes('매니저'),'설정 상세 메뉴');
    const settingsTops=await main.locator('.m3-unified-tabs').first().locator('button').evaluateAll(bs=>bs.map(b=>b.offsetTop));
    expect(settingsTops.length===3&&new Set(settingsTops).size===1,'설정 탭 두 줄');
    await nav('ai');await sub('manual');
    if(width===320){
      await main.locator('[data-ws-action=native-summary]').tap();
      const modal=p.locator('.crack-ext-main-modal');
      await modal.waitFor();
      assert.equal(await modal.evaluate(e=>getComputedStyle(e).getPropertyValue('--ce-panel')),await root.evaluate(e=>getComputedStyle(e).getPropertyValue('--m3-sheet')));
      await modal.locator('#ce-ai-toggle-prompt').tap();
      assert(!await modal.locator('#ce-ai-generate').isVisible());
      await modal.locator('#ce-ai-prompt-back').tap();
      await modal.locator('#ce-ai-generate').waitFor();
      await modal.locator('#ce-ai-x-close').tap();
      await modal.waitFor({state:'detached'});
    }
    const tools=main.locator('details[data-open=manual-special-tools]');
    await tools.locator('summary').tap();
    const entry=tools.locator('[data-act=managerUpdate]');
    await entry.scrollIntoViewIfNeeded();const top=await main.evaluate(e=>e.scrollTop);
    await entry.tap();
    await p.locator('#rpcm-section-update').waitFor();
    expect(await root.locator('#rpcm-section-update').count()===1,'별도 매니저가 열림');
    const work=root.locator('#rpcm-overlay');
    const picker=work.getByRole('combobox',{name:'상세 도구'});
    const views=await picker.locator('option').evaluateAll(xs=>xs.map(e=>e.value));
    assert.equal(views.length,15);
    assert.equal(await picker.inputValue(),'update');
    await work.locator('#rpcm-header-search-toggle').tap();
    await work.locator('#rpcm-search-input').fill('테스트');
    await p.keyboard.press('Escape');
    if(await work.locator('#rpcm-header-search-pop').isVisible())await p.keyboard.press('Escape');
    assert(await work.isVisible());assert(!await work.locator('#rpcm-header-search-pop').isVisible());
    for(const view of views){
      await picker.selectOption(view);
      if(view==='people'){
        const people=work.locator('#rpcm-section-people');
        const manual=people.locator('details:has(#rpcm-person-import-toggle)');
        const paste=people.getByRole('button',{name:'결과 붙여넣기'});
        assert((await people.innerText()).includes('인물·인지와 별도'));
        assert.equal(await people.locator('[data-person-core-action=toggleInjection]:visible').count(),1);
        assert.equal(await people.locator('#rpcm-person-import-toggle').isVisible(),false);
        const tabs=people.locator('.rpcm-person-reader-tabs button:visible');
        assert(await tabs.evaluateAll(xs=>{
          const rs=xs.map(e=>e.getBoundingClientRect());
          return rs.length===4&&Math.max(...rs.map(r=>r.top))<Math.min(...rs.map(r=>r.bottom))&&rs.every(r=>r.right<=innerWidth+1);
        }),'인물 상세 탭 한 줄');
        await manual.locator('summary').filter({hasText:'수동 작업'}).tap();
        const actions=manual.locator('.rpcm-charlib-actions button:visible');
        assert.deepEqual(await actions.allTextContents(),['지침 편집','기록 복사','결과 붙여넣기','AI 충돌 검토']);
        assert(await actions.evaluateAll(xs=>xs.every(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1)));
        if(width===320){
          await paste.tap();
          const text=people.locator('#rpcm-person-import-text');
          await text.fill('검토 전 인물 기록');
          await manual.getByRole('button',{name:'지침 편집'}).tap();
          const guide=p.locator('#rpcm-common-guide-backdrop');
          await guide.locator('[data-guide-action=save]').tap();
          await guide.waitFor({state:'detached'});
          await text.waitFor();
          assert.equal(await text.inputValue(),'검토 전 인물 기록');
          await text.press('Escape');await text.waitFor({state:'hidden'});
          assert(await paste.evaluate(e=>e===document.activeElement));
          await paste.tap();assert.equal(await text.inputValue(),'검토 전 인물 기록');
          await manual.locator('[data-person-import-close]').tap();
        }
        await manual.locator('summary').first().tap();
        assert.equal(await paste.isVisible(),false);
        if(width===320){
          for(const [button,layer] of [['#rpcm-user-memo-open','#rpcm-user-memo-backdrop'],['#rpcm-notice-open','#rpcm-notice-backdrop'],['[data-person-core-action=addActor]','#rpcm-person-core-dialog']]){
            const opener=work.locator(button).first(),dialog=p.locator(layer);
            await opener.tap();await dialog.waitFor();
            expect(await dialog.evaluate(e=>e.contains(document.activeElement)),layer+' focus');
            if(layer==='#rpcm-person-core-dialog')await dialog.locator('[data-core-name]').fill('은서');
            await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
            assert(await work.isVisible(),layer+' closed parent');
            expect(await opener.evaluate(e=>e===document.activeElement),layer+' restore');
          }
        }
      }
      if(view==='tools'&&width===320){
        const start=work.locator('[data-ai-memory-baseline]').first();
        await start.tap();
        const baseline=p.locator('#rpcm-ai-memory-baseline-dialog');
        await baseline.waitFor();
        assert(await baseline.evaluate(e=>e.contains(document.activeElement)));
        await p.keyboard.press('Escape');await baseline.waitFor({state:'detached'});
        assert(await start.evaluate(e=>e===document.activeElement));
      }
      const section=work.locator('.rpcm-workspace[data-view="'+view+'"] .rpcm-work-content>[id^=rpcm-section-]:visible');
      await section.first().waitFor();
      assert(await section.first().evaluate(e=>e.clientHeight>0&&e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1),view);
      assert(await work.evaluate(e=>e.offsetWidth<=innerWidth&&e.offsetHeight<innerHeight&&e.scrollWidth<=e.clientWidth+1));
    }
    await p.keyboard.press('Escape');await work.waitFor({state:'detached'});
    assert(await entry.isVisible());assert(await tools.evaluate(e=>e.open));
    assert(Math.abs(await main.evaluate(e=>e.scrollTop)-top)<2);
    await entry.tap();await work.getByRole('button',{name:'뒤로',exact:true}).tap();
    await entry.waitFor();
    await entry.tap();await picker.waitFor();await nav('memory');await work.waitFor({state:'detached'});
    await sub('reference');await sub('cards');
    await main.locator('[data-act=managerItems]').tap();await picker.waitFor();
    assert.equal(await picker.inputValue(),'items');
    await work.locator('#wish-work-back').tap();
    assert(await main.locator('[data-inline-view=referenceCards]').isVisible());
    if(width===320){
      const next='9'.repeat(24);
      const move=async id=>{
        await p.evaluate(id=>history.pushState({},'',location.pathname.replace(/[^/]+$/,id)),id);
        await p.waitForFunction(id=>rp.state.currentRoom?.apiChatId===id&&!rp.state.modal,id,{timeout:12000});
        await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
        await main.waitFor();
      };
      const actors=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
        const req=rp.state.db.transaction('rooms').objectStore('rooms').get(rp.state.currentRoom.chatId);
        req.onsuccess=()=>resolve(req.result?.personUiActors||[]);req.onerror=()=>reject(req.error);
      }));
      const openPeople=async()=>{
        await nav('ai');await sub('manual');
        if(!await tools.evaluate(e=>e.open))await tools.locator('summary').tap();
        await entry.tap();await picker.selectOption('people');
        return work.locator('#rpcm-section-people');
      };
      const checkDraft=async (expected,write)=>{
        const people=await openPeople(),manual=people.locator('#rpcm-person-manual'),text=people.locator('#rpcm-person-import-text');
        assert.equal(await text.inputValue(),expected,'방·분기별 인물 붙여넣기 초안');
        assert.equal(await manual.evaluate(e=>e.open),!!expected,'방·분기별 수동 작업 펼침');
        assert.equal(await text.isVisible(),!!expected,'방·분기별 붙여넣기 표시');
        if(write){
          await manual.locator('summary').first().tap();
          await people.locator('#rpcm-person-import-toggle').tap();
          await text.fill(write);
        }
        await work.locator('#wish-work-back').tap();
      };
      const payload='[[WISH_PERSON_V1]]\n'+JSON.stringify({type:'speech',op:'upsert',key:'aa',person:'본방 인물',target:'대상자',address:'이전방 호칭',evidence:'모의 근거'})+'\n[[/WISH_PERSON_V1]]';
      const preview=p.locator('.rpcm-person-preview-backdrop');
      const begin=async()=>{
        const people=await openPeople();
        await people.locator('#rpcm-person-manual>summary').tap();
        await people.locator('#rpcm-person-import-toggle').tap();
        await people.locator('#rpcm-person-import-text').fill(payload);
        const review=people.locator('#rpcm-person-preview');
        await review.tap();await preview.waitFor();
        assert(await preview.locator('#rpcm-person-apply').isEnabled());
        await p.keyboard.press('Escape');await preview.waitFor({state:'detached'});
        assert(await review.isVisible());
        assert(await review.evaluate(e=>e===document.activeElement));
        assert.equal(await people.locator('#rpcm-person-import-text').inputValue(),payload);
        await people.locator('#rpcm-person-import-toggle').tap();
        await work.locator('[data-person-core-action=addActor]').first().tap();
        await p.locator('[data-core-name]').fill('이전 방 인물');
      };
      const original=await actors();
      await begin();await move(next);
      assert.equal(await p.locator('#rpcm-person-core-dialog').count(),0);
      const other=await actors();
      await checkDraft('','다음 방 인물 초안');
      await nav('ai');await sub('manual');await main.locator('[data-ws-action=native-summary]').tap();
      await p.locator('#ce-ai-result').fill('이 방 전용 초안');
      await move(R);assert.equal(await p.locator('.crack-ext-ai-overlay:visible').count(),0);
      assert.deepEqual(await actors(),original);
      const same=await openPeople();
      await same.locator('#rpcm-person-import-toggle').tap();
      assert.equal(await same.locator('#rpcm-person-import-text').inputValue(),payload);
      await same.locator('#rpcm-person-preview').tap();await preview.waitFor();
      await move(next);assert.equal(await preview.count(),0);
      await move(R);
      const home=await openPeople();
      await home.locator('[data-rpcm-guide=person]').tap();
      const guide=p.locator('#rpcm-common-guide-backdrop');
      await guide.locator('textarea').fill('저장하지 않은 지침');
      await move(next);assert.equal(await guide.count(),0);
      await move(R);
      const source=await openPeople();
      await source.locator('[data-utility-shortcut=conflict]').tap();
      const assistant=p.locator('#rpcm-utility-backdrop');
      await assistant.waitFor();
      await move(next);assert.equal(await assistant.count(),0);
      await move(R);await checkDraft(payload);
      await nav('ai');await sub('manual');await main.locator('[data-ws-action=native-summary]').tap();
      assert.equal(await p.locator('#ce-ai-result').inputValue(),'');
      await p.locator('#ce-ai-x-close').tap();
      await nav('settings');await sub('rebuild');await main.locator('[data-act=suiteLegacy]').tap();
      await picker.waitFor();
      await root.locator('.m3-foot [data-act=preview]').tap();await root.locator('.m3-dialog').waitFor();
      await move(next);assert.equal(await root.locator('.m3-dialog').count(),0);
      assert.deepEqual(await actors(),other);
      await nav('ai');await sub('manual');await main.locator('[data-ws-action=native-summary]').tap();
      assert.equal(await p.locator('#ce-ai-result').inputValue(),'이 방 전용 초안');
      await p.evaluate(()=>history.pushState({},'',location.pathname+'?branch=alt'));
      await p.waitForFunction(id=>rp.state.currentRoom?.chatId===id+'::branch=alt'&&!rp.state.modal,next);
      await p.locator('.crack-ext-ai-overlay:visible').first().waitFor({state:'hidden'});
      await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
      await checkDraft('','분기 인물 초안');
      await nav('ai');await sub('manual');await main.locator('[data-ws-action=native-summary]').tap();
      assert.equal(await p.locator('#ce-ai-result').inputValue(),'');
      // A partial POST failure opens an alert. Changing branches while it is open must not clear the destination's draft.
      const posts=[];
      await p.route(/\/summaries(?:\?|$)/,route=>{
        const req=route.request();
        if(req.method()!=='POST')return route.fallback();
        posts.push(req.postDataJSON().title);
        return route.fulfill({status:posts.length===1?200:500,contentType:'application/json',body:'{}'});
      });
      await p.locator('#ce-ai-result').fill('[역 앞]\n기차를 기다렸다.\n[열차 안]\n승차했다.');
      await p.locator('#ce-ai-save').tap();
      await p.getByText('일부 요약 추가 실패',{exact:true}).waitFor();
      assert.deepEqual(posts,['역 앞','열차 안']);
      await p.evaluate(()=>history.pushState({},'',location.pathname));
      await p.waitForFunction(id=>rp.state.currentRoom?.chatId===id&&!rp.state.modal,next);
      await p.locator('.crack-ext-ai-overlay:visible').first().waitFor({state:'hidden'});
      await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
      await checkDraft('다음 방 인물 초안');
      await nav('ai');await sub('manual');await main.locator('[data-ws-action=native-summary]').tap();
      assert.equal(await p.locator('#ce-ai-result').inputValue(),'이 방 전용 초안');
    }
    assert.deepEqual(problems,[]);
    assert.deepEqual(p.errors,[]);
    console.log(width,story?'story':'character + mobile',views.length,'views OK');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const w of [390,320,430,768])await check(b,w,w===390||w===768);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
