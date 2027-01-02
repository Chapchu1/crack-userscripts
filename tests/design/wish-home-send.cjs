// Real intercepted first sends with only the offline Wish Play server and socket.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {browser,page,R}=require('./fixture.cjs');

// Reuse the closed-manager setup without registering the rest of the play matrix.
const play=fs.readFileSync(require.resolve('./wish-play.cjs'),'utf8');
const end=play.indexOf('async function send(');
assert.ok(end>0,'Wish Play fixture boundary');
const {setup,ready,path,namespace}=vm.runInNewContext(
  play.slice(0,end)
    .replace('mock.reply=()=>{','mock.carrier=()=>rooms[R].at(-1).content; $&')
    // The open manager also reads the room list.
    .replace("if(method==='GET'&&allowed&&u.pathname==='/crack-gen/v3/chats/'+id",
      "if(mock.opened&&method==='GET'&&allowed&&u.pathname==='/crack-gen/v3/chats'){result={chats:[],hasNext:false};}else $&")
    .replace('window.observePlay=async()=>',`
      window.homeRoom=()=>state.currentRoom;
      window.homeSaved=async()=>(await getAllRooms()).find(r=>r.chatId===state.currentRoom.chatId);
      window.homePreview=()=>v2CurrentItems(state.currentRoom).filter(i=>i.group==='extra').map(i=>i.content);
      $&`)+
  '\n({setup,ready,path,namespace})',{require});

test('Passively send one residence table from character and manual sources',async t=>{
  const b=await browser();
  t.after(()=>b.close());
  for(const story of [true,false])await t.test(story?'story':'character',async()=>{
    const p=await page(b,{path:path(story,R)});
    p.setDefaultTimeout(15000);
    try{
      await setup(p,story?'story':'character',story);
      await ready(p,R,'started',story?3:2);
      const frame=namespace(story)+'5'+JSON.stringify(['send',{chatId:R,message:'서린과 지후가 각자 집에 돌아갔다.'}]);
      await p.evaluate(frame=>{
        const r=homeRoom();
        r.slots.push({group:'character',id:'home-s',title:'서린',enabled:true,content:'거주지: 서해오피스텔'});
        (r.wishSuite??={}).residences=[{name:'지후',place:'푸른채',timeline:'기본 시간선'}];
        mock.socket=new WebSocket();
        mock.socket.send(frame);
      },frame);
      await p.waitForFunction(()=>mock.sent.length);
      const result=await p.evaluate(async()=>({sent:mock.sent,opened:mock.opened,open:(await observePlay()).open,
        events:mock.events.slice(-4),unexpected:mock.unexpected}));
      assert.deepEqual(result.sent.map(s=>s.frame),[frame]);
      assert.deepEqual([result.opened,result.open,result.unexpected],[0,false,[]]);
      assert.deepEqual(p.errors,[]);
      const {carrier}=result.sent[0];
      for(const entry of ['서린 → 서해오피스텔','지후 → 푸른채','RP_CONTEXT_MANAGER_START','RP_CONTEXT_MANAGER_END'])
        assert.equal(carrier.split(entry).length-1,1,entry+' in '+carrier.split('\n').filter(line=>/서린|지후|서해오피스텔|푸른채|→/.test(line)).join(' | '));
      assert.deepEqual(result.events,['patch','detail','list','send']);
    }finally{await p.close();}
  });
});

test('Archive a new rule disabled in the default preset and send it according to room policy',{concurrency:2},async t=>{
  const b=await browser();
  t.after(()=>b.close());
  const key='WISH_RP_default_extra_preset_v1',old='현재 시제로 서술한다.',added='서린의 시점만 사용한다.';
  const preset=JSON.stringify({items:[{id:'preset-rule0001',title:'시제',content:old,enabled:true,retentionTurns:0}]});
  await Promise.all(['story','character','group off'].map(mode=>t.test(mode,async()=>{
    const story=mode!=='character',enabled=mode!=='group off';
    const p=await page(b,{path:path(story,R)});
    p.setDefaultTimeout(15000);
    try{
      await p.evaluate(({key,preset})=>localStorage.setItem(key,preset),{key,preset});
      await setup(p,story?'story':'character',story);
      await ready(p,R,'started',story?3:2);
      await p.waitForFunction(old=>homeRoom().pending?.verified&&mock.carrier().includes(old),old);
      await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
      await p.locator('.m3-bottomnav [data-arg=memory]').tap();
      await p.locator('[data-act=memoryGroup][data-arg=rules]').tap();
      if(!enabled){
        await p.locator('[data-arg="pol.extra"]').tap();
        await p.waitForFunction(old=>homeRoom().injectionPolicy.extraEvery===0&&!mock.carrier().includes(old),old);
      }
      await p.locator('[data-act=xNew]').tap();
      await p.locator('.m3-sheet input[data-bind$=".title"]').fill('시점');
      await p.locator('[data-rule-editor-content]').fill(added);
      await p.locator('[data-act=eSave]').tap();
      await p.locator('.m3-dialog').waitFor({state:'hidden'});
      const before=await p.evaluate(async key=>{
        const saved=await homeSaved();
        return {rules:saved.slots.filter(s=>s.group==='extra').map(s=>[s.title,s.content,s.enabled]),
          policy:saved.injectionPolicy.extraEvery,preset:localStorage.getItem(key),preview:homePreview(),
          verified:homeRoom().pending?.verified,carrier:mock.carrier(),sent:mock.sent.length};
      },key);
      const frame=namespace(story)+'5'+JSON.stringify(['send',{chatId:R,message:'어서 와.'}]);
      await p.evaluate(frame=>{
        mock.events.length=0;
        new WebSocket().send(frame);
      },frame);
      await p.waitForFunction(()=>mock.sent.length);
      const result=await p.evaluate(()=>({sent:mock.sent,events:mock.events,unexpected:mock.unexpected}));
      assert.deepEqual(p.errors,[]);
      assert.deepEqual(result.unexpected,[]);
      assert.equal(before.sent,0);
      assert.deepEqual(result.sent.map(s=>s.frame),[frame]);
      const archived=JSON.parse(before.preset);
      assert.deepEqual(archived.items.map(i=>[i.title,i.content,i.enabled]),[['시제',old,true],['시점',added,false]]);
      assert.deepEqual(archived.items[0],JSON.parse(preset).items[0]);
      assert.deepEqual(archived.groups.find(g=>g.id===archived.defaultGroupId).items,archived.items);
      assert.equal(before.policy,Number(enabled));
      for(const text of [old,added]){
        assert.equal(result.sent[0].carrier.split(text).length-1,Number(enabled),'dispatch · '+text);
        assert.equal(before.carrier.split(text).length-1,Number(enabled),'saved carrier · '+text);
      }
      assert.deepEqual(before.preview,enabled?[old,added]:[]);
      assert.deepEqual(before.rules,[['시제',old,true],['시점',added,true]]);
      if(enabled){
        assert.equal(before.verified,true);
        const sent=result.events.indexOf('send');
        // The open manager can read the room list during dispatch. Require a
        // fresh detail check, then only list reads up to the actual send.
        assert.match(result.events.slice(0,sent+1).join(' '),/(?:^| )detail (?:list )+send$/);
      }
    }finally{await p.close();}
  })));
});
