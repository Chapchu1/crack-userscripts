// Offline regressions for the two real model-picker layouts and the narrow status bar.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
const story='/stories/111111111111111111111111/episodes/222222222222222222222222';
const shapes=[[326,692],[853,684],[690,369],[380,730]];
async function install(p,character) {
  await p.evaluate(character=>{
    const composer=document.querySelector('#compose');
    const clip=document.createElement('div');
    clip.id='clip';
    clip.style.cssText='position:fixed;left:0;right:0;bottom:0;overflow:hidden';
    composer.before(clip);clip.append(composer);
    const trigger=document.querySelector('#model');
    if(character){
      trigger.setAttribute('aria-label','채팅 모드');
      trigger.setAttribute('aria-haspopup','menu');
      trigger.innerHTML='<svg width="16" height="16"><path d="M0 0L4 4"/></svg>';
    }
    window.clicks=[];window.opens=0;
    trigger.onclick=()=>{
      window.opens++;
      const host=document.createElement('div');
      if(character){
        host.setAttribute('data-radix-popper-content-wrapper','');
        host.style.transform='translate3d(10px,400px,0)';
        host.innerHTML='<div role="menu" id="choices" data-state="open"><div role="menuitemradio" data-id="pro" aria-checked="true"><b>Pro</b>할인 <span>20개 0개</span><p>더 똑똑한 캐릭터와 더 길어진 발화</p></div><div role="menuitemradio" data-id="basic" aria-checked="false"><b>Basic</b><p>캐릭터와 티키타카, 가볍게 즐기는 기본 채팅</p></div></div>';
      }else{
        const row=(key,label)=>'<button data-id="'+key+'"><span>'+label+'</span><span>102개</span><p>챗 설명</p></button>';
        host.innerHTML='<div role="dialog" data-state="open" data-vaul-drawer id="choices"><header><h2>대화 모드</h2><button>편집</button></header><div class="options">'+row('prochat_1_0','프로챗 1.0')+row('ultrachat_1_0','울트라챗 1.0')+row('fablechat_1_0','페이블챗 1.0')+'</div><button id="more">더 보기</button></div>';
        host.querySelector('#more').onclick=e=>{
          host.querySelector('.options').insertAdjacentHTML('afterbegin',row('prochat_2_5','프로챗 2.5'));
          e.currentTarget.remove();
        };
      }
      host.addEventListener('click',e=>{
        const btn=e.target.closest('[data-id]');
        if(!btn)return;
        window.clicks.push(btn.dataset.id);
        host.remove();
      });
      document.body.append(host);
    };
  },character);
  await run(p,'m',undefined,src=>src.replace('log(`loaded ${VERSION}`);','window.testModes={setModelIcon,cmiTokenOf,getNativeModelMenuButton,cmuIsCharacterChatPath};log(`loaded ${VERSION}`);'));
  await p.evaluate(()=>{
    cmu.setSettingFromQ('radiosonde',true);
    cmu.setSettingFromQ('nativeModelFilter',true);
    cmu.cmuObserveModelCatalogResponse({}, {data:{models:[
      ['프로챗 1.0','prochat_1_0'],['프로챗 2.5','prochat_2_5'],['페이블챗 1.0','fablechat_1_0'],['울트라챗 1.0','ultrachat_1_0']
    ].map(([name,crackerModel])=>({name,crackerModel}))}});
    cmu.nmfSaveVis({ultrachat_1_0:false,prochat_1_0:false});
  });
  await p.locator('#chud-model-btn').waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>testModes.getNativeModelMenuButton()?.id),'model');
  assert.equal(await p.evaluate(()=>testModes.cmuIsCharacterChatPath()),character);
}
async function bar(p) {
  await p.locator('#igx-live-popup[data-cmu-rs-portal]').waitFor();
  for(const [width,height] of shapes){
    await p.setViewportSize({width,height});await p.waitForTimeout(220);
    const r=await p.evaluate(()=>{
      const line=document.querySelector('#igx-live-barline');
      line.innerHTML=['F5 80','O5.5 100','O4.6 64','G4A 61','G3.1P 79'].map(s=>'<span class="bitem"><span class="bdot">♥</span><span class="bname">'+s.split(' ')[0]+'</span><b class="bscore">'+s.split(' ')[1]+'</b></span>').join('');
      const el=document.querySelector('#igx-live-popup');
      const rect=el.getBoundingClientRect(),input=document.querySelector('#compose').getBoundingClientRect();
      const score=document.querySelector('.bscore');
      const b=score.getBoundingClientRect();
      return {top:rect.top,bottom:rect.bottom,anchor:input.top,h:rect.height,width:rect.width,input:input.width,
        ink:getComputedStyle(score).fontWeight,size:getComputedStyle(score).fontSize,fill:getComputedStyle(document.querySelector('#igx-live-head')).backgroundColor,
        hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('#igx-live-popup')===el};
    });
    assert(r.h<=21&&r.top>0&&Math.abs(r.bottom-r.anchor+4)<2&&r.hit&&Math.abs(r.width-r.input)<2,JSON.stringify(r));
    assert.equal(r.ink,'500');assert.equal(r.size,'11.5px');assert.match(r.fill,/0\.(?:09|11)\)$/);
  }
}
async function tapModel(p){
  const slot=p.locator('#chud-model-btn');
  await slot.scrollIntoViewIfNeeded();
  const {x,y,width,height}=await slot.boundingBox();
  await p.touchscreen.tap(x+width/2,y+height/2);
}
async function open(p,keys){
  const shortcut=p.locator('[data-cmu-character-pick]');
  if(await shortcut.count()&&await p.evaluate(()=>window.opens===0))await shortcut.tap();
  else await tapModel(p);
  await p.locator('#choices[data-cmu-choice-ui]').waitFor();
  await p.waitForTimeout(240);
  const check=async()=>{
    const shown=await p.locator('#choices [data-id]:visible').evaluateAll(els=>els.map(el=>el.dataset.id));
    assert.deepEqual(shown,keys);
    assert(!await p.locator('#choices :is(header,h2,p,#more)').first().isVisible());
    const box=await p.locator('#choices').boundingBox(),v=p.viewportSize();
    assert(box.x>=0&&box.y>=0&&box.x+box.width<=v.width&&box.y+box.height<=v.height&&box.width<=114&&box.height<=keys.length*32+7,JSON.stringify(box));
  };
  await check();
  if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-'+keys[0]+'-'+keys.length+'.png'});
  await p.setViewportSize({width:820,height:648});await p.waitForTimeout(240);await check();
  await p.setViewportSize({width:364,height:720});await p.waitForTimeout(240);await check();
}
async function preferences(p){
  await p.evaluate(()=>cmu.toggleSettingsPanel());
  await p.locator('#cmu-settings-panel [data-tab=nativemodel]').tap();
  const mode=p.locator('[data-action=q-character-model][data-key=basic]');
  await mode.waitFor();
  const weights=await p.evaluate(()=>{
    const weight=s=>getComputedStyle(document.querySelector(s)).fontWeight;
    return ['.cmu-panel-title','.cmu-panel-eyebrow','.cmu-tab','[data-page=nativemodel] .lbl','[data-page=nativemodel] .note','[data-action=q-character-model]','.wrtn-markdown p'].map(weight);
  });
  assert.deepEqual(weights,['700','300','500','500','300','500','400']);
  if(process.env.AD_SHOT){
    await mode.evaluate(el=>el.scrollIntoView({block:'center'}));
    await p.waitForTimeout(350);
    await p.screenshot({path:process.env.AD_SHOT+'-model-settings.png'});
  }
  await mode.tap();
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.cmu_character_model_vis_v1)),{basic:false});
  assert.deepEqual(await p.evaluate(()=>cmu.nmfLoadVis()),{ultrachat_1_0:false,prochat_1_0:false});
  await p.evaluate(()=>cmu.toggleSettingsPanel());
  await p.waitForTimeout(350);
}
async function badges(p){
  assert.deepEqual(await p.evaluate(()=>{
    const check=role=>{
      const group=document.querySelector('[data-role='+role+']');
      group.dataset.chatMode='Pro';
      testModes.setModelIcon(group,{role,source:'api-message',messageId:group.dataset.messageGroupId});
      return group.querySelector('.cmi-model-badge')?.title||'';
    };
    return [testModes.cmiTokenOf({chatMode:'BASIC'}),check('assistant'),check('user')];
  }),['basic','Pro','']);
  await p.evaluate(()=>{
    const group=document.querySelector('[data-role=assistant]');
    group.removeAttribute('data-chat-mode');
    testModes.setModelIcon(group,{role:'assistant',source:'api-message',messageId:group.dataset.messageGroupId});
  });
  const button=p.locator('[data-cmu-character-pick]');
  assert.equal(await button.textContent(),'');
  assert.equal(await button.getAttribute('aria-label'),'캐릭터챗 모델 선택');
  assert(await button.locator('svg.cmu-char-badge[data-mode=""]').isVisible());
  // In chat bubbles the row can be flat or split into two control groups.
  // A late API answer must not put the model after the cost or the edit actions.
  const positions=await p.evaluate(()=>{
    const group=document.querySelector('[data-role=assistant]');
    const row=document.createElement('div');
    row.style.cssText='display:flex;align-items:center;justify-content:space-between';
    group.querySelector('.break-all').append(row);
    const update=(token,source='api-message')=>testModes.setModelIcon(group,{role:'assistant',source,messageId:group.dataset.messageGroupId,crackerToken:token});
    const left='<button aria-label="삭제">D</button><button aria-label="수정">E</button>';
    const right='<span class="cmu-message-badge">440자</span><button aria-label="메시지 옵션">⋯</button>';
    return ['flat','split','story'].map(type=>{
      row.className='flex items-center justify-between '+(type==='story'?'mt-2':'mt-1');
      row.innerHTML=type==='flat'?left+right:
        '<div style="display:flex" class="flex items-center '+(type==='story'?'space-x-3':'gap-1')+'">'+left+'</div><div class="flex flex-row gap-2 items-center">'+right+'</div>';
      // Start with a delayed row and a DOM-only scan of the same answer.
      if(type==='flat')update(null,'dom');
      else update('pro');
      const slot=row.querySelector('[data-cmu-character-pick]').parentNode;
      slot.insertAdjacentHTML('beforeend','<span class="cac-answer-cost">20개</span>');
      update('basic');
      update(null,'dom');
      const badge=row.querySelector('[data-cmu-character-pick]');
      const x=el=>el.getBoundingClientRect().x;
      const first=[...row.querySelectorAll('button,.cac-answer-cost,.cmu-message-badge')].every(el=>x(el)>=x(badge));
      return [group.querySelectorAll('[data-cmu-character-pick]').length,first,badge.querySelector('svg').dataset.mode];
    });
  });
  assert.deepEqual(positions,Array(3).fill([1,true,'basic']));
}
// The live site has also served this popover with no roles or button tags.
// A different popup containing a price comparison must stay untouched.
async function plainCharacter(p){
  await p.waitForTimeout(320);
  await p.evaluate(()=>{
    document.getElementById('model').onclick=()=>{
      const choices=document.createElement('div');
      choices.id='plain';
      choices.className='absolute';
      choices.innerHTML='<div data-key="pro"><div><b>Pro</b><small>할인</small></div><div>더 똑똑한 캐릭터와 채팅</div></div><div data-key="basic"><div><b>Basic</b></div><p>캐릭터와 티키타카, 가볍게 즐기는 기본 채팅</p></div>';
      choices.onclick=event=>{window.plainKey=event.target.closest('[data-key]')?.dataset.key;choices.remove();};
      document.body.append(choices);
    };
    document.body.insertAdjacentHTML('beforeend','<div id="purchase" role="dialog"><button>Pro</button><button>Basic</button></div>');
    cmu.cmuObserveModelCatalogResponse({}, {data:{models:[{name:'Pro',crackerModel:'pro'},{name:'Basic',crackerModel:'basic'}]}});
  });
  await tapModel(p);
  await p.locator('#plain[data-cmu-choice-ui]').waitFor();
  assert.equal(await p.locator('#purchase[data-cmu-choice-ui]').count(),0);
  assert.equal(await p.locator('#plain [data-cmu-choice-part=row]:visible').count(),1);
  assert.equal(await p.locator('#plain [data-key=basic]').isVisible(),false);
  await p.locator('#plain [data-key=pro]').tap();
  assert.equal(await p.evaluate(()=>window.plainKey),'pro');
  await p.evaluate(()=>{document.getElementById('purchase').remove();cmu.toggleSettingsPanel();});
  await p.locator('[data-tab=nativemodel]').tap();
  assert.equal(await p.locator('[data-action=q-nmf-chip]').count(),4);
  assert(!await p.locator('[data-action=q-character-model][data-key=basic]').evaluate(el=>el.classList.contains('ck')));
  await p.evaluate(()=>cmu.toggleSettingsPanel());
}


(async()=>{
  const b=await browser();
  try{
    for(const character of [true,false]){
      const p=await page(b,{width:370,height:718,path:character?undefined:story});
      p.setDefaultTimeout(4000);
      try{
        await install(p,character);
        await bar(p);
        if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-bar-'+character+'.png'});
        if(character){
          await badges(p);
          await open(p,['pro','basic']);
          assert(await p.locator('#chud-model-btn svg.cmu-character-mode[data-mode=pro]').isVisible());
          await p.locator('[data-id=basic]').tap();
          await p.locator('#chud-model-btn svg.cmu-character-mode[data-mode=basic]').waitFor();
          await preferences(p);
          await open(p,['pro']);
          await p.locator('[data-id=pro]').tap();
        }else{
          for(const key of ['fablechat_1_0','prochat_2_5']){
            await open(p,['prochat_2_5','fablechat_1_0']);
            await p.locator('[data-id='+key+']').tap();
          }
        }
        assert.deepEqual(await p.evaluate(()=>[opens,...clicks]),character?[2,'basic','pro']:[2,'fablechat_1_0','prochat_2_5']);
        if(character)await plainCharacter(p);
        assert.deepEqual(p.errors,[]);
        console.log('PASS',character?'character':'story');
      } catch(e) {
        console.error(e);process.exitCode=1;
        if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+(character?'-char':'-story')+'-failed.png'});
      } finally {await p.close();}
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
