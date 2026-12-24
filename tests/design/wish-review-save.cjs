// Exercise the actual confirmation, carrier lease, write transport and readback.
'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {browser,page,run,R}=require('./fixture.cjs');
const id='a'.repeat(24),original='약속은 세 시, 장소는 광장이다.',corrected='약속은 네 시, 장소는 광장이다.';
const dialog='#wish-rpcore-refiner-confirm';
async function check(b,mode){
  const p=await page(b,{width:378,height:740});
  try{
    p.setDefaultTimeout(6500);
    await p.context().setOffline(true);
    await p.evaluate(({id,R,original,mode})=>{
      const row={id,chatId:R,role:'assistant',content:original};
      const mock=window.mock={row,writes:[],reads:[],ready:mode==='immediate'};
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{mock.copied=text;}}});
      // Keep a composer draft so a successful save cannot reload this fixture.
      document.querySelector('#compose textarea').value='보내기 전 초안';
      const reply=async(method,url,body,headers)=>{
        const {pathname}=new URL(url,location.href),path=pathname.split('/'+R+'/messages')[1];
        const detail=path==='/'+id;
        let data={messages:[],hasNext:false,items:[],chats:[]};
        if(method!=='GET'){
          mock.writes.push([method,path,JSON.parse(body).message]);
        }else if(detail||path===''){
          const saved=mock.writes[0]?.[2];
          if(saved&&headers?.['Cache-Control']==='no-cache')mock.reads.push(detail?'detail':'list');
          if(mock.hold&&detail)await new Promise(resolve=>{mock.resume=resolve;});
          const content=mock.edit||((mock.ready||detail)&&saved)||original;
          const message={...row,content};
          if(saved&&detail){
            if(mode==='deleted')message.isDeleted=true;
            if(mode==='identity')message.id='b'.repeat(24);
            if(mode==='branch')message.branchId='different';
            if(mode==='auth')document.cookie='access_token=offline-other; path=/';
          }
          data=detail?message:{messages:[message],hasNext:false};
        }
        return {status:200,responseText:JSON.stringify({result:'SUCCESS',data})};
      };
      window.fetch=async(url,options={})=>new Response((await reply(options.method||'GET',url,options.body,options.headers)).responseText);
      GM.xmlHttpRequest=window.GM_xmlhttpRequest=options=>{
        reply(options.method,options.url,options.data,options.headers).then(r=>{
          if(mode==='lost'&&options.method==='PATCH')options.onerror({});
          else options.onload(r);
        },options.onerror);
        return {abort(){}};
      };
    },{id,R,original,mode});
    await run(p,'rp',undefined,text=>text.replace('WSUITE.coreRefiner=',
      'window.review={normalizeMessage,normalizeReviewResult,showCorrectionConfirm,loadCorrectionArchive,reviewGateRows,isProcessed,chatStateKey};$&'));
    await p.waitForFunction(()=>rp.state.routeReady);
    await p.evaluate(corrected=>{
      const target=review.normalizeMessage(mock.row);target.reviewScope=review.chatStateKey();
      const parsed=review.normalizeReviewResult({reason:'약속 시간',replacements:[{from:'세 시',to:'네 시'}]});
      review.showCorrectionConfirm({target,corrected,reason:parsed.reason,parsed}).then(value=>mock.closed={value});
    },corrected);
    const box=p.locator(dialog),apply=box.locator('[data-act="apply"]');
    await apply.tap();
    const saved=async()=>p.evaluate(({id,corrected})=>({
      writes:mock.writes,closed:mock.closed,gate:review.reviewGateRows()[id]?.status,
      processed:review.isProcessed({id,content:corrected}),copy:review.loadCorrectionArchive().at(-1)?.correctedText
    }),{id,corrected});
    const once=[['PATCH','/'+id,corrected]];
    const terminal=['deleted','branch','identity','auth'].includes(mode);
    if(terminal){
      await box.locator('[data-act=review]').waitFor({state:'visible'});
      assert(await apply.isDisabled());
      assert.equal(await p.evaluate(()=>mock.reads.filter(r=>r==='detail').length),1);
      await box.locator('[data-close]').tap();
    }else if(mode!=='immediate'){
      await box.locator('[data-stale]').waitFor({state:'visible'});
      const before=await saved();
      assert.deepEqual(before.writes,once);
      assert.equal(before.processed,false);
      assert.equal(before.copy,corrected);
      assert.equal(await apply.innerText(),'저장 여부 다시 확인');
      // The first automatic check uses the same no-cache detail/list pair.
      if(mode==='auto')await p.evaluate(()=>{mock.ready=true;});
      else{
        await p.waitForFunction(()=>mock.reads.filter(part=>part==='list').length>=6&&
          document.querySelector('#wish-rpcore-refiner-confirm [data-act=apply]')?.disabled===false,null,{timeout:12500});
        assert.equal(await apply.innerText(),'저장 여부 다시 확인');
        assert(await apply.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return el===document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        }),'the retry is reachable by touch');
        for(const selector of ['[data-act=keep]','[data-act=manual]','[data-act=memory]','.rr-change-card input']){
          const control=box.locator(selector).first();
          assert(await control.isHidden()||await control.isDisabled(),selector+' must not alter the submitted snapshot');
        }
        await box.locator('[data-act=copy]').tap();
        assert.equal(await p.evaluate(()=>mock.copied),corrected);
        if(process.env.AD_SCREENSHOTS&&mode==='delayed')await p.screenshot({path:process.env.AD_SCREENSHOTS+'/review-save.png'});
        await p.evaluate(mode=>{
          mock.reads.length=0;
          mock.ready=true;
          if(mode==='changed')mock.edit='다른 교정본';
          if(['delayed','dismiss','route'].includes(mode))mock.hold=true;
        },mode);
        await apply.tap();
        if(mode==='delayed'){
          await p.waitForFunction(()=>!!mock.resume);
          assert(await apply.isDisabled());
          const {x,y,width,height}=await apply.boundingBox();
          for(let i=0;i<3;i++)await p.touchscreen.tap(x+width/2,y+height/2);
          assert.equal(await p.evaluate(()=>mock.reads.filter(part=>part==='detail').length),1);
          await p.evaluate(()=>{mock.hold=false;mock.resume();});
        }else if(mode==='changed'){
          await box.locator('[data-act=review]').waitFor({state:'visible'});
          assert(await apply.isDisabled());
          await box.locator('[data-close]').tap();
        }else if(mode==='dismiss'||mode==='route'){
          await p.waitForFunction(()=>!!mock.resume);
          if(mode==='dismiss')await box.locator('[data-close]').tap();
          else await p.evaluate(()=>{
            history.pushState({},'',location.pathname+'?branch=other');
            document.body.append('다른 분기');
          });
          await box.waitFor({state:'detached'});
          await p.evaluate(()=>{mock.hold=false;mock.resume();});
          await p.waitForTimeout(450);
        }
      }
    }
    await box.waitFor({state:'detached'});
    // A tap returns before the asynchronous lease and read may have started.
    // Check the completed interaction, including the lost-acknowledgement path.
    const reads=await p.evaluate(()=>mock.reads);
    // This fixture changes the session synchronously inside the first GET.
    // No list read under the replacement identity should follow.
    if(mode==='auth')assert.deepEqual(reads,['detail']);
    else assert(reads.includes('detail')&&reads.includes('list'),'check both representations');
    const after=await saved();
    assert.deepEqual(after.writes,once);
    if(terminal||['dismiss','route','changed'].includes(mode)){
      assert.equal(after.closed.value,false);
      assert.equal(after.processed,false);
      assert.notEqual(after.gate,'settled');
    }else{
      assert.equal(after.closed.value,true);
      assert.equal(after.processed,true);
      assert.equal(after.gate,'settled');
    }
    if(mode!=='route')assert.equal(after.copy,corrected);
    assert.equal(await p.locator('#compose textarea').inputValue(),'보내기 전 초안');
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
}
let instance;
before(async()=>{instance=await browser();});
after(async()=>{await instance?.close();});
for(const mode of ['immediate','auto','delayed','lost','changed','dismiss','route','deleted','identity','branch','auth']){
  test('response review saves the submitted text once · '+mode,()=>check(instance,mode));
}
