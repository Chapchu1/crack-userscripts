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
// Keep the native popup and its separate menu under site control. Exercise
// both orders of the portal mount and the button's ARIA link.
async function nativeMenu(b,mode,width=390){
 const p=await page(b,{width,height:500,path:width===320?'/stories/'+C+'/episodes/'+R:undefined});
 try{
  p.setDefaultTimeout(4000);
  await p.context().setOffline(true);
  await p.evaluate(mode=>{
   const style=document.createElement('style');
   style.textContent=`
    body{margin:0;background:#161619;color:white;font-family:system-ui}
    main{height:100dvh;overflow:hidden}
    #compose{position:fixed;bottom:12px;left:8px;margin:0;width:calc(100% - 16px);height:148px;box-sizing:border-box;background:#272935}
    #compose textarea{color:white;height:30px;min-height:30px} #compose>div:last-child button{padding:1px;height:25px}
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
   picker.id='picker';
   picker.innerHTML='<div class="tabs"><button role="tab" aria-selected="true">전체</button><button role="tab">제작자 단축어</button><button role="tab">내 단축어</button><button role="tab">단축어 허브</button></div><div id="commands"></div>';
   const commands=picker.querySelector('#commands'),input=document.querySelector('#compose textarea');
   window.actionsDone=[];
   function draw(mine){
    commands.innerHTML=Array.from({length:mine?42:2},(_,i)=>
     '<div role="option" data-shortcut-id="'+i+'"><span>/산책'+i+(mine?' <small>나</small>':'')+'</span><button aria-label="더보기" aria-haspopup="menu" id="more'+i+'">…</button></div>').join('');
    if(mode==='hidden'&&picker.querySelector('.bottom'))picker.querySelector('.bottom').style.display=mine?'':'none';
    else if(!mine)picker.querySelector('.bottom')?.remove();
    else if(!picker.querySelector('.bottom'))picker.insertAdjacentHTML('beforeend','<div class="bottom"><button>+ 단축어 추가</button></div>');
   }
   draw(true);
   input.addEventListener('input',()=>{if(input.value==='/')document.body.append(picker)});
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
    const pop=document.createElement('div');
    pop.id='actions';pop.setAttribute('data-radix-popper-content-wrapper','');
    pop.innerHTML='<div id="shortcut-menu" role="menu" tabindex="-1" data-state="open" aria-labelledby="'+btn.id+'"><button role="menuitem">수정</button><button role="menuitem">고정 해제</button><button role="menuitem">삭제</button></div>';
    btn.setAttribute('aria-expanded','true');btn.setAttribute('aria-controls','shortcut-menu');
    if(mode==='async')await new Promise(resolve=>setTimeout(resolve,90));
    if(mode==='lateId'){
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
    menu.focus({preventScroll:true});
    window.unmount=()=>{picker.remove();place()};
    window.refreshPosition=place;
    if(mode==='instant')queueMicrotask(window.unmount);
   });
  },mode);
  await run(p,'m');
  const input=p.locator('#compose textarea'),entry=p.locator('.cmu-sce-entry'),menu=p.locator('#shortcut-menu');
  await input.tap();await p.keyboard.insertText('/');await entry.waitFor();await p.waitForTimeout(280);
  if(mode==='header'||mode==='footer'){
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
  }else if(mode==='instant'){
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
   if(['move','async','lateId'].includes(mode)){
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
                     'clipped','recycle','closed','relink','overlay','edge','owner','close','header','footer','idchange','instant']){
   const narrow=['async','lateId','overlay','clipped','edge'].includes(mode);
   await nativeMenu(b,mode,narrow?320:390);
   console.log('PASS shortcut',mode);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
