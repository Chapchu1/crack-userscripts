// Passive startup, genuine socket interception and server verification. The manager stays closed.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {browser,page,read,C,R}=require('./fixture.cjs');

const other='3'.repeat(24),greeting='첫 장면',draft='아직 보내지 않은 초안';
const memory='금요일 저녁의 약속',wiki='해가 지면 붉은 불을 켠다.',later='해변에 남겨 둔 두 자루의 우산';
const foreign='옆방의 선물',secret='가려진 내용';
const path=(story,id)=>story?'/stories/'+C+'/episodes/'+id:'/characters/'+C+'/chats/'+id;
const namespace=story=>story?'42/v3/chats,':'42/character-chats,';

async function setup(p,mode,story){
  await p.context().setOffline(true);
  await p.evaluate(({mode,story,C,R,other,greeting,draft,memory,wiki,later,foreign,secret,ns})=>{
    const row=(chatId,id,role,content)=>({_id:id.repeat(24),chatId,role,content});
    const rooms={
      [R]:[row(R,'a','assistant',greeting)],
      [other]:[row(other,'e','assistant',greeting)]
    };
    if(mode==='existing')rooms[R].unshift(row(R,'c','assistant','바람이 불어왔다.'),row(R,'b','user','길을 걸었다.'));
    if(mode==='off')localStorage.setItem('wish-suite-auto-start-new-chats','0');
    const mock=window.mock={sent:[],writes:[],reads:[],events:[],unexpected:[],completed:[],opened:0};
    document.addEventListener('wish-rp-manager:open',()=>mock.opened++);
    window.addEventListener('wish:assistant-completed',e=>mock.completed.push(e.detail.messageId));
    const save=GM_setValue;
    window.GM_setValue=(key,value)=>{
      if(key.startsWith('wish-local-'))mock.writes.push(key);
      return save(key,value);
    };
    document.querySelector('#compose textarea').value=draft;
    window.WebSocket=class extends EventTarget {
      static OPEN=1;
      readyState=1;
      send(frame){
        const messages=rooms[location.pathname.split('/').at(-1)];
        mock.sent.push({frame,carrier:messages.at(-1).content,latest:messages[0].content});
        mock.events.push('send');
      }
    };
    mock.reply=()=>{
      const latest=row(R,'c','assistant','바람이 불어왔다.');
      rooms[R].unshift(latest,row(R,'b','user','등대로 가자.'));
      mock.socket.dispatchEvent(new MessageEvent('message',{data:ns+JSON.stringify(['characterMessageGenerated',{result:'SUCCESS',data:latest}])}));
    };
    const base='/crack-api/stories/'+C,main='d'.repeat(24);
    const serve=async(method,url,data)=>{
      const u=new URL(url,location.href);
      const allowed=['crack-api.wrtn.ai','contents-api.wrtn.ai'].includes(u.hostname);
      const id=allowed&&u.pathname.split('/').find(key=>Object.hasOwn(rooms,key));
      const messages=rooms[id],tail=id&&u.pathname.split('/'+id)[1];
      const message=messages?.find(m=>tail==='/messages/'+m._id);
      let status=200,result={};
      if(method==='GET'&&allowed&&u.pathname==='/crack-gen/v3/chats/'+id+'/summaries'&&u.searchParams.get('type')==='longTerm'){
        mock.reads.push('memory-'+id);
        if((mode==='switch'||mode==='slow')&&id===R)await new Promise(resolve=>mock.release=resolve);
        if(mode==='memory-error'||mode==='both-error')status=503;
        const card=(chatId,title,summary,n)=>({_id:n.repeat(24),chatId,type:'longTerm',title,summary});
        result={chatId:id,summaries:[card(id,'등대',id===R?memory:foreign,'1'),card(id,'별빛',later,'2')],hasNext:false,nextCursor:null};
        if(mode==='foreign')result.summaries=[card(other,'등대',foreign,'3')];
      }else if(method==='GET'&&allowed&&story&&u.pathname===base){
        mock.reads.push('story');
        result={_id:C,wiki:{available:true,mainDocumentId:main,hasContent:true}};
      }else if(method==='GET'&&allowed&&story&&u.pathname===base+'/wiki'){
        mock.reads.push('wiki');
        result={story:{storyId:C},mainDocument:{documentId:main},
          document:{isMain:true,documentId:main,title:'등대',content:wiki+'<spoiler>'+secret+'</spoiler>'}};
        if(mode==='wiki-error'||mode==='both-error')status=503;
      }else if(method==='GET'&&tail===''){
        result={_id:id,[story?'story':'character']:{_id:C,name:'연습'}};
      }else if(method==='GET'&&tail==='/messages'&&!u.searchParams.has('cursor')){
        mock.events.push('list');
        result={messages,hasNext:false,nextCursor:null};
      }else if(method==='GET'&&message){
        mock.events.push('detail');
        result=message;
      }else if(method==='PATCH'&&message&&message===messages.at(-1)&&id===location.pathname.split('/').at(-1)){
        const raw=data instanceof Blob?new TextDecoder('utf-16le').decode(await data.arrayBuffer()):data;
        message.content=JSON.parse(raw).message;
        mock.events.push('patch');
        result=message;
      }else if(method==='PATCH'&&mode==='character'&&location.pathname==='/'&&id===R&&message===messages.at(-1)
          &&message.content.startsWith(greeting+'\n\n<!--RP_CONTEXT_MANAGER_START')&&mock.completed.includes('c'.repeat(24))){
        // A verified original may be restored as the manager detaches. Neither a new injection nor a second cleanup is allowed.
        const raw=data instanceof Blob?new TextDecoder('utf-16le').decode(await data.arrayBuffer()):data;
        if(JSON.parse(raw).message!==greeting||mock.sent.length!==1||mock.events.includes('restore'))mock.unexpected.push('invalid restore');
        mock.events.push('restore');
        message.content=JSON.parse(raw).message;
        result=message;
      }else if(method==='GET'&&['api.frankfurter.app','open.er-api.com','api.exchangerate-api.com'].includes(u.hostname)){
        return {status,responseText:JSON.stringify({rates:{KRW:1300}})};
      }else{
        mock.unexpected.push([method,u.hostname,u.pathname]);
        status=400;
      }
      return {status,responseText:JSON.stringify({result:status===200?'SUCCESS':'ERROR',data:result})};
    };
    window.fetch=async(url,o={})=>{
      const {status,responseText}=await serve(o.method||'GET',url,o.body);
      return new Response(responseText,{status,headers:{'Content-Type':'application/json'}});
    };
    GM.xmlHttpRequest=window.GM_xmlhttpRequest=o=>{
      serve(o.method,o.url,o.data).then(o.onload,o.onerror);
      return {abort(){}};
    };
  },{mode,story,C,R,other,greeting,draft,memory,wiki,later,foreign,secret,ns:namespace(story)});
  // fixture.run opens the manager. Install exactly its dependencies and expose read-only observations instead.
  await p.addScriptTag({path:require.resolve('dexie')});
  await p.addScriptTag({content:read('rp').replace('WUI=createWishUI(WUI_ADAPTER);',`$&
    window.observePlay=async()=>{
      const r=state.currentRoom;
      const info={ready:state.routeReady,id:r?.apiChatId,armed:!!r?.pending,decision:r?.newChatAutoInjection,open:WUI.isOpen()};
      if(r?.pending)try{
        const sc=await WishLocal.scope(r);
        info.recent=WishLocal.recent(sc).map(row=>row.text);
        info.count=WishLocal.automaticCards(sc,WishLocal.load(sc)).length;
      }catch{}
      return info;
    };`)});
}

async function ready(p,id,decision,count){
  const deadline=Date.now()+15000;
  let x;
  do{
    x=await p.evaluate(()=>window.observePlay?.());
    if(x?.ready&&x.id===id&&x.decision===decision&&x.count===count)break;
    if(Date.now()>=deadline)assert.fail('Room not ready '+JSON.stringify({id,decision,count,observed:x}));
    await p.waitForTimeout(75);
  }while(true);
  assert.equal(x.armed,decision==='started');
  assert.equal(x.open,false);
}

async function send(p,story,id,turn,expected){
  const frame=namespace(story)+(4+turn)+JSON.stringify(['send',{chatId:id,message:turn===1?'등대로 가자.':'별빛을 찾아보자.'}]);
  const before=await p.evaluate(()=>({reads:mock.reads,sent:mock.sent.length,offset:mock.events.length}));
  assert.equal(before.sent,turn-1,'no unsolicited sends');
  await p.evaluate(frame=>(mock.socket??=new WebSocket()).send(frame),frame);
  await p.waitForFunction(turn=>mock.sent.length>=turn,turn);
  const result=await p.evaluate(offset=>({sent:mock.sent,events:mock.events.slice(offset),reads:mock.reads}),before.offset);
  assert.equal(result.sent.length,turn);
  const {frame:actual,carrier,latest}=result.sent.at(-1);
  assert.equal(actual,frame,'only the original frame');
  if(turn===2)assert.equal(latest,'바람이 불어왔다.','latest reply left untouched');
  assert.deepEqual(result.reads,before.reads,'optional reads reused');
  if(expected.length){
    assert.ok(carrier.startsWith(greeting+'\n'));
    // A post-send recovery read may finish before Playwright polls the page.
    // It must not change the last four events up to and including dispatch.
    const sent=result.events.indexOf('send');
    assert.deepEqual(result.events.slice(0,sent+1).slice(-4),['patch','detail','list','send']);
    assert.ok(result.events.slice(sent+1).every(event=>event==='list'||event==='detail'));
  }else{
    assert.equal(carrier,greeting);
    assert.ok(!result.events.includes('patch'));
  }
  for(const value of [memory,wiki,foreign,later,secret,'RP_CONTEXT_MANAGER_START','RP_CONTEXT_MANAGER_END']){
    const include=value.startsWith('RP_')?!!expected.length:expected.includes(value);
    assert.equal(carrier.split(value).length-1,Number(include),value);
  }
}

async function check(b,mode){
  const story=['story','slow','memory-error','wiki-error','both-error'].includes(mode);
  const p=await page(b,{path:path(story,R)+(mode==='branch'?'?forkId=another':'')});
  p.setDefaultTimeout(15000);
  try{
    await setup(p,mode,story);
    const disabled=['existing','off'].includes(mode);
    const blocked=disabled||mode==='branch',changing=mode==='switch';
    const hasMemory=!blocked&&!['memory-error','both-error','foreign','slow'].includes(mode);
    const hasWiki=story&&!['wiki-error','both-error'].includes(mode);
    const count=disabled?undefined:Number(hasWiki)+(hasMemory&&!changing?2:0);
    await ready(p,R,disabled?mode:'started',count);
    const reads=blocked?[]:['memory-'+R,...(story?['story','wiki']:[])];
    await p.waitForFunction(n=>mock.reads.length>=n,reads.length);
    assert.deepEqual((await p.evaluate(()=>mock.reads)).sort(),reads.sort());
    assert.equal(await p.evaluate(()=>mock.events.includes('patch')),false);
    if(changing){
      await p.evaluate(url=>history.pushState(null,'',url),path(false,other));
      await ready(p,other,'started',2);
      await p.evaluate(()=>mock.release());
      await send(p,false,other,1,[foreign]);
    }else{
      await send(p,story,R,1,[...(hasMemory?[memory]:[]),...(hasWiki?[wiki]:[])]);
    }
    if(mode==='slow')await p.evaluate(()=>mock.release());
    const continued=['story','character'].includes(mode);
    if(continued){
      await p.evaluate(()=>mock.reply());
      await p.waitForFunction(()=>mock.completed.includes('c'.repeat(24)));
      const deadline=Date.now()+8500;
      let items;
      do{
        await p.waitForTimeout(125);
        items=(await p.evaluate(()=>observePlay())).recent;
      }while(items?.at(-1)!=='바람이 불어왔다.'&&Date.now()<deadline);
      assert.deepEqual(items,[greeting,'등대로 가자.','바람이 불어왔다.']);
      if(mode==='character'){
        // Returning through the SPA restores the persisted active decision despite existing USER history.
        await p.evaluate(()=>history.pushState(null,'','/'));
        await ready(p,undefined,undefined,undefined);
        await p.evaluate(url=>history.pushState(null,'',url),path(false,R));
        await ready(p,R,'started',2);
      }
      await send(p,story,R,2,[later]);
    }
    const final=await p.evaluate(async()=>({sent:mock.sent.length,opened:mock.opened,open:(await observePlay()).open,
      writes:mock.writes,unexpected:mock.unexpected,draft:document.querySelector('#compose textarea').value}));
    assert.deepEqual(final,{sent:continued?2:1,opened:0,open:false,writes:[],unexpected:[],draft});
    assert.deepEqual(p.errors,[]);
  }finally{await p.close();}
}

test('Wish play without opening the manager',{concurrency:2},async t=>{
  const b=await browser();
  t.after(()=>b.close());
  const modes=['slow','character','story','existing','off','branch','foreign','switch','memory-error','wiki-error','both-error'];
  await Promise.all(modes.map(mode=>t.test(mode,()=>check(b,mode))));
});
