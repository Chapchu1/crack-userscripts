// Model selection must not remove the theme's space beneath the composer.
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
const {select}=require('./chat-art.cjs');

async function check(b,kind,remount){
  const p=await page(b,{path:'/stories/'+C+'/episodes/'+R,width:414,height:764});
  p.setDefaultTimeout(4500);
  try{
    await p.evaluate(({wrap,remount})=>{
      const main=document.querySelector('main'),box=document.getElementById('compose');
      const container=wrap?document.createElement('div'):main;
      if(wrap){main.before(container);container.append(main);}
      const host=document.createElement('div');
      host.id='composer-host';
      host.className='bg-bg_screen';
      host.style.cssText='position:fixed!important;inset:auto 10px 0!important';
      box.before(host);host.append(box);
      const replacement=remount&&box.cloneNode(true);
      const trigger=document.getElementById('model');
      window.picks=[];
      trigger.onclick=()=>{
        // Radix keeps the underlying conversation mounted and painted, but
        // hides it from assistive technology for the lifetime of the modal.
        container.setAttribute('aria-hidden','true');
        const sheet=document.createElement('div');
        sheet.id='modes';
        sheet.setAttribute('role','dialog');
        sheet.setAttribute('aria-modal','true');
        sheet.setAttribute('data-vaul-drawer','');
        sheet.dataset.state='open';
        sheet.style.cssText='position:fixed;bottom:0;width:100%;height:78vh;background:#151515';
        sheet.innerHTML='<h2>대화 모드</h2><button>하이퍼챗 4.0</button><button>페이블챗 1.0</button>';
        sheet.onclick=e=>{
          picks.push(e.target.textContent);
          sheet.dataset.state='closed';
          // A new React editor must get the same toolbar and counter before paint.
          if(replacement)box.replaceWith(replacement);
          // Keep the native sheet mounted through its exit animation.
          setTimeout(()=>{sheet.remove();container.removeAttribute('aria-hidden');},240);
        };
        document.body.append(sheet);
      };
    },{wrap:kind==='csp',remount});
    if(kind!=='mobile'){
      await run(p,kind);
      await select(p,kind==='room'?'chiihula':'chiijudy');
    }
    await run(p,'m');
    await p.evaluate(()=>cmu.setSettingFromQ('radiosonde',true));
    await p.locator('#composer-host[data-sgb-input-host] #compose[data-sgb-input-box] #chud-model-btn').waitFor();
    const radio=p.locator('#igx-live-popup[data-cmu-rs-portal]');
    await radio.waitFor();
    await p.waitForTimeout(350);
    const startRadio=await radio.boundingBox();
    await p.evaluate(()=>{
      const host=document.getElementById('composer-host');
      window.samples=[];
      function sample(){
        const box=document.getElementById('compose'),sheet=document.getElementById('modes');
        const closing=sheet?.dataset.state==='closed';
        const css=closing&&getComputedStyle(sheet);
        samples.push({
          phase:sheet?.dataset.state||'idle',
          top:box.getBoundingClientRect().top,
          pad:parseFloat(getComputedStyle(host).paddingBottom),
          art:box.hasAttribute('data-sgb-input-box')&&host.hasAttribute('data-sgb-input-host'),
          exitHeight:closing&&css.visibility!=='hidden'&&+css.opacity>0?sheet.getBoundingClientRect().height:0
        });
        window.sampling=requestAnimationFrame(sample);
      }
      sample();
    });
    await p.locator('#chud-model-btn').tap();
    const picker=p.locator('#modes[data-cmu-choice-ui]');
    await picker.waitFor();
    // The themes batch mutations and decorate the composer after a delay.
    await p.waitForTimeout(360);
    const open=await picker.boundingBox();
    await picker.locator('button').last().tap();
    await p.locator('#modes').waitFor({state:'detached'});
    await p.waitForTimeout(350);
    const {frames,selected}=await p.evaluate(()=>{
      cancelAnimationFrame(sampling);return {frames:samples,selected:picks};
    });
    const baseline=frames[0];
    const drift=Math.max(...frames.map(f=>Math.abs(f.top-baseline.top)));
    const regrowth=Math.max(...frames.map(f=>f.exitHeight));
    const lost=frames.filter(f=>!f.art||f.pad!==baseline.pad).length;
    const stats=JSON.stringify({kind,remount,drift,regrowth,lost,baseline,height:open.height});
    assert.deepEqual(selected,['페이블챗 1.0']);
    assert((baseline.pad>0||kind==='mobile')&&frames.some(f=>f.phase==='open')&&frames.some(f=>f.phase==='closed'),stats);
    assert(drift<=1&&lost===0&&regrowth<=open.height+1,stats);
    assert.equal(await p.locator('main').evaluate(el=>!!el.closest('[aria-hidden=true]')),false);
    await radio.waitFor();
    const r=await radio.boundingBox(),box=await p.locator('#compose').boundingBox();
    assert(Math.abs(r.y-startRadio.y)<=1&&Math.abs(r.y+r.height-box.y+4)<=1,JSON.stringify({kind,r,box,startRadio}));
    assert.deepEqual(p.errors,[]);
    console.log('PASS model motion',stats);
  }finally{await p.close();}
}
(async()=>{
  const b=await browser();
  try{
    for(const [kind,remount] of [['room',false],['csp',false],['mobile',true],['room',true],['csp',true]]){
      try{await check(b,kind,remount);}
      catch(e){console.error(kind,e);process.exitCode=1;}
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
