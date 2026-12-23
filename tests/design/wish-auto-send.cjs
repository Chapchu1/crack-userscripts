// Real Wish arm, carrier verification and socket send with no local card setup.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {browser,page,run,C,R}=require('./fixture.cjs');
const base='기본 지침 유지', light='금요일 저녁의 약속', greeting='첫 장면', draft='아직 보내지 않은 초안';
const wiki='해가 지면 붉은 불을 켠다.';

async function check(b,mode){
  const story=mode==='story';
  const fresh=['fresh','413','500','empty','unrelated','stopped','account'].includes(mode);
  const p=await page(b,{path:story?'/stories/'+C+'/episodes/'+R:undefined});
  try {
    await p.context().setOffline(true);
    await p.evaluate(({C,R,fresh,story,mode,greeting,light,wiki,draft})=>{
      const row=(id,role,content)=>({_id:id.repeat(24),role,content,chatId:R});
      const carrier=row('a','assistant',greeting);
      const messages=fresh?[carrier]:[row('c','assistant','바람이 불어왔다.'),row('b','user','길을 걸었다.'),carrier];
      const mock=window.mock={carrier,events:[],sent:[],unexpected:[],reads:[],wiki:[],localWrites:[]};
      const storyPath='/crack-api/stories/'+C,main='d'.repeat(24);
      const set=GM_setValue;
      window.GM_setValue=(key,value)=>{
        if(key.startsWith('wish-local-'))mock.localWrites.push(key);
        return set(key,value);
      };
      document.querySelector('#compose textarea').value=draft;
      window.WebSocket=class extends EventTarget {
        static OPEN=1;
        readyState=1;
        send(frame){
          mock.events.push('send');
          mock.sent.push({frame,content:carrier.content});
        }
      };
      const serve=async (method,url,data,headers)=>{
        const u=new URL(url,location.href);
        let status=200,result={items:[],chats:[],messages:[],hasNext:false};
        const allowed=['crack-api.wrtn.ai','contents-api.wrtn.ai'].includes(u.hostname);
        const route=allowed&&u.pathname.split('/'+R+'/messages')[1];
        const msg=route&&messages.find(m=>route==='/'+m._id);
        if(method==='GET'&&allowed&&u.pathname==='/crack-gen/v3/chats/'+R+'/summaries'){
          const second=headers?.Authorization==='Bearer another-offline-session';
          mock.reads.push({armed:!!window.rp?.state.currentRoom?.pending,type:u.searchParams.get('type'),second});
          const card={_id:'f'.repeat(24),chatId:R,type:'longTerm',title:'등대',summary:light};
          result={chatId:R,summaries:mode==='empty'||second?[]:[card],hasNext:false,nextCursor:null};
          // A failed optional read must leave the wiki, carrier and send available.
          if(story)status=503;
        }else if(method==='GET'&&allowed&&story&&u.pathname===storyPath){
          mock.wiki.push('story');
          result={_id:C,wiki:{available:true,mainDocumentId:main,hasContent:true}};
        }else if(method==='GET'&&allowed&&story&&u.pathname===storyPath+'/wiki'){
          mock.wiki.push('wiki');
          result={story:{storyId:C},mainDocument:{documentId:main},
            document:{isMain:true,documentId:main,title:'등대',content:wiki+'<spoiler>누출</spoiler>'}};
        }else if(method==='GET'&&route===''){
          mock.events.push('list');
          result={messages,hasNext:false,nextCursor:null};
        }else if(method==='GET'&&msg){
          mock.events.push('detail');
          result=msg;
        }else if(method==='PATCH'&&msg===carrier){
          const raw=data instanceof Blob?new TextDecoder('utf-16le').decode(await data.arrayBuffer()):data;
          const {message}=JSON.parse(raw);
          if(['413','500'].includes(mode)&&message.includes(light))status=Number(mode);
          else carrier.content=message;
          mock.events.push({status,message});
          result=carrier;
        }else if(method==='GET'&&['api.frankfurter.app','open.er-api.com','api.exchangerate-api.com'].includes(u.hostname)){
          return {status,responseText:JSON.stringify({rates:{KRW:1300}})};
        }else if(method!=='GET'||!allowed||/\/(summaries|wiki|messages|stories)\b/.test(u.pathname)){
          mock.unexpected.push([method,u.hostname,u.pathname]);
          status=400;
        }
        return {status,responseText:JSON.stringify({result:status===200?'SUCCESS':'ERROR',data:result})};
      };
      window.fetch=async(url,opts={})=>{
        const {status,responseText}=await serve(opts.method||'GET',url,opts.body,opts.headers);
        return new Response(responseText,{status,headers:{'Content-Type':'application/json'}});
      };
      GM.xmlHttpRequest=window.GM_xmlhttpRequest=opts=>{
        serve(opts.method,opts.url,opts.data,opts.headers).then(opts.onload,opts.onerror);
        return {abort(){}};
      };
    },{C,R,fresh,story,mode,greeting,light,wiki,draft});
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);',
      '$& window.autoSend={L:WishLocal,armInjection,restorePending,WishNewChatInjection,sharedPendingSends,close:()=>WUI.close()};'));
    await p.waitForFunction(()=>rp.state.routeReady);
    const before=await p.evaluate(async({mode,fresh,base})=>{
      const {L,armInjection,WishNewChatInjection,close}=autoSend;
      close();
      const room=rp.state.currentRoom;
      // Join the automatic decision already triggered by opening this room.
      await WishNewChatInjection.start(room);
      if(mode==='disabled'){
        const sc=await L.scope(room);
        // A saved 0.5.137 choice, with no new auto-preparation settings.
        GM_setValue(sc.key+':cards',JSON.stringify({enabled:false,autoSave:false,autoQuotes:false,
          length:0,budget:700,cards:[],versions:[],revision:'saved-off'}));
        mock.localWrites.length=0;
      }
      if(!fresh&&mode!=='unarmed'){
        Object.assign(room.slots.find(s=>s.group==='extra'),{enabled:true,content:base});
        await armInjection(room);
      }
      await new Promise(resolve=>setTimeout(resolve,1400));
      const {pending}=room;
      return {reads:mock.reads,wiki:mock.wiki,content:mock.carrier.content,auto:room.newChatAutoInjection,
        waiting:pending?.awaitingItems,plan:pending?.items.map(i=>i.slotId),sent:mock.sent};
    },{mode,fresh,base});
    if(mode==='fresh'){
      await p.evaluate(()=>document.dispatchEvent(new CustomEvent('wish-rp-manager:open')));
      await p.locator('[data-act="localRP"]').first().click({timeout:4500});
      const pop=p.locator('#wish-local-rp');
      await pop.getByText('자동 · 장기기억 1건',{exact:true}).waitFor({timeout:4500});
      assert.equal(await pop.getByLabel('이 방에서만 보충 자료 전달').isChecked(),true);
      if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/auto-home.png',scale:'css'});
      await pop.getByRole('button',{name:'선별 확인'}).click();
      await pop.locator('textarea').fill('등대로 가자.');
      await pop.getByRole('button',{name:'관련 기억 찾기'}).click();
      assert((await pop.locator('.snippet').innerText()).includes(light));
      await pop.getByRole('button',{name:'닫기'}).click();
      await p.evaluate(()=>autoSend.close());
    }
    assert.deepEqual(before.sent,[],mode+' must never dispatch on its own');
    if(fresh){
      assert.equal(before.auto,'started',mode);
      assert.equal(before.waiting,true,mode);
      assert.deepEqual(before.plan,[],mode);
      assert.equal(before.content,greeting,mode);
    }else if(mode!=='unarmed'){
      assert.deepEqual(before.plan,['extra-default'],mode);
      assert(before.content.startsWith(greeting+'\n')&&before.content.includes(base)&&!before.content.includes(light)&&!before.content.includes(wiki));
    }
    const r=await p.evaluate(async({mode,story,R})=>{
      const {restorePending,sharedPendingSends}=autoSend;
      const room=rp.state.currentRoom;
      if(mode==='stopped')await restorePending(room,'manual');
      if(mode==='account')document.cookie='access_token=another-offline-session; path=/';
      mock.events.length=0;
      const payload={chatId:R,message:mode==='unrelated'?'공원으로 가자.':'등대로 가자.'};
      const frame=(story?'42/v3/chats,5':'42/character-chats,5')+JSON.stringify(['send',payload]);
      new WebSocket().send(frame);
      await sharedPendingSends().get(R);
      const pending=room.pending;
      return {frame,content:mock.carrier.content,events:mock.events,sent:mock.sent,unexpected:mock.unexpected,
        localWrites:mock.localWrites,reads:mock.reads,wiki:mock.wiki,armed:!!pending,verified:pending?.verified,
        plan:pending?.items.map(i=>i.slotId),local:pending?.localWish?.items.length||0,error:pending?.lastSyncError,
        draft:document.querySelector('#compose textarea').value};
    },{mode,story,R});
    assert.deepEqual(p.errors,[],mode);
    assert.deepEqual(r.unexpected,[],mode);
    assert.deepEqual(r.localWrites,[],mode+' must not save temporary cards or conversation history');
    assert.equal(r.draft,draft,mode);
    const noRead=['disabled','unarmed'].includes(mode);
    const first={armed:true,type:'longTerm',second:false};
    assert.deepEqual(before.reads,noRead?[]:[first],mode+' preparation before send');
    assert.deepEqual(before.wiki,story?['story','wiki']:[],mode);
    if(mode==='account'&&r.reads.length>1)assert.deepEqual(r.reads,[first,{...first,second:true}],mode);
    else assert.deepEqual(r.reads,before.reads,mode+' must not fetch more memories during send');
    assert.deepEqual(r.wiki,before.wiki,mode+' must not fetch wiki pages during send');
    assert.deepEqual(r.sent,[{frame:r.frame,content:r.content}],mode+' must dispatch the original frame once');
    const patches=r.events.filter(e=>e.status);
    if(mode==='unarmed'||mode==='stopped'){
      assert.equal(r.armed,false,mode);
      assert.equal(r.content,greeting,mode);
      assert.deepEqual(patches,[],mode);
    }else{
      assert.equal(r.armed,true,mode);
      assert.deepEqual(r.plan,before.plan,mode+' must preserve the saved plan');
      if(mode==='base'||mode==='fresh'||story){
        assert.equal(patches.length,1,mode+' '+JSON.stringify({events:r.events,error:r.error}));
        assert.deepEqual(patches[0],{status:200,message:r.content},mode);
        assert.equal(r.events[r.events.lastIndexOf(patches[0])+1],'detail',mode+' read-back');
        assert.deepEqual(r.events.slice(-2),['list','send'],mode+' verify before dispatch');
        assert.equal(r.verified,true,mode);
        assert.equal(r.local,1,mode);
        assert.equal(r.content.includes(base),!fresh,mode);
        assert(r.content.startsWith(greeting+'\n'),mode);
        if(story)assert(!r.content.includes(light)&&!r.content.includes('누출'));
        for(const part of [story?wiki:light,'RP_CONTEXT_MANAGER_START','RP_CONTEXT_MANAGER_END'])
          assert.equal(r.content.split(part).length,2,mode+' single '+part);
      }else{
        assert.equal(r.content,before.content,mode+' must preserve the original carrier');
        assert.equal(r.local,0,mode);
        if(['413','500'].includes(mode)){
          assert(patches.some(e=>e.status===Number(mode)&&e.message.includes(light)),mode+' must exercise the failure');
          assert(patches.every(e=>e.message===greeting||e.message.includes(light)),mode+' no empty context block');
        }else if(fresh)assert.deepEqual(patches,[],mode);
        else assert(patches.every(e=>e.message===before.content),mode);
      }
    }
  }finally{await p.close();}
}
test('Wish automatic memory and socket send',{concurrency:2},async t=>{
  const b=await browser();
  t.after(()=>b.close());
  const cases=['base','fresh','413','500','disabled','stopped','unarmed','empty','unrelated','story','account'];
  await Promise.all(cases.map(mode=>t.test(mode,()=>check(b,mode))));
});
