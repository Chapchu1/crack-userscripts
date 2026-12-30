'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function test(b,story) {
 const p=await page(b,{width:390,height:720,path:story?'/stories/'+C+'/episodes/'+R:undefined});
 p.setDefaultTimeout(5500);
 try {
  await p.context().setOffline(true);
  await run(p,'m');
  await run(p,'rp');
  await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal&&rp.state.v2Cognition);
  await p.evaluate(()=>{
   const c=rp.state.v2Cognition;
   c.actors=Array.from({length:14},(_,i)=>({id:'a'+i,name:'인물 '+(i+1),aliases:['별칭 '+(i+1)],isPlayer:!i}));
   c.facts=Array.from({length:42},(_,i)=>({id:'f'+i,label:'기억 '+(i+1)+' · 다음 날의 약속',content:'이번 주 금요일에 만날 장소와 시간을 확인했다.',type:'event',automatic:true}));
  });
  const nav=async id=>{
   await p.locator('.m3-bottomnav [data-arg="'+id+'"]').tap();
   await p.locator('[data-key="pg-'+id+'"]').waitFor();
  };
  // Leaving the home tab for a tab without a relationship map changes how the
  // native memory enhancer sees the next dialog. Test actual tab navigation.
  await nav('ai');
  await p.waitForTimeout(550);
  await nav('cognition');
  await p.locator('[data-key="ft-f41"]').waitFor({state:'attached'});
  await p.waitForTimeout(400);
  const measure=()=>p.evaluate(()=>{
   const rows=[...document.querySelectorAll('.m3-people,.m3-npc-presence,[data-key^="ft-"]')];
   return {
    actors:document.querySelectorAll('.m3-who').length,rows:rows.length,
    tagged:!!document.querySelector('#wish-rp-root [data-cmu-memory-kind]'),
    clips:rows.filter(e=>e.scrollHeight>e.clientHeight+1).length,
    dims:rows.slice(0,3).map(e=>[e.clientHeight,e.scrollHeight])
   };
  });
  const shot=async label=>{if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/people-'+(story?'story':'char')+'-'+label+'.png',scale:'css'});};
  await shot('top');
  const first=await measure();
  await p.locator('.m3-main').evaluate(e=>e.scrollTop=205);
  await p.waitForTimeout(180);await shot('scrolled');
  const rows=[first,await measure()];
  for(const [width,height] of [[390,380],[390,720],[320,640],[430,880],[768,1024]]) {
    await p.setViewportSize({width,height});await p.waitForTimeout(200);
    rows.push(await measure());
  }
  await p.locator('[data-act=acNew]').tap();
  await p.locator('.m3-dialog').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.m3-dialog').waitFor({state:'hidden'});
  rows.push(await measure());
  await p.locator('[data-key="ft-f41"] [data-act="ftEdit"]').scrollIntoViewIfNeeded();
  assert(await p.locator('[data-key="ft-f41"]').evaluate(e=>e.getBoundingClientRect().top < innerHeight));
  console.log(story?'story':'character',rows.length,'views',rows[0]);
  for(const m of rows) {
    assert.equal(m.actors,14);assert.equal(m.rows,44);assert.equal(m.clips,0);assert.equal(m.tagged,false);
  }
  assert.deepEqual(p.errors,[]);
 }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const story of [true,false])await test(b,story);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
