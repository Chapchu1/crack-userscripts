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
  }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
