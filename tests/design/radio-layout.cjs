// A short list centers between the pulse and refresh icons. Extra spacing
// must give way before a previously fitting list starts to scroll.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
const story='/stories/111111111111111111111111/episodes/222222222222222222222222';

async function measure(p,count){
  return p.locator('#igx-live-barline').evaluate((line,count)=>{
    const models=['F5 73','O5.5 100','O4.6 66','G4A 57','G3.1P 78'];
    line.innerHTML=Array.from({length:count},(_,i)=>{
      const [name,score]=models[i%models.length].split(' ');
      return '<span class="bitem"><span class="bdot">♥</span><span class="bname">'+name+'</span><b class="bscore">'+score+'</b></span>';
    }).join('');
    const rect=el=>el.getBoundingClientRect();
    const items=[...line.children],first=items[0],last=items.at(-1);
    const gap=items.slice(1).map((item,i)=>rect(item).left-rect(items[i].lastElementChild).right);
    const bar=rect(line);
    line.scrollLeft=0;
    const left=rect(first).left-bar.left,right=bar.right-rect(last).right;
    line.scrollLeft=line.scrollWidth;
    const end=bar.right-rect(last).right;
    return {gap,left,right,end,overflow:line.scrollWidth-line.clientWidth,
      width:bar.width,content:bar.width-left-right-gap.reduce((s,g)=>s+g,0),
      font:getComputedStyle(first.querySelector('.bscore')).fontSize,
      pan:getComputedStyle(line).touchAction};
  },count);
}

// The toolbar and Wish heart can be mounted outside the innermost editor.
// A fixed story strip must also follow motion with no resize or scroll event.
async function checkComposer(b,path,nested){
  const p=await page(b,{width:390,height:830,path});
  if(nested) await p.evaluate(()=>{
    const box=document.querySelector('#compose');
    const form=document.createElement('form');
    form.style.paddingTop='6px';
    box.before(form);
    form.append(box);
  });
  await run(p,'m');
  await p.evaluate(()=>cmu.setSettingFromQ('radiosonde',true));
  await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.closeWish=()=>WUI.close();'));
  await p.evaluate(()=>closeWish());
  await p.waitForSelector('#wish-rp-root > .m3-overlay',{state:'detached',timeout:12000});
  await p.locator('#wish-rp-status-heart').waitFor({timeout:4000});
  await p.locator('#igx-live-barline').waitFor({timeout:4000});
  await measure(p,5);
  const inspect=async move=>p.evaluate(async move=>{
    const box=document.querySelector('form')||document.querySelector('#compose');
    if(move==='transition') {
      box.style.transition='transform 100ms linear';
      box.style.transform='translateY(-20px)';
      await Promise.all(box.getAnimations().map(a=>a.finished));
    } else box.style.transform=move;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const strip=document.querySelector('#igx-live-popup');
    const r=strip.getBoundingClientRect();
    const buttons=['#chud-model-btn','#wish-rp-status-heart'].map(sel=>{
      const btn=document.querySelector(sel).getBoundingClientRect();
      const hit=document.elementFromPoint(btn.x+btn.width/2,btn.y+btn.height/4);
      return btn.height>0 && !!hit && !strip.contains(hit) && btn.top>=r.bottom &&
        (sel==='#wish-rp-status-heart' || !!hit.closest('#chud-model-btn,[data-cmu-model-relocated]'));
    });
    return {move,gap:document.querySelector('#chud-sidebar').getBoundingClientRect().top-r.bottom,
      buttons,visible:getComputedStyle(strip).visibility==='visible'&&r.height>0};
  },move);
  const states=[];
  for(const move of ['none','translateY(-16px)','none','transition']) states.push(await inspect(move));
  await p.locator('#igx-live-popup .btn-refresh').tap({timeout:2000});
  assert.deepEqual(p.errors,[]);
  await p.close();
  return {room:path?'story':'character',nested,states};
}

// Story and character layouts both use a fixed strip when the footer clips.
async function checkFooter(b,path){
  const p=await page(b,{width:390,height:830,path});
  await p.evaluate(()=>{
    const box=document.querySelector('#compose'),host=document.createElement('div');
    host.id='composer-host';
    host.style.cssText='position:fixed;inset:auto 0 0;overflow:hidden';
    box.before(host);
    const wrap=document.createElement('div');
    host.append(wrap);
    wrap.append(box);
  });
  await run(p,'m');
  await p.evaluate(()=>cmu.setSettingFromQ('radiosonde',true));
  await p.locator('#igx-live-popup[data-cmu-rs-portal]').waitFor({timeout:4000});
  const gaps=await p.evaluate(async()=>{
    const host=document.querySelector('#composer-host'),strip=document.querySelector('#igx-live-popup');
    const bar=document.querySelector('#chud-sidebar'),out=[];
    const gap=()=>bar.getBoundingClientRect().top-strip.getBoundingClientRect().bottom;
    // Simulate a change to the footer inset when the native shortcut menu closes.
    // Check the first paint as well as the settled position.
    const footer = host.firstElementChild;
    const frame = () => new Promise(requestAnimationFrame);
    await frame();
    for (const inset of ['16px','']) {
      footer.style.paddingBottom = inset;
      await frame();
      out.push(gap());
      await frame();
      out.push(gap());
    }
    for(const el of [host.firstElementChild,host])for(const move of ['none','translateY(-16px)','none']){
      el.style.transform=move;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      out.push(gap());
    }
    host.style.transition='transform 300ms linear';
    host.style.transform='translateY(-24px)';
    const moving=host.getAnimations()[0];
    while(moving.playState==='running'){
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      out.push(gap());
    }
    return out.map(n=>Math.round(n*100)/100);
  });
  assert.deepEqual(p.errors,[]);
  await p.close();
  return gaps;
}

(async()=>{
  const b=await browser();
  try{
    for(const path of [story,undefined]){
      const p=await page(b,{width:820,height:710,path});
      await run(p,'m');
      await p.evaluate(()=>cmu.setSettingFromQ('radiosonde',true));
      await p.locator('#igx-live-barline').waitFor({timeout:4000});
      const wide=await measure(p,5);
      assert.equal(wide.overflow,0);
      assert(Math.abs(wide.left-wide.right)<1,JSON.stringify(wide));
      assert(wide.gap.every(g=>g>=8&&g<=12),JSON.stringify(wide));
      assert.equal(wide.font,'11.5px');
      // Leave only one extra pixel per gap over the original 6px minimum.
      await p.setViewportSize({width:Math.ceil(820-(wide.width-wide.content-28)/.95),height:710});
      await p.waitForTimeout(200);
      const tight=await measure(p,5);
      assert.equal(tight.overflow,0,JSON.stringify(tight));
      assert(tight.gap.every(g=>g>=5.95),JSON.stringify(tight));
      await p.setViewportSize({width:326,height:710});
      await p.waitForTimeout(200);
      const full=await measure(p,12);
      assert(full.overflow>0&&Math.abs(full.left)<1&&Math.abs(full.end)<1,JSON.stringify(full));
      assert.equal(full.pan,'pan-x');
      const one=await measure(p,1);
      assert(Math.abs(one.left-one.right)<1,JSON.stringify(one));
      await p.locator('#igx-live-popup .btn-refresh').tap({timeout:2000});
      assert.equal(await p.locator('textarea:focus').count(),0);
      assert.deepEqual(p.errors,[]);
      console.log('PASS radio',path?'story':'character');
      await p.close();
    }
    const footers=[await checkFooter(b,story),await checkFooter(b)];
    console.log('footer gaps',footers);
    assert(footers.flat().every(g=>g>=3.5&&g<=5.5));
    const results=[];
    for(const path of [story,undefined])for(const nested of [false,true])
      results.push(await checkComposer(b,path,nested));
    for(const result of results)console.log(JSON.stringify(result));
    for(const {states} of results)for(const state of states)
      assert(state.visible && state.gap>=3.5 && state.gap<=5.5 && state.buttons.every(Boolean),JSON.stringify(state));
  }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
