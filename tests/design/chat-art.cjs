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
    first.insertAdjacentHTML('afterend','<section><div id="next" class="break-all rounded-xl"><div class="wrtn-markdown">응.</div></div></section>');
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
async function verify(p,key,light,patterns) {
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
    const main=getComputedStyle(el),last=getComputedStyle(document.querySelector(trim),'::after');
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
    const rect=el.getBoundingClientRect();
    const c=art.backgroundImage;
    const h=parseFloat(art.height), w=parseFloat(art.width), y=parseFloat(art.top);
    return {
      pattern:Array.from(alpha(251,100),n=>n>64?'1':'0').join(''),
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
  patterns.set(info.pattern,key);
  delete info.pattern;
  assert.deepEqual(info,{ids:['first'],ends:['next'],theme:light?'light':'dark',actual:true,visible:true,fits:true,decorative:true,clear:true,input:true,width:true},key+' '+JSON.stringify(info));
}
async function changes(p) {
  await select(p,'cinnadream');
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
  await p.waitForFunction(s=>document.querySelector('#tail'+s),trim);
  assert.deepEqual(await p.locator(hero).evaluateAll(rows=>rows.map(x=>x.id)),['next']);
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
        const patterns=new Map();
        for(const key of keys)await verify(p,key,light,patterns);
        await changes(p);
        assert.deepEqual(p.errors,[]);
        console.log('PASS',kind,light?'light':'dark',keys.length,'themes, regroup, layout, built-in');
      } finally {await p.close();}
    }
  } finally {await b.close();}
}
if (require.main===module) test().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={setup,select};
