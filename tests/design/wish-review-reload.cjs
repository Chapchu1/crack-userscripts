// Full touch approval and a real reload in a network-isolated Chromium page.
'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {browser,page,run,R}=require('./fixture.cjs');
let b;
before(async()=>{b=await browser();});
after(async()=>{await b?.close();});
const id='abc'.repeat(8),dialog='#wish-rpcore-refiner-confirm';
const original='*광장에 도착했다.*\n\n| **하늘**\n“세 시에 봐.”\n\n```INFO\n📍 광장\n```';
const corrected=original.replace('세 시','네 시');
async function check(mode){
  const character=mode==='character',mobile=['combined','dismiss','changed'].includes(mode);
  const p=await page(b,{width:378,height:740,path:character?undefined:'/stories/'+'1'.repeat(24)+'/episodes/'+R});
  p.setDefaultTimeout(10000);
  try{
    await p.context().setOffline(true);
    await p.evaluate(({id,R,original,corrected,mode})=>{
      const row={_id:id,chatId:R,role:'assistant',content:original,branchId:'one'};
      const mock=window.mock={row,writes:[],reads:[],ready:false};
      const reply=(method,url,body,headers,gm)=>{
        const {pathname,searchParams}=new URL(url,location.href),path=pathname.split('/'+R+'/messages')[1];
        const detail=path==='/'+id,limit=Number(searchParams.get('limit'));
        const ok=data=>({status:200,responseText:JSON.stringify({result:'SUCCESS',data})});
        if(method==='PATCH'){
          mock.writes.push([url,JSON.parse(body).message]);
          sessionStorage.writes=JSON.stringify(mock.writes);
          if(mode==='fallback'&&mock.writes.length===1)return {status:405,responseText:'{}'};
          return ok({});
        }
        if(method!=='GET'||!detail&&path!=='')return ok({messages:[],hasNext:false,items:[],chats:[]});
        const saved=mock.writes.length>(mode==='fallback'?1:0);
        if(saved&&headers?.['Cache-Control']==='no-cache')mock.reads.push(detail?'detail':limit);
        const msg={...row};
        if(mock.ready&&mode==='changed')msg.content='직접 고친 다른 원문';
        if(mock.ready&&mode==='applied')msg.content=corrected;
        if(mock.ready&&mode==='branch')msg.branchId='two';
        if(mock.ready&&mode==='watch-revert'&&!mock.reverted&&detail){msg.content=corrected;mock.watched=true;}
        if(mock.ready&&mode==='split-before'){
          if(detail||mock.detailSeen>1)msg.content=corrected;
          if(detail)mock.detailSeen=(mock.detailSeen||0)+1;
        }
        if(saved){
          const cached=mode==='cache'&&!detail&&limit===50||mode==='detail-cache'&&detail&&!gm;
          if(!cached&&mode!=='unchanged')msg.content=corrected;
          if(mode==='new-edit'&&mock.closed)msg.content='같은 번호의 후속 수정본';
          if(mode==='invalid')return {status:200,responseText:JSON.stringify({result:'FAIL',data:detail?msg:{messages:[msg]}})};
          if(mode==='cooldown'&&detail&&!mock.cooldown){
            mock.cooldown=true;
            return {status:429,responseText:'{}'};
          }
        }
        if(detail&&mode==='wrapped')return ok({message:msg});
        if(detail&&mode==='bad-wrapper'&&saved)return ok({isActive:false,message:msg});
        if((detail||saved)&&mode==='crlf')msg.content=msg.content.replace(/\n/g,'\r\n');
        if(detail&&mode==='sparse')delete msg.branchId;
        return ok(detail?msg:{messages:[msg],hasNext:false});
      };
      window.fetch=async(url,o={})=>{
        const r=reply(o.method||'GET',url,o.body,o.headers,false);
        return new Response(r.responseText,{status:r.status});
      };
      GM.xmlHttpRequest=window.GM_xmlhttpRequest=o=>{
        const r=reply(o.method,o.url,o.data,o.headers,true);
        queueMicrotask(()=>o.onload(r));
        return {abort(){}};
      };
    },{id,R,original,corrected,mode});
    if(mobile)await run(p,'m');
    await run(p,'rp',undefined,js=>js
      .replace('WUI=createWishUI(WUI_ADAPTER);','$& window.closeWUI=()=>WUI.close();')
      .replace('WSUITE.coreRefiner=', 'window.review={normalizeMessage,normalizeReviewResult,showCorrectionConfirm,reviewGateRows,chatStateKey};$&'));
    await p.waitForFunction(()=>rp.state.routeReady);
    await p.evaluate(()=>closeWUI());
    await p.waitForSelector('#wish-rp-root > .m3-overlay',{state:'detached',timeout:10000});
    await p.evaluate(({id,corrected,mode})=>{
      const input=document.querySelector('#compose textarea');
      if(['focus','combined','dismiss','changed'].includes(mode)){
        input.focus();
        if(document.activeElement!==input)throw Error('need a focused composer');
      }
      const target=review.normalizeMessage(mock.row);target.reviewScope=review.chatStateKey();
      const parsed=review.normalizeReviewResult({reason:'약속 시간',replacements:[{from:'세 시',to:'네 시'}]});
      mock.ready=true;
      review.showCorrectionConfirm({target,corrected,reason:parsed.reason,parsed}).then(value=>{
        mock.closed=true;
        sessionStorage.outcome=JSON.stringify([value,review.reviewGateRows()[id]?.status]);
        if(mode==='typing')input.focus();
        if(mode==='draft')input.value='전송 전';
      });
    },{id,corrected,mode});
    const box=p.locator(dialog),apply=box.locator('[data-act=apply]');
    if(mode==='applied')await p.waitForTimeout(2250); // include the background source watch
    if(mode==='watch-revert'){
      await p.waitForFunction(()=>mock.watched);
      await p.waitForTimeout(150);
      await p.evaluate(()=>{mock.reverted=true;});
    }
    if(mode==='session')await p.evaluate(()=>{document.cookie='access_token=offline-other; path=/';});
    if(mode!=='dismiss')await apply.tap();
    const stale=['changed','branch','session'].includes(mode),pending=['invalid','unchanged','cooldown','watch-revert','bad-wrapper'].includes(mode);
    if(stale||pending){
      await box.locator('[data-stale]').waitFor({state:'visible'});
      if(stale)assert(await apply.isDisabled());
      if(mode==='unchanged')assert.match(await box.locator('[data-stale]').innerText(),/원문/);
      if(mode==='cooldown'){
        assert.match(await box.locator('[data-stale]').innerText(),/초/);
        await apply.tap();
        assert.match(await box.locator('.rr-foot-note').innerText(),/초 뒤 재확인/);
        assert.equal(await p.evaluate(()=>mock.reads.filter(r=>r==='detail').length),1);
      }
    }
    if(stale||pending||mode==='dismiss')await box.locator('[data-close]').tap();
    await box.waitFor({state:'detached'});
    const reload=!stale&&!pending&&!['dismiss','typing','draft','new-edit'].includes(mode);
    if(reload)await p.waitForFunction(()=>performance.getEntriesByType('navigation')[0]?.type==='reload');
    else await p.waitForTimeout(1200);
    const snapshot=await p.evaluate(()=>({
      outcome:JSON.parse(sessionStorage.outcome),writes:JSON.parse(sessionStorage.writes||'[]'),
      navigation:performance.getEntriesByType('navigation')[0].type,
      focused:document.activeElement===document.querySelector('#compose textarea'),
      draft:document.querySelector('#compose textarea').value
    }));
    assert.equal(snapshot.navigation,reload?'reload':'navigate');
    assert.equal(snapshot.outcome[0],!(stale||pending||mode==='dismiss'));
    if(snapshot.outcome[0])assert.equal(snapshot.outcome[1],'settled');
    assert.equal(snapshot.draft,mode==='draft'?'전송 전':'');
    if(stale||mode==='dismiss')assert(!snapshot.focused,'must not reopen the mobile keyboard');
    const count=stale||['applied','dismiss','split-before','watch-revert'].includes(mode)?0:mode==='fallback'?2:1;
    assert.equal(snapshot.writes.length,count,JSON.stringify(snapshot.writes));
    if(count){
      const route=character?'character-chats':'v3/chats';
      assert.deepEqual(snapshot.writes[0],['https://crack-api.wrtn.ai/crack-gen/'+route+'/'+R+'/messages/'+id,corrected]);
      if(count===2)assert.equal(snapshot.writes[1][0],'https://contents-api.wrtn.ai/character-chat/v3/chats/'+R+'/messages/'+id);
    }
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
}
for(const mode of ['fallback','watch-revert','session','split-before','bad-wrapper','sparse','crlf','focus','combined','cache','detail-cache','wrapped','applied','changed','dismiss','branch','typing','draft','new-edit','invalid','unchanged','character','cooldown']){
  test('approval, keyboard and actual navigation · '+mode,()=>check(mode));
}
