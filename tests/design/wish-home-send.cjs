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
  play.slice(0,end).replace('window.observePlay=async()=>','window.homeRoom=()=>state.currentRoom; $&')+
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
