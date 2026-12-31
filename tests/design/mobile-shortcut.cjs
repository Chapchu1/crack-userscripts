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
(async()=>{const b=await browser();try{await genericList(b);for(const rich of [false,true])await exercise(b,rich);await exercise(b,true,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
