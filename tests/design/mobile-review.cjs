// Offline interaction regressions. Use the same Playwright setup as matrix.cjs.
const assert = require('node:assert/strict');
const {browser,page,run,R} = require('./fixture.cjs');
const sizes=[[320,600],[378,730],[853,655],[965,470],[350,690]];
async function fit(p,selector) {
  for (const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(240);
    const r=await p.locator(selector).evaluate(el=>{
      const b=el.getBoundingClientRect();
      return [Math.round(b.x),Math.round(b.y),Math.round(b.right),Math.round(b.bottom),el.scrollWidth-el.clientWidth];
    });
    assert(r[0]>=-1 && r[1]>=-1 && r[2]<=width+1 && r[3]<=height+1 && r[4]<=2 && r[2]>r[0],selector+' '+[width,height]+' '+r);
  }
}
async function review(p) {
  await run(p,'rp',undefined,source=>source
    .replace('WSUITE.coreRefiner=', 'window.testRP={settings,fillPrompt,normalizeReviewResult,protectReviewPresentation,saveSelectedReviewExceptions,readReviewExceptions,showCorrectionConfirm,normalizeMessage,getChatId,correctionIssueGroups,openSettings}; $&'));
  // The shared fixture may dispatch open before the manager has mounted.
  await p.waitForFunction(()=>document.documentElement.hasAttribute('data-wish-rp-manager-ready')&&window.rp.state.currentRoom);
  await p.evaluate(()=>document.dispatchEvent(new CustomEvent('wish-rp-manager:open')));
  await p.waitForFunction(()=>document.querySelector('#wish-rp-root .m3-main')?.innerText.includes('자동 검수'),null,{timeout:8500});
  assert(await p.evaluate(()=>{
    const home=document.querySelector('#wish-rp-root .m3-main').innerText;
    return home.indexOf('자동 검수')>home.indexOf('기억 정리')&&home.includes('기억 정리');
  }));
  const weights=await p.locator('#wish-rp-root').evaluate(root=>{
    const weight=selector=>getComputedStyle(root.querySelector(selector)).fontWeight;
    return [weight('.m3-head .m3-room-titlebar strong'),weight('.m3-brand'),weight('.m3-bottomnav button'),
      ...new Set([...root.querySelectorAll('.m3-main :is(button,b,strong,h2,h3)')].map(el=>getComputedStyle(el).fontWeight))];
  });
  assert.deepEqual(weights.slice(0,3),['700','300','500']);
  assert(weights.slice(3).every(w=>Number(w)<=500),JSON.stringify(weights));
  await p.getByText('설정',{exact:true}).last().click();
  await p.locator('[data-act=wishColorMode][data-arg=light]').first().click();
  await p.waitForFunction(()=>document.documentElement.dataset.wishAppearance==='light');
  assert.equal(await p.evaluate(()=>document.body.dataset.theme),'dark');
  await fit(p,'.m3-shell');
  await p.getByText('AI·자동화',{exact:true}).last().click();
  await p.getByText('응답 교정',{exact:true}).last().click();
  await p.getByText('고급 · 로어 세부 설정',{exact:true}).last().click();
  await p.locator('[data-act=suiteLore]').last().click();
  await p.locator('.lore-inj-modal').first().waitFor();
  await fit(p,'.lore-inj-modal');
  if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-lore.png'});
  // Serve the same response to both source and active conversation checks.
  const message={id:'abcdabcdabcdabcdabcdabcd',chatId:R,role:'assistant',content:'민준은 3시에 우산을 샀다.'};
  const messages='/'+R+'/messages';
  await p.route(url=>url.pathname.endsWith(messages),route=>route.fulfill({json:{result:'SUCCESS',data:{messages:[message],hasNext:false}}}));
  await p.route(url=>url.pathname.endsWith(messages+'/'+message.id),route=>route.fulfill({json:{result:'SUCCESS',data:message}}));
  const results=await p.evaluate(message=>{
    const t=testRP;
    const list=[
      ['"안녕"','"안녕"','"'],['“안녕”','“안녕”','"안녕"'],['| 민준(전화)\n"안녕"','안녕',''],
      ['민준은 웃었다.','민준','김민준'],['| 김민준\n“민준아!”','민준아','김민준아'],
      ['| **🙂민준**(문자)\n"오늘?"','민준','김민준'],
      ['민준은 웃었다.\n| 민준\n“응.”','| 민준','| 김민준'],
      ['| 민준\n“응.”','민준','김민준'],['비가 온다.','비','눈'],['시각은 3시다.','3시','4시'],
      ['| 김민준\n“안녕','“안녕','“안녕”'],['“선배님”','선배님','팀장님'],
      ['Amy smiled.','Amy','Amy Jo'],['| Amy\n“Hello.”','Amy','Amy Jo'],
      ['| 김민준\n“좋아.”','좋아','싫어'],
      ['| 김민준\n"안녕"','| 김민준\n"안녕"','| 김민준\n"'],
      ['남편은 웃었다.','남편','전남편']
    ];
    const checks=list.map(([text,from,to])=>t.protectReviewPresentation(text,t.normalizeReviewResult({replacements:[{from,to}]}),'김민준 Amy Jo 전남편').verdict==='PASS');
    const target=t.normalizeMessage(message),text=target.content;
    const parsed=t.normalizeReviewResult({reason:'혼합',replacements:[{from:'민준',to:'김민준'},{from:'3시',to:'4시'},{from:'우산',to:'책'}]});
    const safe=t.protectReviewPresentation(text,parsed,'김민준');
    window.sample={text,parsed:safe};
    t.showCorrectionConfirm({target,corrected:'민준은 4시에 책을 샀다.',reason:safe.reason,parsed:safe});
    return checks;
  },message);
  assert.deepEqual(results,[true,true,true,true,true,false,false,false,false,false,false,false,true,false,false,true,false]);
  const overlay='#wish-rpcore-refiner-confirm';
  await fit(p,'.rr-confirm-box');
  const choices=p.locator(overlay+' .rr-change-card input');
  assert.equal(await choices.count(),2);
  await p.locator(overlay+' [data-exception]').check();
  await choices.nth(1).uncheck();
  await choices.nth(0).uncheck();
  assert(await p.locator(overlay+' [data-act=keep]').isDisabled());
  await choices.first().check();
  if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-check.png'});
  await p.locator(overlay+' [data-act=keep]').click();
  await p.locator(overlay).waitFor({state:'detached'});
  const stored=await p.evaluate(()=>{
    const t=testRP, rows=t.readReviewExceptions(), room=t.getChatId(),{text,parsed}=sample;
    const run=(id,x=parsed)=>t.protectReviewPresentation(text,x,'',rows,id).replacements.map(r=>r.to);
    const dedup=t.saveSelectedReviewExceptions(t.correctionIssueGroups(text,parsed).slice(0,1),room);
    return [rows.length,rows[0]?.room===room,dedup,run(room),run('elsewhere'),run(room,t.normalizeReviewResult({replacements:[{from:'3시',to:'5시'}]}))];
  });
  assert.deepEqual(stored,[1,true,0,['책'],['4시','책'],['5시']]);
  await p.evaluate(()=>testRP.openSettings());
  const field=p.locator('.rr-exception-list textarea').first();
  await field.scrollIntoViewIfNeeded();
  assert.deepEqual(await field.evaluate(el=>[el.offsetHeight,getComputedStyle(el).resize,el.readOnly]),[56,'none',true]);
  await fit(p,'.rr-settings-sheet');
  await p.locator('.rr-exception-list button').first().click();
  assert.equal(await p.evaluate(()=>testRP.readReviewExceptions().length),0);
  const prompt=await p.evaluate(()=>{
    const t=testRP;
    const saved=t.settings.template;t.settings.template='custom';
    const output=t.fillPrompt('{userImpersonationRule} {passWord} {message}',{message:'fixture'});
    t.settings.template=saved;
    return output;
  });
  assert(!prompt.includes('{passWord}')&&!prompt.includes('{userImpersonationRule}')&&prompt.includes('PASS fixture')&&prompt.includes('speaker label'));
}
async function mobile(p) {
  await run(p,'m');
  await p.evaluate(()=>cmu.setSettingFromQ('autoHideHeader',true));
  const handle=p.locator('#cmu-top-reveal-handle');
  await handle.waitFor({state:'visible'});
  await p.waitForTimeout(500);
  await handle.tap();
  await p.waitForFunction(()=>document.documentElement.classList.contains('cmu-header-reveal'),null,{timeout:1500});
  await p.waitForFunction(()=>!document.documentElement.classList.contains('cmu-header-reveal'),null,{timeout:3900});
  const box=await handle.boundingBox();
  const c=await p.context().newCDPSession(p);
  for(const [type,dy] of [['touchStart',0],['touchMove',8],['touchMove',55],['touchEnd',0]]){
    await c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+box.width/2,y:box.y+box.height/2+dy}]});
  }
  await p.waitForFunction(()=>document.documentElement.classList.contains('cmu-header-reveal'),null,{timeout:1200});
  await p.evaluate(()=>{
    cmu.setSettingFromQ('autoHideHeader',false);
    const dialog=document.createElement('div');
    dialog.id='choices';
    dialog.setAttribute('role','dialog');dialog.dataset.state='open';dialog.dataset.vaulDrawer='';
    const items=['페이블챗 1.0','울트라챗 1.0','하이퍼챗 4.0','프로챗 1.0'];
    dialog.innerHTML='<h2>대화 모드</h2><button>편집</button>'+items.map((label,i)=>'<button data-item="'+i+'"><span style="overflow:hidden;white-space:nowrap;max-width:35px">'+label+'</span><small>102개</small><p>긴 설명과 모델 정보가 모두 보이는지 확인합니다.</p></button>').join('')+'<button>더 보기</button>';
    window.chosen=[];
    for(const b of dialog.querySelectorAll('[data-item]'))b.onclick=()=>chosen.push(b.dataset.item);
    document.body.append(dialog);
  });
  await p.locator('[data-cmu-choice-ui=drawer]').waitFor();
  await fit(p,'#choices');
  if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-model.png'});
  assert.equal(await p.locator('[data-cmu-choice-part=row]').count(),4);
  for(const button of await p.locator('#choices [data-item]').all())await button.tap();
  assert.deepEqual(await p.evaluate(()=>chosen),['0','1','2','3']);
  assert(!await p.locator('#choices h2').isVisible());
  assert.deepEqual(await p.locator('#choices [data-item]').evaluateAll(tags=>tags.map(t=>t.dataset.cmuChoiceText)),['페이블챗 1.0','울트라챗 1.0','하이퍼챗 4.0','프로챗 1.0']);
  assert(await p.locator('#choices [data-item]').evaluateAll(tags=>tags.every(t=>getComputedStyle(t,'::after').content.includes(t.dataset.cmuChoiceText)&&t.scrollWidth<=t.clientWidth+1&&t.scrollHeight<=t.clientHeight+1)));
  const radio=await p.evaluate(()=>{
    cmu.setSettingFromQ('radiosonde',true);
    return Boolean(document.querySelector('#igx-live-barline'));
  });
  if(!radio)await p.locator('#igx-live-barline').waitFor();
  const bar=await p.evaluate(()=>{
    const el=document.querySelector('#igx-live-barline');
    el.innerHTML='<span class="bitem"><span class="bname">ABC</span><b class="bscore">92</b></span>'.repeat(12);
    return [getComputedStyle(el.querySelector('.bscore')).fontSize,el.scrollWidth>el.clientWidth,getComputedStyle(document.querySelector('#igx-live-head')).backgroundColor];
  });
  assert.equal(bar[0],'11.5px');
  assert(bar[1]);
  await p.evaluate(()=>{cmu.setSettingFromQ('modelUiSkin',false);cmu.setSettingFromQ('radiosondeSkin',false);});
  await p.waitForFunction(()=>!document.querySelector('[data-cmu-choice-ui]')&&document.documentElement.dataset.cmuRsSkin==='off');
  assert.notEqual(await p.evaluate(()=>getComputedStyle(document.querySelector('#igx-live-head')).backgroundColor),bar[2]);
  await p.evaluate(()=>{
    cmu.setSettingFromQ('radiosonde',false);
    document.querySelector('#choices').remove();
    cmu.setSettingFromQ('modelUiSkin',true);
    document.body.insertAdjacentHTML('beforeend','<div id="depth" role="dialog" data-state="open"><h2>답변 길이 및 생각 조절</h2><div><div><h3><button aria-expanded="true" aria-controls="length">하이퍼챗 4.0 최대 282개</button></h3><div role="region" id="length"><div><div>답변 최대 길이<input type="range"></div><div>생각 깊이<input type="range"></div></div></div></div><div><h3><button aria-expanded="false" aria-controls="other">페이블챗 1.0</button></h3></div></div><footer><button>저장</button></footer></div>');
  });
  await p.locator('#depth.cmu-output-dialog').waitFor();
  await fit(p,'#depth');
  assert.equal(await p.locator('.cmu-output-card').count(),2);
  assert.equal(await p.locator('#depth h2').evaluate(el=>getComputedStyle(el).fontWeight),'700');
  assert.equal(await p.locator('#depth .cmu-output-trigger').first().evaluate(el=>getComputedStyle(el).fontWeight),'500');
  assert(await p.locator('.cmu-output-trigger').evaluateAll(buttons=>buttons.every(el=>el.offsetHeight<=92)));
  if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-depth.png'});
}
async function theme(p,kind) {
  await p.evaluate(()=>{
    const host=document.querySelector('main');
    const replacement=document.createElement('div');
    replacement.setAttribute('role','main');
    replacement.append(...host.childNodes);
    host.replaceWith(replacement);
    document.querySelector('.break-all.rounded-xl').insertAdjacentHTML('beforebegin','<div class="break-all px-0 py-0"><div class="wrtn-markdown">지문</div></div>');
  });
  await run(p,kind,undefined,s=>s.replace('  function isProbablyNovelBubble(bubble) {','  window.packStyles=[...Object.keys(ADDED_THEME_TONES),...USER_THEME_INDEX.keys()]; function isProbablyNovelBubble(bubble) {'));
  const styles=await p.evaluate(()=>[...new Set(window.packStyles)]);
  assert.equal(styles.length,44);
  const check=async key=>{
    await p.evaluate(key=>(window.CSPGeneratedBackgroundBlur||window.CrackCustomRoomBackground).saveSettings({uiStyle:key}),key);
    await p.waitForFunction(key=>document.documentElement.dataset.sgbUiStyle===key,key);
    await p.waitForTimeout(70);
    const ok=await p.evaluate(()=>{
      const background=el=>el&&getComputedStyle(el).backgroundImage!=='none';
      return ['user','assistant'].every(role=>background(document.querySelector('[data-sgb-bubble="chat"][data-sgb-message-role="'+role+'"]'))) &&
        !background(document.querySelector('[data-sgb-bubble="novel"]'))&&document.querySelector('#compose').hasAttribute('data-sgb-input-box')&& (background(document.querySelector('#compose'))||!['rgb(40, 40, 40)','rgba(0, 0, 0, 0)'].includes(getComputedStyle(document.querySelector('#compose')).backgroundColor));
    });
    assert(ok,kind+' '+key);
  };
  await check('cinnadream');
  const layout=async novel=>{
    await p.evaluate(novel=>{
      for(const role of ['assistant','user']){
        const el=document.querySelector('[data-role="'+role+'"] .break-all:not(.px-0)');
        el.className=novel?'break-all rounded-none bg-transparent':'break-all rounded-xl bg-surface_chat_secondary';
      }
    },novel);
    await p.waitForFunction(novel=>{
      const rows=[...document.querySelectorAll('[data-role] .break-all:not(.px-0)')];
      return rows.length===2&&rows.every(el=>el.dataset.sgbBubble===(novel?'novel':'chat')&&
         (getComputedStyle(el).backgroundImage==='none')===novel);
    },novel,{timeout:2600});
  };
  await layout(true);
  await layout(false);
  for (const style of styles)await check(style);
}
(async()=>{
  const b=await browser();
  try {
    for (const kind of process.argv.length>2?process.argv.slice(2):['rp','m','csp','room']){
      const p=await page(b,{width:378,height:740,path:kind==='m'?'/stories/111111111111111111111111/episodes/222222222222222222222222':undefined});
      p.setDefaultTimeout(4000);
      try {
        if(kind==='rp')await review(p);
        else if(kind==='m')await mobile(p);
        else await theme(p,kind);
        assert.deepEqual(p.errors,[]);
        console.log('PASS',kind);
      } catch(e) {
        if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-'+kind+'-failure.png'});
        console.error(kind,e);process.exitCode=1;
      } finally { await p.close(); }
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
