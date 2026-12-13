// Mobile drawer with an output-settings footer and the character chat toolbar.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
const {setup,select}=require('./chat-art.cjs');
const story='/stories/111111111111111111111111/episodes/222222222222222222222222';
const options=['페이블챗 1.0','울트라챗 1.0','하이퍼챗 4.0','프로챗 1.0','하이퍼챗 3.0','하이퍼챗 2.0','하이퍼챗 1.5','하이퍼챗 1.0','슈퍼챗 3.0','슈퍼챗 2.5','프로챗 2.5','파워챗'];
async function mixed(p){
  await p.route('**/model-icon/hyper.svg',r=>r.fulfill({contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="#618aff" d="M9 0L1 9h6l-1 7 9-10H9z"/></svg>'}));
  await p.evaluate(labels=>{
    window.chosen=[];
    const trigger=document.querySelector('#model');
    trigger.onclick=()=>{
      const row=(name,i)=>'<div style="display:flex;flex-direction:column;justify-content:center;height:64px" class="cursor-pointer" data-idx="'+i+'"><div><span>'+name+'</span><span>'+(i===2?'권장':'')+'</span><span>102개</span></div><p>설명 · Gemini 2.5 Pro</p></div>';
      const sheet=document.createElement('div');
      sheet.id='modes';
      sheet.setAttribute('role','dialog');
      sheet.setAttribute('data-vaul-drawer','');
      sheet.style.cssText='position:fixed;bottom:0;width:100vw;height:82vh;background:#111;overflow:auto';
      sheet.innerHTML='<div><h2>대화 모드</h2><button>편집</button></div><div>'+labels.slice(0,4).map(row).join('')+'</div>'+
        '<section><h3>더 많은 대화 모드</h3>'+labels.slice(4).map((s,i)=>row(s,i+4)).join('')+'</section>'+
        '<footer><h3>답변 길이 및 생각 깊이 설정</h3><button>편집</button></footer><button>접기</button>';
      sheet.onclick=e=>{
        const target=e.target.closest('[data-idx]');
        if(target){chosen.push(+target.dataset.idx);sheet.remove();}
      };
      sheet.querySelector('[data-idx="1"]').setAttribute('aria-selected','true');
      sheet.querySelector('[data-idx="2"] span').insertAdjacentHTML('beforebegin','<img src="/model-icon/hyper.svg" width="14" height="14" alt="">');
      sheet.querySelector('[data-idx="1"] p').textContent='처음이라면 추천하는 모델';
      if(!chosen.length){
        const rows=sheet.querySelectorAll('[data-idx]');
        rows.forEach(el=>el.remove());
        setTimeout(()=>{
          sheet.children[1].append(...Array.from(rows).slice(0,4));
          sheet.querySelector('section').append(...Array.from(rows).slice(4));
        },180);
      }
      document.body.append(sheet);
    };
  },options);
  await run(p,'m');
  const picks=[0,10,11,2];
  for(const idx of picks){
    await p.locator('#chud-model-btn').tap();
    const list=p.locator('#modes[data-cmu-choice-ui]');
    await list.waitFor();
    const box=await list.boundingBox();
    assert(box.width===128&&box.height===199&&box.y>=0&&box.x>=0&&box.y+box.height<=p.viewportSize().height,JSON.stringify(box));
    assert.deepEqual(await list.locator('[data-cmu-choice-part=row]:visible').evaluateAll(rows=>rows.map(r=>r.dataset.cmuChoiceText)),options);
    assert.equal(await list.locator('footer:visible,p:visible,h2:visible,button:visible').count(),0);
    assert(await list.locator('[data-cmu-choice-part=row]:visible').evaluateAll(rows=>rows.every(el=>{
      const css=getComputedStyle(el);
      return (css.display==='grid'||css.flexDirection==='row')&&el.offsetHeight===31&&el.scrollWidth<=el.clientWidth+1;
    })));
    const badge=list.locator('[data-cmu-choice-recommended]');
    assert.equal(await badge.count(),1);
    assert.equal(await badge.getAttribute('data-idx'),'2');
    assert.equal(await badge.getAttribute('aria-description'),'제작자 권장 모델');
    assert.equal(await list.locator('[data-cmu-choice-current]').getAttribute('data-idx'),'1');
    assert.match(await badge.evaluate(el=>getComputedStyle(el,'::before').content),/권장/);
    assert.match(await badge.evaluate(el=>getComputedStyle(el,'::after').backgroundImage),/hyper.svg/);
    if(process.env.AD_SHOT&&idx===0)await p.screenshot({path:process.env.AD_SHOT+'-drawer.png'});
    if(idx===0){
      // The site can reuse existing rows and update their badges in place.
      await badge.locator('span').nth(1).evaluate(el=>el.textContent='');
      await badge.waitFor({state:'detached'});
      assert.equal(await list.locator('[aria-description]').count(),0);
      await list.locator('[data-idx="1"] span').first().evaluate(el=>el.title='제작자 권장 모델');
      await badge.waitFor();
      assert.equal(await badge.getAttribute('data-idx'),'1');
      assert.equal(await badge.getAttribute('data-cmu-choice-current'),'');
      await badge.locator('span').first().evaluate(el=>el.removeAttribute('title'));
      await badge.waitFor({state:'detached'});
      assert.equal((await list.boundingBox()).width,114);
    }
    await list.locator('[data-idx="'+idx+'"]').tap();
    await list.waitFor({state:'detached'});
    await p.waitForTimeout(220);
  }
  assert.deepEqual(await p.evaluate(()=>chosen),picks);
  await p.evaluate(()=>{
    document.body.insertAdjacentHTML('beforeend','<div role="dialog" id="edit"><h2>답변 길이 및 생각 깊이 설정</h2><h3><button aria-controls="one">하이퍼챗 4.0</button></h3><h3><button aria-controls="two">페이블챗 1.0</button></h3><button>저장</button></div>');
  });
  await p.waitForTimeout(300);
  assert.equal(await p.locator('#edit[data-cmu-choice-ui]').count(),0);
  await p.evaluate(()=>{document.getElementById('edit').remove();cmu.setSettingFromQ('modelUiSkin',false);});
  await p.locator('#chud-model-btn').tap();
  await p.waitForTimeout(280);
  assert(await p.locator('#modes footer').isVisible());
  assert.equal(await p.locator('#modes[data-cmu-choice-ui]').count(),0);
}
// A real phone taps the center of the visible glyph. On Chromium the site's
// own control should receive the trusted touch in its original DOM subtree.
async function tapGlyph(p){
  const btn=p.locator('#chud-model-btn');
  await btn.waitFor({state:'visible'});
  const {x,y,width,height}=await btn.boundingBox();
  const neighbor=await p.locator('#chud-theme-btn').boundingBox();
  assert.equal(width,neighbor.width);
  assert.equal(height,neighbor.height);
  const cx=x+width/2,cy=y+height/2;
  const hit=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-cmu-model-relocated]')?.textContent,[cx,cy]);
  assert.match(hit||'',/^(Pro|Basic)$/);
  await p.touchscreen.tap(cx,cy);
}
async function character(p){
  await p.evaluate(()=>{
    window.events=[];
    const trigger=document.getElementById('model');
    trigger.removeAttribute('aria-label');
    trigger.removeAttribute('aria-haspopup');
    trigger.innerHTML='<span>Pro</span>';
    trigger.setAttribute('data-state','closed');
    trigger.setAttribute('aria-controls','charList');
    trigger.onpointerdown=e=>{
      if(!e.isTrusted||e.pointerType!=='touch'||e.button!==0)return;
      events.push('open');
      trigger.setAttribute('data-state','open');
      const menu=document.createElement('div');
      menu.id='charList';
      menu.setAttribute('role','menu');
      menu.innerHTML='<button>Pro</button><button>Basic</button>';
      menu.onclick=event=>{
        events.push(event.target.textContent);
        trigger.firstChild.textContent=event.target.textContent;
        trigger.setAttribute('data-state','closed');
        menu.remove();
      };
      document.body.append(menu);
    };
    trigger.onclick=e=>{if(!e.isTrusted)events.push('unexpected second action');};
  });
  await run(p,'m');
  const trigger=p.locator('#chud-model-btn');
  await tapGlyph(p);
  await p.locator('#charList[data-cmu-choice-ui]').waitFor();
  assert.equal(await trigger.textContent(),'');
  assert(await trigger.locator('svg[data-mode=pro]').isVisible());
  assert.match(await trigger.getAttribute('aria-label'),/^Pro/);
  if(process.env.AD_SHOT)await p.screenshot({path:process.env.AD_SHOT+'-character.png'});
  await p.locator('#charList button').last().tap();
  await trigger.locator('svg[data-mode=basic]').waitFor();
  await p.waitForTimeout(350);
  assert.deepEqual(await p.evaluate(()=>events),['open','Basic']);
  assert.equal(await p.locator('textarea:focus').count(),0);
}
// Inline mode menus can live inside a clipped or blurred composer. Keep
// their original actions above the keyboard, also when the phone unfolds.
async function inline(p){
  await p.evaluate(()=>{
    const composer=document.getElementById('compose');
    composer.style.cssText+=';backdrop-filter:blur(4px);overflow:hidden;isolation:isolate';
    const original=document.getElementById('model');
    const control=document.createElement('div');
    control.className='cursor-pointer';
    control.innerHTML='<span>Pro</span>';
    original.replaceWith(control);
    window.events=[];
    control.firstChild.onclick=e=>{
      if(!e.isTrusted)return;
      const popup=document.createElement('div');
      popup.id='inline';
      popup.className='absolute';
      popup.style.cssText='position:absolute;background:black';
      popup.innerHTML='<button>Pro</button><button>Basic</button>';
      popup.onclick=ev=>{
        events.push(ev.target.textContent);
        control.firstChild.textContent=ev.target.textContent;
        popup.remove();
      };
      if(!events.length)control.after(popup);
      else control.append(popup);
    };
  });
  await run(p,'m');
  for(const [width,key] of [[365,'Basic'],[820,'Pro']]){
    await p.setViewportSize({width,height:706});
    await p.waitForTimeout(300);
    await tapGlyph(p);
    const popup=p.locator('#inline[data-cmu-choice-ui]');
    await popup.waitFor();
    const box=await popup.boundingBox(),button=await p.locator('#chud-model-btn').boundingBox();
    assert(box.y+box.height<=button.y&&box.y>=0&&box.x>=0&&box.width===96,JSON.stringify(box));
    await popup.getByRole('button',{name:key,exact:true}).tap();
    await p.locator('#chud-model-btn [data-mode='+key.toLowerCase()+']').waitFor();
  }
  assert.deepEqual(await p.evaluate(()=>events),['Basic','Pro']);
  await p.evaluate(()=>cmu.setSettingFromQ('hideInputModelButton',false));
  await p.waitForTimeout(300);
  assert.equal(await p.locator('[data-cmu-model-relocated]').count(),0);
  assert.equal(await p.locator('html[data-cmu-character-touch]').count(),0);
}
// Without CSS anchors, activation must reach a listener on the child span.
async function fallback(p){
  await p.evaluate(()=>{
    const supports=CSS.supports.bind(CSS);
    CSS.supports=(...a)=>!a.join(' ').includes('anchor(')&&supports(...a);
    const model=document.getElementById('model');
    model.innerHTML='<span>Pro</span>';
    window.events=[];
    model.firstChild.onpointerdown=e=>{
      if(e.pointerType!=='touch')return;
      events.push('open');
      model.dataset.state='open';
      document.body.insertAdjacentHTML('beforeend','<div id="fallback" role="menu"><button>Pro</button><button>Basic</button></div>');
      document.getElementById('fallback').onclick=event=>{
        events.push(event.target.textContent);
        model.firstChild.textContent=event.target.textContent;
        model.dataset.state='closed';
        event.currentTarget.remove();
      };
    };
    model.onclick=()=>events.push('unwanted toggle');
  });
  await run(p,'m');
  await p.locator('#chud-model-btn').tap();
  await p.locator('#fallback[data-cmu-choice-ui] button').last().tap();
  await p.locator('#chud-model-btn [data-mode=basic]').waitFor();
  await p.waitForTimeout(200);
  assert.deepEqual(await p.evaluate(()=>events),['open','Basic']);
}
// On a full-width input the portal is inset by 2px. A theme must not
// shrink the input to match the inset and then expand it on the next frame.
async function combined(b,kind){
  const p=await setup(b,kind,false,365);
  try{
    await select(p,kind==='room'?'chiihula':'chiijudy');
    await p.evaluate(()=>{
      const button=document.createElement('div');
      button.className='cursor-pointer';
      button.dataset.chatMode='pro';
      button.innerHTML='<span>Pro</span>';
      document.getElementById('model').replaceWith(button);
      window.chosen=[];
      button.onpointerdown=()=>{
        const menu=document.createElement('div');
        menu.className='absolute';menu.id='choices';
        menu.innerHTML='<div data-key="pro"><span>Pro</span><p>더 똑똑한 캐릭터와 채팅</p></div><div data-key="basic"><span>Basic</span><p>티키타카 기본 채팅</p></div>';
        menu.onclick=event=>{
          const pick=event.target.closest('[data-key]');
          if(!pick)return;
          chosen.push(pick.dataset.key);
          button.dataset.chatMode=pick.dataset.key;menu.remove();
        };
        document.body.append(menu);
      };
    });
    await run(p,'m');
    await p.evaluate(()=>cmu.setSettingFromQ('radiosonde',true));
    await p.locator('#igx-live-popup[data-cmu-rs-portal]').waitFor();
    await p.waitForTimeout(350);
    const btn=p.locator('#chud-model-btn');
    const positions=await btn.evaluate(async el=>{
      const samples=[];
      for(let i=0;i<8;i++){
        await new Promise(requestAnimationFrame);
        samples.push(el.getBoundingClientRect().left);
      }
      return samples;
    });
    assert.equal(new Set(positions).size,1,JSON.stringify(positions));
    await tapGlyph(p);
    await p.locator('#choices[data-cmu-choice-ui]').waitFor();
    assert.equal(await p.locator('#choices').count(),1);
    await p.locator('#choices [data-key=basic]').tap();
    await btn.locator('[data-mode=basic]').waitFor();
    await p.waitForTimeout(200);
    assert.deepEqual(await p.evaluate(()=>chosen),['basic']);
    assert.deepEqual(p.errors,[]);
    console.log('PASS toolbar with',kind);
  }finally{await p.close();}
}
(async()=>{
  const b=await browser();
  try {
    for(const test of [fallback,inline,mixed,character]){
      const p=await page(b,{path:test===mixed?story:undefined,width:354,height:684});
      p.setDefaultTimeout(2700);
      try{await test(p);assert.deepEqual(p.errors,[]);console.log('PASS',test.name);}
      catch(e){console.error(test.name,e);process.exitCode=1;}
      finally{await p.close();}
    }
    for(const kind of ['room','csp'])await combined(b,kind);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
