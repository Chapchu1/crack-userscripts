'use strict';
const assert = require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function check(b,story) {
  const p=await page(b,{width:story?320:390,height:830,dpr:2.625,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  p.setDefaultTimeout(6000);
  try {
    await p.context().setOffline(true);
    await p.evaluate(story=>{
      const size=story?50:100;
      localStorage.cmu_settings_v010_beta=JSON.stringify({...JSON.parse(localStorage.cmu_settings_v010_beta),imageScale:size});
      const md=document.querySelector('.wrtn-markdown');
      const src=(w,h)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" fill="#75576e"/><circle cx="'+w/2+'" cy="'+h/2+'" fill="#ffb6d6" r="'+h/3+'"/></svg>');
      md.innerHTML='<p>하늘에 <img id="moon" class="max-w-full" width="16" height="16"> 달이 떠올랐다.</p>'+
        '<p>옆자리에는 <img id="star" style="width:1em;height:1em"> 작은 별 하나.</p>'+
        '<p><img class="emoji" id="emoji"> 밤 10시 · 항구</p>'+
        '<p>출항 <img id="bare"> 준비 <span style="display:inline-block;width:16px"><img id="badge" width="16" height="16"></span></p>'+
        '<p><img id="wide" width="840" height="380"></p>'+
        '<p><img id="styled" style="width:100%;height:auto"></p>'+
        '<span class="w-full block"><img id="full" class="w-full" style="height: auto"></span>'+
        '<span class="w-full block"><img class="cursor-pointer block w-full" id="scene"></span>';
      md.querySelectorAll('img').forEach(i=>i.src=['scene','wide','styled','full'].includes(i.id)?src(840,380):src(16,16));
      if(story)md.className='markdown-body';
      document.querySelector('textarea').value='쓰고 있던 문장';
    },story);
    const small=()=>p.locator('#moon,#star,#emoji,#bare,#badge').evaluateAll(xs=>xs.map(i=>[i.width,i.height,getComputedStyle(i).display]));
    await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
    const prior=await small();
    await run(p,'m');
    await p.locator('#cmu-settings-button').waitFor();
    const measure=()=>p.locator('#scene').evaluate(i=>i.getBoundingClientRect().width/i.parentElement.parentElement.querySelector('p').getBoundingClientRect().width);
    if(process.env.AD_SCREENSHOTS&&!story)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/inline.png',scale:'css'});

    assert.ok(Math.abs(await measure()-(story?.5:1))<.005);
    const verifySizes=async()=>{
      const sizes=await p.locator('#wide,#styled,#full,#scene').evaluateAll(xs=>xs.map(i=>i.getBoundingClientRect().width));
      assert.equal(sizes.length,4);
      // Intrinsic aspect ratio rounding can differ by a pixel from CSS percentage sizing.
      assert(Math.max(...sizes)-Math.min(...sizes)<=1,'Four artwork sizes should agree: '+sizes);
    };
    await verifySizes();
    const wide=await p.locator('#wide').boundingBox();
    assert.deepEqual([await small(),Math.round(wide.width)], [prior,Math.round((await p.locator('#scene').boundingBox()).width)],
      'Icons keep text flow and dimensioned artwork fits the selected size');
    assert.ok(Math.abs(wide.width/wide.height-840/380)<.02,'Keep aspect ratio when resizing artwork with intrinsic dimensions');
    await p.locator('#cmu-settings-button').tap();
    const sign=story?1:-1;
    await p.locator('button[data-action=q-step][data-key=imageScale][data-delta="'+sign+'"]').tap();
    await p.keyboard.press('Escape');
    await p.locator('#cmu-settings-panel').waitFor({state:'hidden'});
    assert.ok(Math.abs(await measure()-(story?.51:.99))<.005);
    await verifySizes();
    assert.deepEqual(await small(),prior);
    await p.evaluate(()=>{
      document.querySelector('#moon').parentElement.className='prose';
      const i=document.createElement('img');i.className='size-4';i.id='inserted';
      i.src=document.querySelector('#moon').src;document.querySelector('#moon').after(i);
    });
    await p.locator('#inserted').evaluate(i=>i.decode());
    assert.equal((await p.locator('#inserted').boundingBox()).width,16);
    assert.equal(await p.locator('#compose textarea').inputValue(),'쓰고 있던 문장');
    assert.deepEqual(p.errors,[]);
    console.log(story?'story':'character','inline pictures and scale OK');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await check(b,false);await check(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
