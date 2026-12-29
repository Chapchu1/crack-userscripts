'use strict';
const assert = require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

const thread=(kind,title,extra={})=>({
  id:'th_'+kind,kind,title,detail:'',who:[],due:'',status:'open',origin:'manual',enabled:true,
  opened:{date:{kind:'unknown',display:'날짜 미상'},evidence:'',messageId:'',turn:1},closed:null,updatedTurn:1,...extra
});
const records=[
  thread('promise','항구에서 다시 만나기',{who:['해진','지호'],due:'금요일 저녁 6시',updatedTurn:4}),
  thread('schedule','마지막 배 출항',{due:'토요일 낮',updatedTurn:3}),
  thread('goal','잃어버린 열쇠 찾기',{who:['지호'],enabled:false}),
  thread('mystery','약속의 의미는 무엇일까'),
  thread('danger','목표를 위협하는 폭풍'),
  thread('other','약속한 적이 없음'),
  thread('promise','이미 지킨 약속',{id:'th_done',status:'closed',closed:{type:'done',how:'',date:{kind:'unknown',display:'날짜 미상'},evidence:'',messageId:'',turn:5}})
];
async function check(b,story){
  const p=await page(b,{width:story?320:390,height:830,dpr:2.625,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  p.setDefaultTimeout(7000);
  try{
    await p.context().setOffline(true);
    if(story)await run(p,'m');
    await run(p,'rp');
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const mem=()=>p.locator('.m3-bottomnav [data-arg=memory]').tap();
    const tab=async k=>{
      await p.locator('[data-act=memSub][data-arg="'+k+'"]').tap();
      await (k==='state'?state:p.locator('.wp-th-list')).waitFor();
    };
    const state=p.locator('[data-key=mem-state]');
    const summary=state.locator('summary').filter({hasText:'남은 약속·예정·목표'});
    const seed=rows=>p.evaluate(data=>{rp.state.currentRoom.threads=data;},rows);
    const snapshot=()=>p.evaluate(()=>{
      const r=rp.state.currentRoom;
      return JSON.stringify([r.threads,r.slots,r.pending,r.injectionPolicy]);
    });
    await seed(records);
    await mem();await state.waitFor();
    const shot=async()=>{
      if(process.env.AD_SCREENSHOTS&&!story){
        await p.waitForTimeout(400);
        await p.screenshot({path:process.env.AD_SCREENSHOTS+'/threads.png',scale:'css'});
      }
    };
    if(!await summary.count())await shot();
    assert.equal(await summary.count(),1,'Current state should show a summary of open plans');
    // The existing injector builds a preview from newly seeded records.
    await p.waitForFunction(()=>rp.state.currentRoom.pending?.items.some(i=>i.sourceKey==='open-threads'));
    const original=await snapshot();
    assert.match(await summary.innerText(),/3건/);
    assert(!(await state.innerText()).includes('항구에서'));
    await summary.tap();
    await state.getByText('항구에서 다시 만나기',{exact:true}).waitFor();
    const text=await state.innerText();
    for(const value of ['금요일 저녁 6시','해진 → 지호','마지막 배 출항','토요일 낮','잃어버린 열쇠 찾기','주입 꺼짐'])assert(text.includes(value),value);
    assert.doesNotMatch(text,/약속의 의미|폭풍|약속한 적|이미 지킨/);
    await shot();
    await tab('threads');
    assert.match(await p.locator('.wp-th-list').innerText(),/약속의 의미/);
    await tab('state');
    assert.match(await state.innerText(),/금요일 저녁/);
    await summary.focus();await p.keyboard.press('Enter');
    await p.locator('[data-key=mem-state] details:not([open]) summary').first().waitFor();
    assert.doesNotMatch(await state.innerText(),/금요일 저녁/);
    assert.equal(await snapshot(),original);
    await tab('threads');
    await seed(Array.from({length:200},(_,i)=>thread('goal','장기 목표 '+i+' <em>기록</em>',{id:'id'+i,who:['연'.repeat(80)],due:'X'.repeat(140)})));
    await tab('state');await summary.click();
    assert.match(await summary.innerText(),/200건/);
    assert.equal(await state.locator('li em').count(),0);
    const last=state.getByText('장기 목표 199 <em>기록</em>',{exact:true});
    await last.scrollIntoViewIfNeeded();
    assert(await last.isVisible());
    assert(await state.evaluate(el=>[el,...el.querySelectorAll('summary,p,details')].every(e=>e.scrollWidth<=e.clientWidth+1)));
    await tab('threads');await seed([records[6]]);await tab('state');
    assert.equal(await summary.count(),0);
    assert.doesNotMatch(await state.innerText(),/항구에서|장기 목표/);
    await tab('threads');await seed(records);await tab('state');
    assert.equal(await summary.count(),1);
    const next='9'.repeat(24);
    await p.evaluate(next=>history.pushState({},'',location.pathname.replace(/[^/]+$/,next)),next);
    await p.waitForFunction(next=>rp.state.routeReady&&rp.state.currentRoom?.apiChatId===next&&!rp.state.modal,next,{timeout:10000});
    await p.evaluate(()=>document.dispatchEvent(new CustomEvent('wish-rp-manager:open')));
    await mem();await state.waitFor();
    assert.equal(await summary.count(),0);
    assert.doesNotMatch(await state.innerText(),/항구에서/);
    assert.deepEqual(p.errors,[]);
    console.log(story?'story + mobile':'character','read-only open plans OK');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await check(b,false);await check(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
