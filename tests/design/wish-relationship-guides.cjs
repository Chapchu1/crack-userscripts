// Exercise the generated RP and extraction requests, without a provider or a live room.
'use strict';
const assert = require('node:assert/strict');
const {browser, page, run, C, R} = require('./fixture.cjs');

async function check(b, story) {
  const p = await page(b, {path: story ? '/stories/'+C+'/episodes/'+R : undefined});
  try {
    await run(p, 'rp', undefined, s => s
      .replace('WUI=createWishUI(WUI_ADAPTER);', '$& window.guides={buildContextBlockFromItems,buildSessionSetupBlock,getGuideText,API_GUIDE_STORAGE_KEYS};')
      .replace('function wsExtractionGuide(plan){', 'window.cardGuide=wsExtractionGuide; $&')
      .replace('function request(j,seg){', 'window.bundleGuide=request; $&'));
    await p.waitForFunction(() => rp.state.routeReady && rp.state.modal);
    const result = await p.evaluate(custom => {
      const {buildContextBlockFromItems,buildSessionSetupBlock,getGuideText,API_GUIDE_STORAGE_KEYS}=window.guides;
      const room=structuredClone(rp.state.currentRoom);
      const cog={actors:[{id:'a',name:'한시우'},{id:'b',name:'하율',isPlayer:true}],facts:[],state:{}};
      const items=[{group:'extra',slotId:'rule1',title:'작품 지침',content:'존댓말을 유지한다.'}];
      if(custom) {
        for(const key of ['apiCommon','apiRelationships']){
          localStorage.setItem(API_GUIDE_STORAGE_KEYS[key],JSON.stringify({format:'wish-rp-guide',baseVersion:'1.0.0',text:'사용자 지침 '+key}));
        }
        items.push({group:'relationship',slotId:'relationship:a',title:'한시우 → 하율',content:'현재: 고백할 뜻은 없다.\n핵심 전환: 자신의 호감을 자각했다.'});
      }
      const before=JSON.stringify([room,localStorage]);
      const rpText=buildContextBlockFromItems(items,room), first=buildSessionSetupBlock(room,items).block;
      const turns=Array.from({length:10},(_,i)=>({key:'u'+i,assistantId:'a'+i,userText:'지난번 일을 떠올렸다.',assistantText:'한시우는 하율에게 다시 안부를 물었다.'}));
      const cases=[];
      function capture(kind,req,relations) {
        const g=req.guide;
        cases.push({kind,relations,chars:g.length,common:g.includes('실제 재발')&&g.includes('OOC의 추측·희망'),
          mind:g.includes('감정·자각·인정·표현·행동'),outward:g.includes('표현이 없다고'),
          milestones:g.includes('해석만 달라지면'),fields:g.split('[관계 변경 필드의 실제 저장 계약').length-1,
          userCommon:g.includes('사용자 지침 apiCommon'),userRel:g.includes('사용자 지침 apiRelationships'),delta:req.stateDelta});
      }
      for(const kind of ['memory','people','both','delta','off']){
        const memory=!['people','off'].includes(kind),observe=kind!=='memory';
        const opt={liveBatch:true};
        if(kind==='off')opt.areas={memory:{allOn:true},observe:{allOn:false,people:true,facts:true,speech:true,concealments:true,relationships:false}};
        const r={...room,apiEconomy:{delta:kind==='delta'}};
        capture(kind,rp.U3.request(r,cog,[],{memory,observe,mem:memory?turns:[],obs:observe?turns.slice(-5):[]},opt),observe&&kind!=='off');
      }
      for(const bundle of ['memory','people']){
        const j={bundle,rows:turns,draft:{room,cog,packs:[]},segments:[{}]};
        capture('bundle-'+bundle,window.bundleGuide(j,{start:0,end:10,index:1}),bundle==='people');
      }
      const cards=['relationship','emotion','event'].map(kind=>window.cardGuide({[kind]:{}}));
      return {cases,cards,rpText,first,unchanged:before===JSON.stringify([room,localStorage]),
        empty:buildContextBlockFromItems([],room),saved:getGuideText('apiRelationships').includes('사용자 지침 apiRelationships')};
    },story);
    console.log(story?'story/custom':'character/default',result.rpText.length, result.cases.map(c=>[c.kind,c.chars,c.fields,c.common,c.mind]));
    assert.equal(result.unchanged,true);
    assert.equal(result.saved,story);
    assert.equal(result.empty,'');
    for(const [i,text] of result.cards.entries()){
      assert.equal(text.includes('감정·자각·인정·표현·행동'),i!==2);
      assert.ok(text.includes('실제 재발')&&text.includes('OOC의 추측·희망'));
      assert.ok(!text.includes('milestone'));
    }
    for (const text of [result.rpText,result.first]) {
      assert.equal(text.split('감정·자각·인정·표현·행동').length,2);
      assert.ok(text.includes('작품')&&text.includes('거절·약속·경계')&&text.includes('존댓말을 유지한다.'));
      if(story)assert.ok(text.includes('현재: 고백할 뜻은 없다.'));
    }
    for(const c of result.cases){
      assert.ok(c.common,c.kind);
      assert.equal(c.mind,c.relations,c.kind);
      assert.equal(c.outward,c.relations,c.kind);
      assert.equal(c.milestones,c.relations,c.kind);
      assert.equal(c.fields,Number(c.relations),c.kind);
      assert.equal(c.userCommon,story,c.kind);
      assert.equal(c.userRel,story&&c.relations&&!c.kind.startsWith('bundle'),c.kind);
      assert.equal(c.delta,c.kind==='delta',c.kind);
    }
    assert.deepEqual(p.errors,[]);
  } finally {await p.close();}
}

(async()=>{
  const b=await browser();
  try {for(const story of [false,true])await check(b,story);}
  finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
