// Run both userscripts in the local chat fixture with the repository's actual artwork.
const {browser,page,run}=require('./fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const artDir=path.resolve(__dirname,'../../assets/theme-images');
const hero='[data-sgb-bubble="chat"][data-sgb-chat-art]';
const trim='[data-sgb-bubble="chat"][data-sgb-chat-trim]';

async function setup(b,kind,light=false,width=350) {
  const p=await page(b,{width,height:824});
  p.setDefaultTimeout(4000);
  await p.route('**/assets/theme-images/*.webp',async r=>{
    const file=path.basename(new URL(r.request().url()).pathname);
    if(!/^[0-9a-f]{64}\.webp$/.test(file)||!fs.existsSync(path.join(artDir,file)))return r.abort();
    await r.fulfill({path:path.join(artDir,file),contentType:'image/webp',headers:{'access-control-allow-origin':'*'}});
  });
  await p.evaluate(light=>{
    if(light){
      document.documentElement.className='light';
      document.body.dataset.theme='light';
      document.body.style.cssText='color:#202130;background:white';
    }else{
      const main=document.querySelector('main'), panel=document.createElement('div');
      panel.setAttribute('role','main');panel.append(...main.childNodes);main.replaceWith(panel);
    }
    const first=document.querySelector('[data-role="assistant"] .break-all');
    first.id='first';
    first.insertAdjacentHTML('beforebegin','<div class="break-all px-0 py-0" id="story"><div class="wrtn-markdown">밤이 깊었다.</div></div>');
    first.insertAdjacentHTML('afterend','<section><div id="next" class="break-all rounded-xl" style="width:fit-content"><div class="wrtn-markdown">응.</div></div></section><div id="last" class="break-all rounded-xl"><div class="wrtn-markdown">다음 대사</div></div>');
    document.querySelector('[data-role=user] .break-all').classList.add('rounded-lg');
  },light);
  await run(p,kind,undefined,js=>js.replace('  function isProbablyNovelBubble(bubble) {',
    '  window.chatThemes=[...Object.keys(ADDED_THEME_TONES),...USER_THEME_INDEX.keys()];\n  function isProbablyNovelBubble(bubble) {'));
  return p;
}
async function select(p,key) {
  await p.evaluate(key=>(window.CSPGeneratedBackgroundBlur||window.CrackCustomRoomBackground).saveSettings({uiStyle:key}),key);
  await p.waitForFunction(key=>document.documentElement.dataset.sgbUiStyle===key,key);
}
async function verify(p,key,light,patterns,corners) {
  await select(p,key);
  await p.waitForFunction(sel=>document.querySelector(sel),hero,{timeout:2200});
  await p.waitForFunction(key=>{
    const css=getComputedStyle(document.documentElement);
    const name=key.startsWith('pack29-')?'--sgb-pack-art':key==='pearlwave'?'--sgb-ref-one':
      ['blueknot','cinnamusic','cinnaboard','cinnadream','cinnacushion'].includes(key)?'--sgb-ocean-one':'--sgb-scene-character';
    window.expectedArt=css.getPropertyValue(name).trim();
    return window.expectedArt.startsWith('url(');
  },key,{timeout:3200});
  const info=await p.evaluate(async ({hero,trim})=>{
    const ids=s=>Array.from(document.querySelectorAll(s),el=>el.id);
    const el=document.querySelector(hero),art=getComputedStyle(el,'::before');
    const main=getComputedStyle(el),last=getComputedStyle(document.querySelector('#last'),'::after');
    const img=new Image();
    img.src=window.expectedArt.slice(5,-2);
    await img.decode();
    // Compare only the side pattern's painted pixels. Colour changes and
    // different centre icons alone must not count as different trims.
    const url=last.getPropertyValue('--sgb-turn-trim').trim();
    const tile=new Image();
    tile.src=url.slice(5,-2);
    await tile.decode();
    const canvas=document.createElement('canvas');
    canvas.width=480;canvas.height=16;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(tile,0,0,480,16);
    const alpha=(x,w)=>ctx.getImageData(x,0,w,16).data.filter((_,i)=>i%4===3);
    // Both sides must fit around the centre emblem even on a 92px reply.
    const sides=last.backgroundImage.includes(url)&&alpha(210,19).some(Boolean)&&
      alpha(251,19).some(Boolean)&&!alpha(231,18).some(Boolean);
    const pattern=Array.from(alpha(251,100),n=>n>64?'1':'0').join('');
    const head=main.getPropertyValue('--sgb-turn-head').trim();
    const tail=last.getPropertyValue('--sgb-turn-tail').trim();
    const marks=await Promise.all([head,tail].map(async url=>{
      const im=new Image(); im.src=url.slice(5,-2);await im.decode();return im;
    }));
    // At maximum size only the outer 15px gutter can extend below
    // the top padding. A short reply shrinks the drawing further.
    canvas.width=64;canvas.height=28;
    ctx.drawImage(marks[0],0,0,64,28);
    const side=main.getPropertyValue('--sgb-head-side').trim();
    const mask=ctx.getImageData(0,0,64,28).data.filter((_,i)=>i%4===3);
    const safe=mask.every((a,i)=>!a||i<64*parseFloat(main.paddingTop)||
      (side==='left'?i%64<parseFloat(main.paddingLeft):i%64>=64-parseFloat(main.paddingRight)));
    // Resolve each percentage/clamp against the padding box of a short
    // reply. A URL can still be present when the drawing is zero pixels wide.
    const probe=document.createElement('div');
    probe.style.cssText='position:fixed;visibility:hidden;width:90px';
    const mark=document.createElement('div');
    probe.append(mark);
    document.body.append(probe);
    const placed=[...document.querySelectorAll(trim)].every(row=>{
      const css=getComputedStyle(row), lower=getComputedStyle(row,'::after');
      const picture=getComputedStyle(row,'::before');
      const sizes=row.computedStyleMap().getAll('background-size').slice(0,2);
      const fits=sizes.length===2&&sizes.every(size=>{
        mark.style.width=String(size);
        return mark.offsetWidth>=10&&mark.offsetWidth<=45;
      });
      return fits&&css.backgroundImage.includes(head)&&css.backgroundImage.includes(tail)&&
        side!==css.getPropertyValue('--sgb-tail-side').trim()&&
        parseFloat(css.paddingTop)>=16&&parseFloat(css.paddingBottom)>=14&&
        lower.content==='""'&&lower.backgroundImage.includes(url)&&lower.pointerEvents==='none'&&
        (row===el||(!picture.backgroundImage.includes(window.expectedArt)&&parseFloat(css.marginTop)===0));
    });
    probe.remove();
    const rect=el.getBoundingClientRect();
    const c=art.backgroundImage;
    const h=parseFloat(art.height), w=parseFloat(art.width), y=parseFloat(art.top);
    return {
      pattern,corner:Array.from(mask,n=>n>32?'1':'0').join(''),
      accents:placed&&safe&&mask.some(Boolean)&&Math.max(...mask)<=155,
      subtle:parseFloat(last.height)===12&&+last.opacity>0&&+last.opacity<=.5&&parseFloat(last.width)<=174,
      ids:ids(hero),ends:ids(trim),theme:document.documentElement.dataset.sgbTheme,
      actual:c.includes(window.expectedArt),visible:art.content==='""'&&art.display!=='none'&&+art.opacity>0&&main.overflow==='visible',
      fits:w<=rect.width+1 && h>=36 && y<0 && h+y<parseFloat(main.paddingTop) && rect.top+y>=document.querySelector('#story').getBoundingClientRect().bottom-1,
      decorative:art.pointerEvents==='none'&&last.pointerEvents==='none'&&sides,
      clear:getComputedStyle(document.querySelector('#story')).backgroundImage==='none',
      input:document.querySelector('#compose').hasAttribute('data-sgb-input-box'),
      width:document.documentElement.scrollWidth<=innerWidth
    };
  },{hero,trim});
  assert(!patterns.has(info.pattern),key+' repeated the side decoration of '+patterns.get(info.pattern));
  assert(!corners.has(info.corner),key+' repeated the upper corner of '+corners.get(info.corner));
  patterns.set(info.pattern,key);
  corners.set(info.corner,key);
  delete info.pattern;delete info.corner;
  assert.deepEqual(info,{ids:['first'],ends:['first','next','last'],theme:light?'light':'dark',actual:true,visible:true,fits:true,decorative:true,accents:true,subtle:true,clear:true,input:true,width:true},key+' '+JSON.stringify(info));
}
async function toggle(p,kind){
  const sw=p.locator('[data-sgb-bool-toggle="chatTrimEnabled"]');
  const open=async()=>{
    await p.evaluate(()=>(window.CSPGeneratedBackgroundBlur||window.CrackCustomRoomBackground).openSettings());
    await sw.waitFor();
    assert.equal(await sw.getAttribute('aria-label'),'대화형 하단 장식');
  };
  const check=async on=>{
    assert.equal(await sw.getAttribute('aria-checked'),String(on));
    await p.locator(hero).waitFor({state:'attached'});
    await p.locator(trim).first().waitFor({state:'attached'});
    const flags=await p.evaluate(({hero,trim})=>{
      const el=document.querySelector(hero);
      const rows=[...document.querySelectorAll(trim)];
      const includes=(row,prop)=>getComputedStyle(row).backgroundImage.includes(getComputedStyle(row).getPropertyValue(prop).trim());
      return [
        document.documentElement.dataset.sgbChatTrimEnabled,
        getComputedStyle(el,'::before').backgroundImage!=='none',
        rows.every(row=>includes(row,'--sgb-turn-head')),
        rows.map(row=>[includes(row,'--sgb-turn-tail'),getComputedStyle(row,'::after').content==='""']),
        getComputedStyle(document.querySelector('[data-role=user] .break-all'),'::after').content==='""'
      ];
    },{hero,trim});
    const count=await p.locator('[data-role=assistant] [data-sgb-bubble="chat"]').count();
    assert.deepEqual(flags,[on?'on':'off',true,true,Array.from({length:count},()=>[on,on]),on]);
  };
  await select(p,'kerodream');
  await p.locator(hero).waitFor();
  await open();
  await check(true);
  await sw.tap();
  await check(false);
  await select(p,'cinnamusic');
  await check(false);
  await p.reload();
  await p.evaluate(()=>document.querySelector('[data-role=user] .break-all').classList.add('rounded-xl'));
  await run(p,kind);
  await p.locator(hero).waitFor();
  await open();
  await check(false);
  await sw.tap();
  await check(true);
}
async function changes(p) {
  await select(p,'cinnadream');
  const expectRows=async ids=>p.waitForFunction(({ids,hero,trim})=>{
    const idsFor=sel=>Array.from(document.querySelectorAll(sel),el=>el.id).join(',');
    return idsFor(hero)===ids[0]&&idsFor(trim)===ids.join(',');
  },{ids,hero,trim});
  await expectRows(['first','next','last']);
  await p.evaluate(()=>{
    const group=document.querySelector('[data-role=assistant]');
    group.insertAdjacentHTML('afterend','<div data-message-group-id="aabbccddeeffaabbccddeeff" data-role="assistant"><div id="again" class="break-all rounded-xl"><div class="wrtn-markdown">새 답변</div></div></div>');
  });
  await p.waitForFunction(([a,b])=>document.querySelector('#again'+a+b)&&document.querySelector('#first'+a+b),[hero,trim]);
  await p.locator('#again').evaluate(el=>el.parentElement.remove());
  await p.locator('#next').evaluate(el=>el.parentElement.hidden=true);
  await expectRows(['first','last']);
  await p.locator('#next').evaluate(el=>el.parentElement.hidden=false);
  await expectRows(['first','next','last']);
  for(const [name,value] of [['hidden',''],['aria-hidden','true'],['style','display:none'],['contenteditable','true']]){
    await p.locator('#first').evaluate((el,[k,v])=>el.setAttribute(k,v),[name,value]);
    await expectRows(['next','last']);
    await p.locator('#first').evaluate((el,k)=>el.removeAttribute(k),name);
    await expectRows(['first','next','last']);
  }
  await p.evaluate(()=>document.querySelector('#last').remove());
  await p.evaluate(()=>document.querySelector('#first').remove());
  await p.waitForFunction(([a,b])=>document.querySelector('#next'+a+b),[hero,trim]);
  const change=async novel=>{
    await p.evaluate(n=>{
      for(const el of document.querySelectorAll('#next,[data-role=user] .break-all')){
        el.className=n?'break-all rounded-none bg-transparent':'break-all rounded-xl bg-surface_chat_secondary';
      }
    },novel);
    await p.waitForFunction(([a,b,n])=>n?
      document.querySelector('#next').dataset.sgbBubble==='novel'&&!document.querySelector('[data-sgb-chat-art],[data-sgb-chat-trim]'):
      !!document.querySelector('#next'+a+b),[hero,trim,novel]);
  };
  await p.evaluate(()=>{
    const next=document.querySelector('#next');
    next.insertAdjacentHTML('afterend','<div hidden class="break-all rounded-xl"><div class="wrtn-markdown">숨긴 답변</div></div>');
    next.insertAdjacentHTML('afterend','<div class="break-all rounded-xl" id="tail"><div class="wrtn-markdown">다음 대사</div></div>');
  });
  await expectRows(['next','tail']);
  await p.evaluate(()=>document.querySelector('#tail').remove());
  await p.waitForFunction(s=>document.querySelector('#next'+s),trim);
  await p.evaluate(()=>document.querySelector('[data-role=assistant] [hidden]').remove());
  await change(true);
  await change(false);
  await p.setViewportSize({width:320,height:660});
  await p.waitForFunction(sel=>document.querySelector(sel).getBoundingClientRect().right<=innerWidth,hero);
  await select(p,'imessage');
  await p.waitForFunction(()=>!document.querySelector('[data-sgb-chat-art],[data-sgb-chat-trim]'));
}
async function test(){
  const b=await browser();
  try{
    for (const kind of ['csp','room'])for(const light of [false,true]){
      const p=await setup(b,kind,light,light?810:350);
      try{
        const keys=await p.evaluate(()=>window.chatThemes);
        assert.equal(new Set(keys).size,44);
        const patterns=new Map(),corners=new Map();
        for(const key of keys)await verify(p,key,light,patterns,corners);
        await toggle(p,kind);
        assert.deepEqual(p.errors,[]);
      } finally {await p.close();}
      const dynamic=await setup(b,kind,light);
      try{await changes(dynamic);assert.deepEqual(dynamic.errors,[]);}
      finally{await dynamic.close();}
      console.log('PASS',kind,light?'light':'dark','per-bubble trim, first picture, visibility, layout, built-in, toggle, reload');
    }
  } finally {await b.close();}
}
if (require.main===module) test().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={setup,select};
