'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function genericList(b){
 const p=await page(b,{width:390,height:750});
 try{
  await p.context().setOffline(true);
  await run(p,'m');
  await p.locator('#compose textarea').tap();
  await p.keyboard.insertText('/');
  await p.evaluate(()=>{
   const pop=document.createElement('div');
   pop.style.cssText='position:fixed;left:8px;bottom:280px;width:374px;max-height:330px;display:flex;flex-direction:column;overflow:hidden';
   pop.innerHTML='<div><button role="tab">제작자 단축어</button><button role="tab"><span style="display:contents">내 단축어</span></button></div>'+
    '<div id="commands">'+Array.from({length:50},(_,i)=>'<div style="height:50px"><span>/여행'+i+'</span><button aria-label="더보기">…</button></div>').join('')+'</div>'+
    '<div><button>+ 단축어 추가</button></div>';
   document.body.append(pop);
  });
  const entry=p.getByRole('button',{name:/단축어 편집/});
  await p.waitForTimeout(750);
  const contents=await entry.count();
  await p.getByText('내 단축어').evaluate(el=>el.style.display='inline');
  await p.waitForTimeout(500);
  const scrolls=await p.locator('#commands').evaluate(el=>{
   el.scrollTop=1000;return el.scrollTop>0&&el.scrollHeight>el.clientHeight;
  });
  console.log('display:contents',contents,'div list scroll',scrolls);
  assert.equal(contents,1);
  assert(scrolls);
  assert.equal(await entry.count(),1);
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
}
async function exercise(b,rich,withWish=false){
 const p=await page(b,{width:390,height:750,path:rich?'/stories/'+C+'/episodes/'+R:undefined});
 try{
  await p.context().setOffline(true);
  p.setDefaultTimeout(5500);
  await p.evaluate(rich=>{
   const chat=document.querySelector('.flex-col-reverse');
   chat.innerHTML=Array.from({length:70},(_,i)=>'<div data-message-group-id="'+String(i).padStart(24,'f')+'" data-role="assistant"><div class="break-all rounded-xl"><div class="wrtn-markdown">'+
     '<p>어제의 대화 <span>단편 이야기. 다음에 다시 만나기로 했다.</span></p>'.repeat(24)+'</div></div></div>').join('');
   let input=document.querySelector('#compose textarea');
   if(rich){
    const div=document.createElement('div');div.className='__chat_input_textarea ProseMirror';div.contentEditable='true';div.style.minHeight='42px';input.replaceWith(div);input=div;
   }
   const popup=document.createElement('div');
   popup.id='shortcuts'; if(!rich)popup.setAttribute('role','listbox');
   popup.style.cssText='position:fixed;left:8px;bottom:280px;z-index:5000;width:374px;max-height:340px;display:flex;flex-direction:column;background:#222';
   popup.innerHTML='<div><button role="tab">전체</button><button role="tab">제작자 단축어</button><button role="tab" aria-selected="true"><span>내</span><b>단축어</b></button><button role="tab">단축어 허브</button></div><div id="entries" style="overflow-y:auto;min-height:96px"></div><div><button>+ 단축어 추가</button></div>';
   const list=popup.querySelector('#entries');
   if(rich)list.setAttribute('role','listbox');
   const entries=Array.from({length:100},(_,i)=>'<div role="option" data-shortcut-id="'+i+'"><span>/</span><strong>여행'+i+'</strong><span>나</span><button aria-label="더보기">…</button></div>').join('');
   input.addEventListener('input',()=>{
    const text=rich?input.textContent:input.value;
    if(!text.startsWith('/')||text.length>3){popup.remove();return;}
    if(!popup.isConnected)document.body.append(popup);
    list.innerHTML=text==='/'||text==='/여'||text==='/여행'?entries:'<p>매칭되는 단축어가 없어요</p>';
   });
   // Count actual work on unrelated DOM, leaving all native results intact.
   const query=document.querySelectorAll, clone=Element.prototype.cloneNode;
   window.counts={copies:0,chat:0,panels:0};
   const line=chat.querySelector('p');
   document.querySelectorAll=function(sel){
    const result=query.call(this,sel);
    if(Array.prototype.includes.call(result,line))counts.chat++;
    if(sel.startsWith('[data-radix-popper-content-wrapper] [role="dialog"]'))counts.panels++;
    return result;
   };
   Element.prototype.cloneNode=function(...args){if(list.contains(this))counts.copies++;return clone.apply(this,args);};
  },rich);
  await run(p,'m');
  if(withWish){
   await run(p,'rp',undefined,js=>js.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.closeWish=()=>WUI.close();'));
   await p.evaluate(()=>closeWish());
  }
  const input=p.locator('#compose .__chat_input_textarea'),entry=p.getByRole('button',{name:/단축어 편집/});
  await input.tap();await p.waitForTimeout(1200);
  await p.evaluate(()=>counts={copies:0,chat:0,panels:0});
  await p.keyboard.insertText('/');
  await entry.waitFor();await p.waitForTimeout(1100);
  const open=await p.evaluate(()=>{const prev=counts;counts={copies:0,chat:0,panels:0};return prev;});
  const cdp=await p.context().newCDPSession(p);
  // Replacing search results must not restyle the entire unchanged transcript.
  const recalc=[];
  if(withWish){
   cdp.on('Tracing.dataCollected',({value})=>{
    for(const e of value)if(e.name==='UpdateLayoutTree'&&e.args.elementCount)recalc.push(e.args.elementCount);
   });
   await cdp.send('Tracing.start',{categories:'devtools.timeline'});
  }
  const read=()=>rich?input.textContent():input.inputValue();
  for(const syllable of withWish?['ㅇ여','ㅎ해행']:['ㅅ수숙']){
   for(const ch of syllable){
    await cdp.send('Input.imeSetComposition',{text:ch,selectionStart:1,selectionEnd:1});
    await p.waitForTimeout(withWish?15:90);
   }
   await p.keyboard.insertText(syllable.slice(-1));
  }
  if(withWish)await p.getByText('여행0',{exact:true}).waitFor({state:'attached'});
  else await p.getByText('매칭되는 단축어가 없어요').waitFor();
  await p.waitForTimeout(650);
  const command=withWish?'/여행':'/숙';
  assert.equal(await read(),command);
  if(withWish){
   const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
   await cdp.send('Tracing.end');await done;
  }
  const search=await p.evaluate(()=>({...counts}));
  await p.keyboard.insertText('아영');await entry.waitFor({state:'hidden'});
  await p.waitForTimeout(650);
  assert.equal(await read(),command+'아영');
  assert(await input.evaluate(e=>e===document.activeElement));
  if(withWish){
   const lines=await p.locator('.wrtn-markdown p').count();
   console.log('Wish + shortcut IME',{lines,recalc});
   assert.ok(recalc.length && lines>1000 && Math.max(...recalc)<lines,'typing restyled the chat history');
   assert.deepEqual(p.errors,[]);
   return;
  }
  await p.evaluate(()=>counts={copies:0,chat:0,panels:0});
  await input.evaluate(el=>el.dispatchEvent(new InputEvent('input',{inputType:'insertReplacementText',data:null,bubbles:true})));
  await p.waitForTimeout(700);
  const closed=await p.evaluate(()=>({...counts}));
  console.log(rich?'rich':'plain',{open,search,closed});
  assert.equal(open.copies,0,'opening the list must not copy rows for deletion');
  assert.equal(search.panels,0,'typing must not resize the chat history menu');
  assert.equal(closed.chat,0,'missing popup must not trigger transcript searches');
  await input.fill('');await p.keyboard.insertText('/');await entry.tap();
  assert.equal(await p.getByRole('checkbox',{name:/여행.*선택/}).count(),100);
  await p.getByRole('button',{name:'완료',exact:true}).tap();
  await entry.waitFor();
  assert.equal(await (rich?input.textContent():input.inputValue()),'/');
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
}
// Edge can replay the old visual viewport after focus has already moved to
// the menu. The input box and its padded host have returned to full height.
async function coverMenu(p,{resize,editor},mode){
 const empty=mode==='coverEmpty';
 const short=405.33334,full=759.619;
 await p.locator('#compose').evaluate(el=>el.style.height='169.5px');
 const frame=()=>p.evaluate(()=>{
  const rect=id=>document.getElementById(id).getBoundingClientRect();
  const box=rect('compose'),list=rect('picker'),menu=rect('shortcut-menu'),button=rect('more0');
  return [box.top,list.top,list.bottom,menu.top,Math.max(menu.top-button.bottom,button.top-menu.bottom)].map(Math.round);
 });
 if(empty)await p.evaluate(()=>{navigator.virtualKeyboard.boundingRect=new DOMRect()});
 await editor.tap();await resize(short);
 await p.keyboard.insertText('/');
 await p.locator('.cmu-sce-entry').waitFor();
 await p.evaluate(()=>{
  window.popupFrames=[];
  const sample=()=>{
   const box=document.getElementById('compose').getBoundingClientRect(),r=document.getElementById('picker').getBoundingClientRect();
   popupFrames.push([Math.round(box.top),Math.round(r.top),Math.round(r.bottom)]);
   if(!window.stopSampling)requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
 });
 if(mode.startsWith('coverTouch')){
  // A multi-line draft leaves less room than a menu on either side
  // of the top row. Opening on pointerdown can put an action under the tap.
  await p.locator('#compose').evaluate(el=>el.style.height='292px');
  await resize(short);await resize(short);
  if(mode==='coverTouchReplace')await p.locator('#more0').evaluate(button=>{
   button.innerHTML='<span style="display:block;height:16px">…</span>';
  });
  await p.locator('#more0').tap();
  await p.waitForTimeout(200);
  assert.deepEqual(await p.evaluate(()=>actionsDone),[],'opening tap also selected a command');
  await resize(full);
  await p.getByRole('menuitem',{name:'고정 해제'}).tap();
  assert.deepEqual(await p.evaluate(()=>actionsDone),[['more0','고정 해제']]);
  assert.equal(await editor.textContent(),'/');
  assert.deepEqual(p.errors,[]);
  return;
 }
 await p.locator('#more0').tap();
 await p.waitForFunction(()=>document.activeElement.id==='shortcut-menu'&&document.getElementById('compose').getBoundingClientRect().bottom>730);
 await resize(full);await resize(full);
 const closed=await frame();
 assert.equal(closed[0]-closed[2],34,'preserve the 28px host padding and 6px gap');
 assert.equal(closed[4],6);
 for(const pan of [0,12/2.625]){
  await p.evaluate(y=>{visualViewport.offsetTop=y},pan);
  for(const height of [short,435,486.86,525]){
   await resize(height);await resize(height);
   assert.deepEqual(await frame(),closed,'stale visual viewport moved the menu and list at '+height);
  }
  await resize(full);await resize(full);
  assert.deepEqual(await frame(),closed);
 }
 const frames=await p.evaluate(()=>{visualViewport.offsetTop=0;return popupFrames.slice()});
 assert.deepEqual(frames.filter(([y,top,bottom])=>y===closed[0]&&(top!==closed[1]||bottom!==closed[2])),[],
  'the first frame over the closed composer must use the new height');
 if(!empty){
  await p.evaluate(()=>{navigator.virtualKeyboard.boundingRect=new DOMRect(0,406,305,353)});
  await resize(short);await resize(short);
  assert.ok((await frame())[2]<=400,'a partial keyboard is not a retained full-width keyboard');
  await p.evaluate(()=>{navigator.virtualKeyboard.boundingRect=new DOMRect()});
  await resize(short);await resize(short);
  assert.deepEqual(await frame(),closed,'keyboard geometry clearing after blur must not move the menu');
  await p.evaluate(()=>{
   const field=document.createElement('div');
   field.id='filter';field.contentEditable='plaintext-only';
   document.body.append(field);field.focus({preventScroll:true});
  });
  await resize(short);await resize(short);
  assert.ok((await frame())[2]<=400,'another text editor can reopen the keyboard');
  await p.evaluate(()=>{document.getElementById('filter').remove();document.getElementById('shortcut-menu').focus({preventScroll:true})});
 }
 await p.evaluate(()=>{
  const hit=document.elementFromPoint.bind(document);
  document.elementFromPoint=(x,y)=>y>405?null:hit(x,y);
 });
 await resize(short);await resize(short);
 assert.ok((await frame())[2]<=400,'genuinely clipped page must keep its viewport limit');
 await p.evaluate(()=>{delete document.elementFromPoint});
 await resize(full);
 await p.keyboard.press('Escape');
 assert.equal(await p.locator('#shortcut-menu').count(),0);
 await editor.tap();await resize(short);await resize(short);await p.waitForTimeout(180);
 const [top,bottom,box]=await p.evaluate(()=>{
  const r=document.getElementById('picker').getBoundingClientRect();
  return [r.top,r.bottom,document.getElementById('compose').getBoundingClientRect().top];
 });
 assert.ok(top>=7 && bottom<=box-5,'keyboard reopening must not cover either edge');
 const tops=await p.evaluate(()=>{window.stopSampling=true;return popupFrames.map(row=>row[1])});
 assert.ok(Math.min(...tops)>=7,'reopening must not clip the header for one frame');
 assert.equal(await editor.textContent(),'/');
 assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
 assert.deepEqual(p.errors,[]);
}
// Keep the native popup and its separate menu under site control. Exercise
// both orders of the portal mount and the button's ARIA link.
async function nativeMenu(b,mode,width=390){
 const cover=mode.startsWith('cover');
 const p=await page(b,cover?{width:411,height:759,dpr:2.625}:{width,height:500,path:width===320?'/stories/'+C+'/episodes/'+R:undefined});
 try{
  p.setDefaultTimeout(4000);
  await p.context().setOffline(true);
  const keyboard=cover&&await require('./mobile-keyboard.cjs').coverPage(p);
  await p.evaluate(mode=>{
   const style=document.createElement('style');
   style.textContent=`
    body{margin:0;background:#161619;color:white;font-family:system-ui}
    main{height:100dvh;overflow:hidden}
    ${mode.startsWith('cover')?'':`#compose{position:fixed;bottom:12px;left:8px;margin:0;width:calc(100% - 16px);height:148px;box-sizing:border-box;background:#272935}
    #compose textarea{color:white;height:30px;min-height:30px} #compose>div:last-child button{padding:1px;height:25px}`}
    #picker{position:fixed;left:8px;bottom:168px;width:calc(100% - 16px);height:312px;display:flex;flex-direction:column;background:#212125;border:1px solid #777;border-radius:12px;overflow:hidden;z-index:6000}
    #picker button,#actions button{border:0;color:inherit;font:13px system-ui;background:none;padding:7px 5px}
    #picker .tabs,#picker .bottom,#commands>div{display:flex;align-items:center;justify-content:space-between;min-height:40px;padding:0 6px}
    #picker [aria-selected=true]{border-bottom:2px solid #fff}
    #picker .bottom{justify-content:flex-end;color:#79baff}
    #commands{overflow:auto;flex:1}
    #commands>div{border-top:1px solid #46464a;height:52px;padding:0 10px;font-size:14px}
    #commands small{color:#e3b355}
    #commands button{width:34px}
    #actions{position:fixed;z-index:8000;top:0;left:0}
    #actions [role=menu]{display:grid;background:#38383e;border:1px solid #999;border-radius:10px;width:120px;padding:6px}
    #actions button{text-align:left}
   `;document.head.append(style);
   const picker=document.createElement('div');
   if(mode==='layout'||mode==='coexist')document.querySelector('.flex-col-reverse').innerHTML=Array.from({length:96},(_,i)=>
    '<div data-message-group-id="'+String(i).padStart(24,'d')+'" data-role="assistant"><div class="wrtn-markdown">'+
    '<p>앞선 대화 <span>오늘 하루는 어땠어?</span></p>'.repeat(24)+'</div></div>').join('');
   picker.id='picker';
   if(mode==='wide')picker.style.minWidth='330px';
   if(mode==='scale')picker.style.transform='scale(.5)';
   if(['mount','search','replace','reveal','reopen'].includes(mode)){picker.style.top='12px';picker.style.bottom='auto'}
   picker.innerHTML='<div class="tabs"><button role="tab" aria-selected="true">전체</button><button role="tab">제작자 단축어</button><button role="tab">내 단축어</button><button role="tab">단축어 허브</button></div><div id="commands"></div>';
   const commands=picker.querySelector('#commands'),input=document.querySelector('#compose textarea,#compose .__chat_input_textarea');
   window.actionsDone=[];
   function draw(mine){
    commands.innerHTML=Array.from({length:mine?42:2},(_,i)=>
     '<div role="option" data-shortcut-id="'+i+'"><span>/산책'+i+(mine?' <small>나</small>':'')+'</span><button aria-label="더보기" aria-haspopup="menu" id="more'+i+'">…</button></div>').join('');
    if(mode==='hidden'&&picker.querySelector('.bottom'))picker.querySelector('.bottom').style.display=mine?'':'none';
    else if(!mine)picker.querySelector('.bottom')?.remove();
    else if(!picker.querySelector('.bottom'))picker.insertAdjacentHTML('beforeend','<div class="bottom"><button>+ 단축어 추가</button></div>');
   }
   draw(true);
   if(mode==='replace'||mode==='reveal')window.nextPicker=picker.cloneNode(true);
   input.addEventListener('input',()=>{
    if((input.value??input.textContent)!=='/')return;
    if(mode==='wrapper'){
     const host=document.createElement('div');
     host.style.cssText='position:fixed;inset:0;transform:translateZ(0)';
     document.body.append(host);host.append(picker);
    }else document.body.append(picker);
   });
   picker.addEventListener('click',e=>{
    if(e.target.matches('[role=tab]')){
     for(const tab of picker.querySelectorAll('[role=tab]'))tab.setAttribute('aria-selected',String(tab===e.target));
     draw(e.target.textContent!=='제작자 단축어');
    }
   });
   picker.addEventListener('pointerdown',async e=>{
    const btn=e.target.closest('[aria-haspopup=menu]');
    if(!btn)return;
    e.preventDefault();
    if(mode==='coverTouchReplace')btn.textContent='…';
    const pop=document.createElement('div');
    pop.id='actions';pop.setAttribute('data-radix-popper-content-wrapper','');
    pop.innerHTML='<div id="shortcut-menu" role="menu" tabindex="-1" data-state="open" aria-labelledby="'+btn.id+'"><button role="menuitem">수정</button><button role="menuitem">고정 해제</button><button role="menuitem">삭제</button></div>';
    btn.setAttribute('aria-expanded','true');btn.setAttribute('aria-controls','shortcut-menu');
    if(mode==='async')await new Promise(resolve=>setTimeout(resolve,90));
    if(mode==='lateId'||mode==='coverTouchLateId'){
     btn.removeAttribute('aria-controls');
     setTimeout(()=>btn.setAttribute('aria-controls','shortcut-menu'),100);
    }
    document.body.append(pop);
    const menu=pop.firstChild;
    const place=()=>{
     const r=btn.getBoundingClientRect();
     const y=mode==='header'?r.bottom+6:Math.max(0,r.top-pop.offsetHeight-6);
     pop.style.transform='translate('+Math.max(0,r.right-pop.offsetWidth)+'px,'+y+'px)';
    };
    place();
    const close=()=>{
     btn.removeAttribute('aria-controls');btn.setAttribute('aria-expanded','false');pop.remove();
    };
    menu.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    menu.addEventListener('click',e=>{if(e.target.matches('button')){actionsDone.push([btn.id,e.target.textContent]);close()}});
    if(mode==='lateFocus'){
     picker.remove();place();queueMicrotask(()=>menu.focus({preventScroll:true}));
    }else if(mode==='prehidden'||mode==='preoff'){
     if(mode==='prehidden')menu.style.visibility='hidden';
     else pop.style.display='none';
     queueMicrotask(()=>{
      menu.style.visibility='';pop.style.display='';menu.focus({preventScroll:true});
     });
    }else menu.focus({preventScroll:true});
    window.unmount=()=>{picker.remove();place()};
    window.refreshPosition=place;
    if(mode==='instant')queueMicrotask(window.unmount);
   });
  },mode);
  if(cover)return await coverMenu(p,keyboard,mode);
  await run(p,'m');
  if(mode==='coexist'){
   await run(p,'rp',undefined,js=>js.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.closeWish=()=>WUI.close();'));
   await p.evaluate(()=>closeWish());
  }
  const input=p.locator('#compose textarea'),entry=p.locator('.cmu-sce-entry'),menu=p.locator('#shortcut-menu');
  await input.tap();await p.keyboard.insertText('/');await entry.waitFor();await p.waitForTimeout(280);
  if(mode==='wide'||mode==='scale'){
   const samples=await p.evaluate(async()=>{
    const rows=[];
    for(let i=0;i<3;i++){
     window.dispatchEvent(new Event('resize'));
     await new Promise(resolve=>requestAnimationFrame(resolve));
     const r=document.querySelector('#picker').getBoundingClientRect();
     rows.push([r.left,r.right,document.querySelector('#compose').getBoundingClientRect().top-r.bottom]);
    }
    return rows;
   });
   console.log('picker',mode,samples);
   assert.ok(samples.every(([x,right,gap])=>x>=0&&right<=width&&Math.abs(gap-6)<1),'같은 위치에서 목록이 왕복하거나 화면을 벗어남');
  }else if(['mount','search','replace','reveal','reopen'].includes(mode)){
   // Hold one edge still, just like a portal whose native top is updated later.
   const samples=await p.evaluate(async mode=>{
    let picker=document.querySelector('#picker');
    const input=document.querySelector('#compose textarea');
    const rows=[];
    const frame=change=>new Promise(resolve=>requestAnimationFrame(()=>{
     const ro=new ResizeObserver(()=>{
      ro.disconnect();
      rows.push(document.querySelector('#compose').getBoundingClientRect().top-picker.getBoundingClientRect().bottom);
      resolve();
     });
     ro.observe(document.documentElement);change();
    }));
    if(mode==='reopen'){
     picker.style.setProperty('display','none','important');
     await new Promise(resolve=>setTimeout(resolve,220));
     await frame(()=>picker.style.removeProperty('display'));
    }else if(mode==='replace'){
     await frame(()=>{picker.replaceWith(nextPicker);picker=nextPicker});
    }else if(mode==='reveal'){
     nextPicker.style.display='none';
     picker.replaceWith(nextPicker);
     picker=nextPicker;
     await new Promise(resolve=>setTimeout(resolve,220));
     await frame(()=>picker.style.display='flex');
    }else if(mode==='mount'){
     picker.remove();
     await new Promise(resolve=>setTimeout(resolve,220));
     await frame(()=>input.dispatchEvent(new InputEvent('input',{bubbles:true,data:'/',inputType:'insertText'})));
    }else{
     for(const h of [184,312])await frame(()=>picker.style.height=h+'px');
    }
    await frame(()=>{});
    return rows;
   },mode);
   console.log('paint',mode,samples);
   assert.ok(samples.every(n=>Math.abs(n-6)<1),'목록 첫 화면 또는 검색 중 입력란과 이탈');
   assert.ok(await input.evaluate(el=>el===document.activeElement));
  }else if(mode==='header'||mode==='footer'){
   await p.evaluate(mode=>{
    const section=document.querySelector(mode==='header'?'#picker .tabs':'#picker .bottom');
    const btn=document.createElement('button');
    btn.id='sort';btn.setAttribute('aria-haspopup','menu');btn.textContent='정렬';
    section.append(btn);
    document.addEventListener('keydown',e=>actionsDone.push(e.key),true);
   },mode);
   await p.locator('#sort').tap();await p.waitForTimeout(240);
   assert.ok(await menu.isVisible(),'목록 밖 정렬 메뉴가 닫힘');
   assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
   await p.keyboard.press('Escape');await menu.waitFor({state:'detached'});
  }else if(mode==='instant'||mode==='lateFocus'){
   await p.locator('#more3').tap();await p.waitForTimeout(260);
   assert.equal(await p.locator('#picker').count(),0);
   assert.ok(!await menu.isVisible(),'목록이 바로 닫혔는데 메뉴가 남음');
   assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
  }else if(mode==='tabs'||mode==='hidden'){
   await p.getByRole('tab',{name:'제작자 단축어'}).tap();await p.waitForTimeout(220);
   const creator=await entry.boundingBox();
   const tabs=await p.locator('#picker .tabs').boundingBox();
   await p.getByRole('tab',{name:'내 단축어'}).tap();await p.waitForTimeout(260);
   const pos=await entry.boundingBox(),add=await p.getByText('+ 단축어 추가').boundingBox();
   console.log('tabs',{creator:creator?.y,tabs:tabs.y,edit:pos.y,add:add.y});
   assert.equal(await entry.count(),1);
   assert.ok(Math.abs(pos.y+pos.height/2-add.y-add.height/2)<3,'편집·추가 줄이 다름');
   assert.ok(creator&&creator.y>tabs.y);
   assert.equal(await p.locator('#commands').evaluate(el=>el.scrollTop),0);
   await entry.tap();
   const check=p.locator('#commands button[role="checkbox"]:enabled').first();
   await check.focus();assert.ok(await check.evaluate(el=>el===document.activeElement));
   await p.keyboard.press('Escape');
   await entry.waitFor();
  }else{
   await p.locator('#commands').evaluate(el=>el.scrollTop=54);
   await p.locator('#more3').tap();
   await menu.waitFor();await p.waitForTimeout(140);
   const gap=()=>p.evaluate(()=>{
    const r=document.querySelector('#more3').getBoundingClientRect(),m=document.querySelector('#shortcut-menu').getBoundingClientRect();
    return Math.round(Math.max(r.top-m.bottom,m.top-r.bottom,0));
   });
   if(mode==='transition'){
    const state=await p.evaluate(async()=>{
     const host=document.getElementById('actions');
     host.style.transition='all 180ms linear';
     host.getBoundingClientRect();
     let writes=0;
     const guard=new MutationObserver(batch=>{
      writes+=batch.length;
      // Break feedback before it can hang the runner.
      if(writes>60)host.remove();
     });
     guard.observe(host,{attributes:true,attributeFilter:['style']});
     document.querySelector('#picker').style.transform='translateY(128px)';
     refreshPosition();
     await new Promise(done=>setTimeout(done,300));
     guard.disconnect();
     return {connected:host.isConnected,writes};
    });
    console.log('portal transition',state);
    assert.ok(state.connected,'더보기 애니메이션 중 위치 보정이 반복됨');
    assert.ok((await gap())<=7);
    await p.keyboard.press('Escape');await menu.waitFor({state:'detached'});
   }else if(mode==='layout'||mode==='coexist'){
    const cdp=await p.context().newCDPSession(p);
    const layouts=[];
    cdp.on('Tracing.dataCollected',({value})=>{
     for(const e of value)if(e.name==='Layout'&&e.args.beginData?.dirtyObjects)layouts.push(e.args.beginData.dirtyObjects);
    });
    await cdp.send('Tracing.start',{categories:'devtools.timeline'});
    for(const height of [470,500,540,560,785,500]){
     await p.setViewportSize({width,height});
     await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    }
    const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
    await cdp.send('Tracing.end');await done;
    const lines=await p.locator('.wrtn-markdown p').count();
    console.log('keyboard layout',{lines,largest:Math.max(...layouts)});
    assert.ok(layouts.length&&Math.max(...layouts)<lines,'키보드를 닫거나 열 때 대화 전체 재배치');
    await p.keyboard.press('Escape');await menu.waitFor({state:'detached'});
   }else if(mode==='paint'||mode==='wrapper'||mode==='flip'||mode==='dismiss'){
    const frames=await p.evaluate(async mode=>{
     const box=id=>document.getElementById(id)?.getBoundingClientRect();
     const picker=document.getElementById('picker'),holder=mode==='wrapper'?picker.parentElement:picker;
     const rows=[];
     // A fresh ResizeObserver samples after the page's rAF writes, before paint.
     const frame=change=>new Promise(resolve=>requestAnimationFrame(()=>{
      const ro=new ResizeObserver(()=>{
       ro.disconnect();
       const p=box('picker'),m=box('shortcut-menu'),r=box('more3');
       rows.push([p&&box('compose').top-p.bottom,m&&r&&r.top-m.bottom,m&&m.top,document.getElementById('commands')?.scrollTop]);
       resolve();
      });
      ro.observe(document.documentElement);change();
     }));
     await frame(()=>{});
     if(mode==='dismiss')await frame(()=>unmount());
     else if(mode==='flip'){
      await frame(()=>{document.getElementById('actions').style.transform='translate(244px,'+(box('more3').bottom+6)+'px)'});
      await frame(()=>refreshPosition());
     }else{
      // The native popup and portal can receive deferred offsets after the keyboard closes.
      for(const y of [-135,-80,0])await frame(()=>{
       holder.style.transform='translateY('+y+'px)';
       refreshPosition();
      });
     }
     await frame(()=>{});
     return rows;
    },mode);
    console.log('paint',mode,frames);
    if(mode==='dismiss'){
     assert.ok(frames.slice(1).every(row=>row[2]==null),'목록 종료 후 더보기가 원점에 남음');
    }else{
     assert.ok(frames.every(([gap,offset,top,sc])=>Math.abs(gap-6)<1&&Math.abs(offset-6)<1&&top>=0&&sc===54),'표시 중 단축어 또는 메뉴가 이탈');
     await menu.getByText('고정 해제').tap();
     assert.deepEqual(await p.evaluate(()=>actionsDone),[['more3','고정 해제']]);
    }
   }else if(['move','async','lateId','prehidden','preoff'].includes(mode)){
    const start=await gap();
    await p.setViewportSize({width,height:785});await p.waitForTimeout(520);
    console.log('gap',start,await gap());
    assert.ok((await gap())<=start+1,'키보드 닫힘 후 메뉴가 떨어짐');
    await p.evaluate(()=>refreshPosition());await p.waitForTimeout(220);
    assert.ok((await gap())<=start+1,'기본 위치 복구 후 메뉴가 두 번 이동');
    await menu.getByText('고정 해제').tap();
    assert.deepEqual(await p.evaluate(()=>actionsDone),[['more3','고정 해제']]);
   }else if(['edge','owner','close'].includes(mode)){
    await p.setViewportSize({width,height:785});await p.waitForTimeout(340);
    await p.evaluate(mode=>{
     const menu=document.querySelector('#shortcut-menu'),btn=document.querySelector('#more3'),host=menu.parentElement;
     if(mode==='edge'){
      const r=btn.getBoundingClientRect();
      host.style.transform='translate('+(r.right-1)+'px,'+(r.top-menu.getBoundingClientRect().height-6)+'px)';
     }else if(mode==='owner')menu.setAttribute('aria-labelledby','more2');
     else menu.dataset.state='closed';
    },mode);
    await p.waitForTimeout(260);
    if(mode==='edge')assert.ok(await menu.evaluate(el=>el.getBoundingClientRect().right<=innerWidth),'메뉴 가로 잘림');
    else assert.equal(await menu.evaluate(el=>el.parentElement.style.translate),'');
   }else if(mode==='scroll'){
    const start=await gap();
    await p.locator('#commands').evaluate(el=>el.scrollTop=145);
    await p.waitForTimeout(220);
    const at=await p.locator('#commands').evaluate(el=>el.scrollTop);
    console.log('list',start,await gap(),at);
    assert.equal(at,145);
    const m=await menu.boundingBox(),t=await p.locator('#more3').boundingBox();
    assert.ok(m.y+m.height<=t.y+1||m.y>=t.y+t.height-1,'더보기가 자기 버튼을 가림');
    await p.keyboard.press('Escape');await menu.waitFor({state:'detached'});
   }else if(['recycle','clipped','idchange'].includes(mode)){
    await p.evaluate(mode=>{
     if(mode==='clipped')document.querySelector('#commands').scrollTop=438;
     else if(mode==='idchange'){
      const row=document.querySelector('#more3').parentElement;
      row.dataset.shortcutId='reused';row.querySelector('span').firstChild.nodeValue='/다른 항목';
     }else{
      const row=document.querySelector('#more3').parentElement;
      row.dataset.shortcutId='reused';row.firstChild.textContent='/다른 항목';
      row.nextElementSibling.after(row);
     }
    },mode);
    await p.waitForTimeout(260);
    assert.ok(!await menu.isVisible(),'메뉴가 다른 항목에 남음');
    assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
   }else if(['closed','relink','overlay'].includes(mode)){
    await p.evaluate(mode=>{
     const menu=document.querySelector('#shortcut-menu');
     if(mode==='closed')menu.dataset.state='closed';
     if(mode==='relink')menu.setAttribute('aria-labelledby','another');
     if(mode==='overlay'){
      const d=document.createElement('div');d.setAttribute('role','dialog');
      d.setAttribute('aria-modal','true');d.textContent='새 확인 창';document.body.append(d);
     }
     document.addEventListener('keydown',e=>actionsDone.push(e.key),true);
     unmount();
    },mode);
    await p.waitForTimeout(260);
    assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
   }else if(mode==='other'){
    await p.evaluate(()=>{
     const d=document.createElement('div');d.setAttribute('role','dialog');d.tabIndex=0;
     d.addEventListener('keydown',()=>actionsDone.push('dialog'));
     document.body.append(d);d.focus();unmount();
    });
    await p.waitForTimeout(260);
    assert.ok(await menu.isVisible());
    assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('role')),'dialog');
   }else if(mode==='orphan'){
    await p.evaluate(()=>unmount());await p.waitForTimeout(280);
    assert.ok(!await menu.isVisible(),'목록이 닫힌 뒤 원점에 메뉴가 남음');
    assert.deepEqual(await p.evaluate(()=>actionsDone),[]);
   }
  }
  assert.equal(await input.inputValue(),'/');
  assert.deepEqual(p.errors,[]);
 }finally{await p.close()}
}
(async()=>{
 const b=await browser();
 try{
  await genericList(b);
  for(const rich of [false,true])await exercise(b,rich);
  await exercise(b,true,true);
  for(const mode of ['tabs','hidden','move','scroll','orphan','other','async','lateId',
                     'clipped','recycle','closed','relink','overlay','edge','owner','close','header','footer','idchange','instant',
                     'mount','search','paint','wrapper','flip','dismiss','layout','coexist','transition','wide','scale','replace','reveal','prehidden','preoff','lateFocus','reopen','cover','coverEmpty','coverTouch','coverTouchLateId','coverTouchReplace']){
   const narrow=['async','lateId','overlay','clipped','edge','wrapper','search','wide','scale'].includes(mode);
   await nativeMenu(b,mode,narrow?320:390);
   console.log('PASS shortcut',mode);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
