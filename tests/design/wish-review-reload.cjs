// A verified touch approval stays in this document, including after a site redraw.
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
  const navigations=[];
  p.on('framenavigated',frame=>{if(frame===p.mainFrame())navigations.push(frame.url());});
  p.setDefaultTimeout(10000);
  try{
    await p.context().setOffline(true);
    await p.evaluate(({id,R,original,corrected,mode})=>{
      const row={_id:id,chatId:R,role:'assistant',content:original,branchId:'one'};
      const mock=window.mock={row,writes:[],reads:[],ready:false};
      const group=document.querySelector('[data-role="assistant"]');
      group.dataset.messageGroupId=id;
      const markdown=group.querySelector('.wrtn-markdown');
      markdown.innerHTML='<p><em>광장에 도착했다.</em></p><p>| <strong>하늘</strong></p><p data-line>“세 시에 봐.”</p><pre><code>📍 광장</code></pre>';
      mock.originalGroup=group.cloneNode(true);
      const sibling=group.cloneNode(true);
      sibling.dataset.messageGroupId='f'.repeat(24);
      sibling.querySelector('[data-line]').dataset.sibling='true';
      group.after(sibling);
      // The site has one local store record for a multi-bubble response.
      // Its editor action would issue another PATCH and must never be used.
      if(mode==='store'||mode==='store-edit'){
        const line=markdown.querySelector('[data-line]');
        const bubble=document.createElement('div');
        bubble.className='wrtn-markdown';bubble.append(line);group.append(bubble);
        mock.local=[];mock.actions=0;
        const listeners=new Set();
        const commit=content=>{
          const prev=live;
          live={...live,messages:new Map([[id,{...row,content}]])};
          line.textContent=content.split('\n')[3];
          for(const fn of listeners)fn(live,prev);
        };
        let live={chatId:R,messages:new Map([[id,{...row}]]),updateMessage:(mid,{content})=>{
          mock.local.push([mid,content]);commit(content);
        }};
        mock.redisplay=()=>commit(mode==='store'?original:original.replace('세 시','다섯 시'));
        const provider=(value,parent)=>({memoizedProps:{value},return:parent});
        const state=provider({chatId:R,status:'IDLE',selectedMessageId:id},null);
        const editor=provider({updateMessage(){mock.actions++;}},state);
        markdown.__reactFiber$fixture=provider({getState:()=>live,subscribe(fn){
          listeners.add(fn);return ()=>listeners.delete(fn);
        }},editor);
      }
      mock.refreshPopups=0;
      new MutationObserver(records=>{
        for(const record of records)for(const n of record.addedNodes)
          if(n.id==='wish-rpcore-refiner-refresh')mock.refreshPopups++;
      }).observe(document.body,{childList:true});
      const reply=(method,url,body,headers,gm)=>{
        const {pathname,searchParams}=new URL(url,location.href),path=pathname.split('/'+R+'/messages')[1];
        const detail=path==='/'+id,limit=Number(searchParams.get('limit'));
        const ok=data=>({status:200,responseText:JSON.stringify({result:'SUCCESS',data})});
        if(method==='PATCH'){
          mock.writes.push([url,JSON.parse(body).message]);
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
        mock.outcome=[value,review.reviewGateRows()[id]?.status];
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
    const success=!stale&&!pending&&mode!=='dismiss';
    const target=p.locator('[data-message-group-id="'+id+'"]');
    const line=target.locator('[data-line]');
    const rendered='“네 시에 봐.”',initial='“세 시에 봐.”';
    assert.equal(await line.textContent(),success?rendered:initial);
    if(mode==='store'||mode==='store-edit'){
      assert.deepEqual(await p.evaluate(()=>mock.local),[[id,corrected]]);
      await p.evaluate(()=>mock.redisplay());
      if(mode==='store')await p.waitForFunction(()=>mock.local.length===2);
      await p.waitForTimeout(220);
      assert.equal(await p.evaluate(()=>mock.actions),0);
      assert.deepEqual(await p.evaluate(()=>mock.local),mode==='store'?[[id,corrected],[id,corrected]]:[[id,corrected]]);
    }
    if(mode==='rerender'){
      // Site replaces the whole message, then updates just a text node.
      await target.evaluate(node=>node.replaceWith(mock.originalGroup.cloneNode(true)));
      const restored=()=>p.waitForFunction(({id,rendered})=>
        document.querySelector('[data-message-group-id="'+id+'"] [data-line]')?.textContent===rendered,
        {id,rendered},{timeout:2500});
      await restored();
      await line.evaluate((node,text)=>{node.firstChild.nodeValue=text;},initial);
      await restored();
    }
    if(mode==='new-edit'){
      // Same ID and matching subphrase, but a different answer from the editor.
      await target.evaluate(node=>{
        const next=mock.originalGroup.cloneNode(true);
        next.querySelector('em').textContent='직접 편집한 장면.';
        node.replaceWith(next);
      });
    }
    // The former normal and warning timers fired at 350/650 ms and 2.2 s.
    await p.waitForTimeout(mode==='rerender'?2500:1000);
    assert.deepEqual(navigations,[],'the chat should stay open in the original document');
    assert.equal(await line.textContent(),mode==='store-edit'?'“다섯 시에 봐.”':success&&mode!=='new-edit'?rendered:initial);
    assert.equal(await target.locator('em').textContent(),mode==='new-edit'?'직접 편집한 장면.':'광장에 도착했다.');
    assert.equal(await target.locator('strong').textContent(),'하늘');
    assert.equal(await target.locator('pre code').textContent(),'📍 광장');
    assert.equal(await p.locator('[data-sibling]').textContent(),initial,'leave identical text in another reply alone');
    const snapshot=await p.evaluate(()=>({
      outcome:mock.outcome,writes:mock.writes,refreshPopups:mock.refreshPopups,
      focused:document.activeElement===document.querySelector('#compose textarea'),
      draft:document.querySelector('#compose textarea').value
    }));
    assert.equal(snapshot.refreshPopups,0);
    assert.equal(snapshot.outcome[0],success);
    if(snapshot.outcome[0])assert.equal(snapshot.outcome[1],'settled');
    assert.equal(snapshot.draft,mode==='draft'?'전송 전':'');
    if(stale||['dismiss','focus','combined'].includes(mode))assert(!snapshot.focused,'must not reopen the mobile keyboard');
    if(mode==='typing')assert(snapshot.focused,'keep the composer focused when the user resumes typing');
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
for(const mode of ['store','store-edit','rerender','fallback','watch-revert','session','split-before','bad-wrapper','sparse','crlf','focus','combined','cache','detail-cache','wrapped','applied','changed','dismiss','branch','typing','draft','new-edit','invalid','unchanged','character','cooldown']){
  test('approval, keyboard and in-place correction · '+mode,()=>check(mode));
}
