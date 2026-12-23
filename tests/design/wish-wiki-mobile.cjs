'use strict';
// Offline story, working page reader and independently failing mobile bridge.
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function exercise(b){
  const p=await page(b,{path:'/stories/'+C+'/episodes/'+R});
  try{
    await p.context().setOffline(true);
    await run(p,'rp',undefined,src=>src.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.wikiLocal=WishLocal;'));
    await p.waitForFunction(()=>rp.state.routeReady);
    const cases=await p.evaluate(async({C,R})=>{
      const L=wikiLocal,room=rp.state.currentRoom,sc=await L.scope(room),cfg=L.load(sc);
      const main='f'.repeat(24),child='e'.repeat(24),root='/crack-api/stories/'+C;
      const routes=new Map([[root,'story'],[root+'/wiki','main'],['/crack-api/wiki/documents/'+child,'child']]);
      const results={};
      room.pending={awaitingItems:true,items:[]};
      for(const mode of ['bridgeDown','pageDown','child404','changed','main404','login','denied','limited']){
        L.drop(sc);
        const reads=[];
        let revision=0;
        function serve(url,channel){
          const u=new URL(url),kind=routes.get(u.pathname);
          if(u.pathname.endsWith('/summaries')){
            const n=Number(u.searchParams.get('cursor'))||0;
            const summaries=Array.from({length:n===2?8:20},(_,i)=>({
              _id:String(n*20+i+1),type:'longTerm',chatId:R,title:'항구',text:'기록 '+(n*20+i+1)
            }));
            return {status:200,data:{summaries,hasNext:n<2,nextCursor:n<2?String(n+1):null}};
          }
          if(!kind)return {status:200,data:{messages:[],items:[],chats:[],hasNext:false}};
          reads.push(channel+':'+kind);
          if(kind==='story'){
            if(mode==='login')return {status:401};
            if(mode==='limited')return {status:429};
            return {status:200,data:{_id:C,snapshotId:mode==='changed'?String(++revision):'1',
              wiki:{available:true,mainDocumentId:main,hasContent:true}}};
          }
          const primary=kind==='main';
          if(primary&&mode==='main404'||!primary&&['child404','changed'].includes(mode))return {status:404};
          if(!primary&&mode==='denied')return {status:403};
          return {status:200,data:{story:{storyId:C},mainDocument:{documentId:main},
            document:{documentId:primary?main:child,isMain:primary,title:'항구',
              content:primary?'북문 [다른 글](/wiki/'+child+')':'어선이 들어온다.'}}};
        }
        const encode=({status,data})=>JSON.stringify({result:status===200?'SUCCESS':'ERROR',data});
        window.fetch=async url=>{
          const reply=serve(url,'page');
          if(mode==='pageDown'&&routes.has(new URL(url).pathname))throw TypeError('offline');
          return new Response(encode(reply),{status:reply.status});
        };
        window.GM_xmlhttpRequest=opts=>{
          const reply=serve(opts.url,'GM');
          queueMicrotask(()=>mode==='bridgeDown'?opts.onerror({status:0}):
            opts.onload({status:reply.status,responseText:encode(reply)}));
          return {abort(){}};
        };
        await Promise.all([L.prefetch(room),L.prefetch(room)]);
        await L.prefetch(room);
        const cards=L.automaticCards(sc,cfg);
        results[mode]={reads,line:L.autoLine(sc,cfg),wiki:cards.filter(c=>c.source==='wiki').map(c=>c.text),
          memories:cards.filter(c=>c.source==='memory').length};
      }
      return results;
    },{C,R});
    const full=['page:story','page:main','page:child','page:story'];
    for(const [mode,x] of Object.entries(cases)){
      assert.equal(x.memories,48,mode+' preserves all room memories');
      const count=['bridgeDown','pageDown'].includes(mode)?2:mode==='child404'?1:0;
      assert.equal(x.wiki.length,count,mode+' wiki cards, reads '+x.reads);
      if(count)assert.match(x.wiki[0],/북문/);
      const labels={login:'로그인 확인',denied:'접근 제한',main404:'문서 없음',limited:'요청 제한',changed:'조회 보류'};
      assert.ok(x.line.includes('공개 위키 '+(labels[mode]||count+'건')),x.line);
      const expected=mode==='pageDown'?full.flatMap(r=>[r,r.replace('page:','GM:')]):
        ['login','limited'].includes(mode)?full.slice(0,1):mode==='main404'?full.slice(0,2):
        mode==='denied'?full.slice(0,3):full;
      assert.deepEqual(x.reads,expected,mode+' only transport failures fall back to GM');
    }
    assert.deepEqual(p.errors,[]);
    console.log('Offline mobile wiki OK',Object.keys(cases).length,'cases');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await exercise(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
