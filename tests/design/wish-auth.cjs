'use strict';
// All cookies, HTTP responses and rooms are synthetic. Only the offline fixture
// sees these private functions. Neither the page nor GM can reach a real site.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {browser,page,run}=require('./fixture.cjs');

test('Wish session recovery and permission boundaries',async t=>{
  const b=await browser();
  try{
    const p=await page(b);
    await p.context().setOffline(true);
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);',
      '$& window.authTest={apiRequest,fetchMessage,readCarrierSource,patchMessage,sendCarrierPatch};'));
    await p.waitForFunction(()=>rp.state.routeReady&&!rp.state.recovering);
    const checks=await p.evaluate(async()=>{
      const {apiRequest,fetchMessage,readCarrierSource,patchMessage,sendCarrierPatch}=authTest;
      // Keep the measured room separate from the fixture's automatic room reads.
      const room='a'.repeat(24),id='b'.repeat(24);
      const base='https://crack-api.wrtn.ai/crack-gen/v3/chats/'+room;
      const url=base+'/messages/'+id;
      const events=[],checks=[];
      const cookie=value=>{document.cookie='access_token='+value+'; path=/';};
      const now=Math.floor(Date.now()/1000);
      const jwt=exp=>'fixture.'+btoa(JSON.stringify({exp,sub:'offline-user'})).replace(/=+$/,'')+'.test';
      const expired=jwt(now-3600),fresh=jwt(now+3600);
      const response=status=>({status,responseText:JSON.stringify({
        result:status===200?'SUCCESS':'ERROR',data:{messages:[],items:[],chats:[],hasNext:false}
      })});
      let serve=()=>response(200);
      const request=async(channel,path,method,headers)=>{
        if(!String(path).includes('/'+room))return response(200);
        const token=headers.Authorization==='Bearer '+expired?'expired':
          headers.Authorization==='Bearer '+fresh?'fresh':'other';
        const encoding=/utf-16le/i.test(headers['Content-Type'])?'utf16':'utf8';
        events.push([channel,method,token,encoding].join('/'));
        return serve(channel);
      };
      window.fetch=async(path,opts)=>{
        const result=await request('page',path,opts.method,opts.headers);
        return new Response(result.responseText,{status:result.status});
      };
      GM.xmlHttpRequest=window.GM_xmlhttpRequest=opts=>{
        request('GM',opts.url,opts.method,opts.headers).then(opts.onload,opts.onerror);
        return {abort(){}};
      };
      const outcome=promise=>promise.then(()=>true,()=>false);
      const get=()=>outcome(apiRequest('GET',url));
      const check=(label,ok,want,expected)=>{
        checks.push({label,actual:[ok,events.splice(0)],expected:[want,expected]});
      };
      const read='page/GET/fresh/utf8';

      // During a reload the page can still have a stale cookie. Whether the
      // bounded read waits or defers, only a fresh cookie may reach transport.
      cookie(expired);
      const pending=get();
      await new Promise(resolve=>setTimeout(resolve,50));
      cookie(fresh);
      const ok=await pending;
      checks.push({label:'expired session never reaches transport',
        actual:events.splice(0),expected:ok?[read]:[]});
      check('site renewal enables the next read',await get(),true,[read]);

      // A denial on any one of these operations is terminal for that operation.
      serve=()=>response(403);
      check('403 on detail does not trigger a list read',await outcome(fetchMessage(room,id)),false,[read]);
      check('403 on source does not trigger a list read',await outcome(readCarrierSource(room,id)),false,[read]);
      check('403 on PATCH does not try another route',await outcome(patchMessage(room,id,'test')),false,['GM/PATCH/fresh/utf8']);
      check('403 on UTF-16 PATCH does not retry in UTF-8',
        await outcome(sendCarrierPatch(url,'한글'.repeat(50))),false,['GM/PATCH/fresh/utf16']);

      // A delayed 200 from an older request must not clear a newer 401 hold.
      const start=Promise.withResolvers(),answer=Promise.withResolvers();
      serve=()=>{start.resolve();return answer.promise;};
      const slow=get();
      await Promise.race([start.promise,slow.then(()=>{throw Error('The first synthetic read never started');})]);
      serve=()=>response(401);
      check('401 is not replayed',await get(),false,[read,read]);
      answer.resolve(response(200));await slow;
      serve=()=>response(200);
      check('old success cannot release a newer 401 hold',await get(),false,[]);
      cookie('offline-renewed');
      check('changed cookie releases the hold',await get(),true,['page/GET/other/utf8']);

      // Ordinary offline fallback remains available. If the session changes
      // during that same failure, the old operation cannot use either session.
      const pageDown=channel=>{
        if(channel==='page')throw TypeError('offline fixture');
        return response(200);
      };
      serve=pageDown;
      check('unchanged login permits a transport fallback',await get(),true,
        ['page/GET/other/utf8','GM/GET/other/utf8']);
      serve=channel=>{if(channel==='page')cookie(fresh);return pageDown(channel);};
      check('session changed before GM fallback',await get(),false,['page/GET/other/utf8']);
      serve=()=>response(200);
      check('later request uses the current session',await get(),true,[read]);
      return checks;
    });
    for(const {label,actual,expected} of checks)await t.test(label,()=>assert.deepEqual(actual,expected));
    assert.deepEqual(p.errors,[]);
  }finally{await b.close();}
});
