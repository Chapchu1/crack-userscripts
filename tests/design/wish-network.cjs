'use strict';
// Isolated synthetic rooms. The same manager editor handles both map and list edits.
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');
async function verify(b,width,story){
  const p=await page(b,{width,height:759,dpr:2.625,path:story?'/stories/'+C+'/episodes/'+R:undefined});
  p.setDefaultTimeout(6000);
  try{
    await p.context().setOffline(true);
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.demoWUI=WUI;'));
    await p.waitForFunction(()=>rp.state.routeReady);
    await p.evaluate(async()=>{
      const r=rp.state.currentRoom;
      r.relationships=[
        {id:'first',speaker:'지수',target:'재현',current:'오래된 친구',trajectory:'기숙사에서 처음 만났다.',unresolved:'열쇠',manual:true},
        {id:'second',speaker:'지수',target:'하늘',current:'이웃',trajectory:'',unresolved:''},
        {id:'third',speaker:'하늘',target:'지수',current:'동료',trajectory:'',unresolved:''}
      ];
      await demoWUI.navigate('cognition','relationships');
    });
    const map=p.locator('#rpcm-hybrid-relation-map');
    const open=async()=>{
      await p.locator('[data-key="cog-relationships"] [data-act="relationMap"]').tap();
      await map.locator('[data-map-search]').waitFor();
      assert.equal(await map.locator('.shell').evaluate(n=>n.scrollWidth>n.clientWidth+1),false);
    };
    const select=async()=>{
      await map.locator('[data-map-view="list"]').tap();
      await map.getByRole('button',{name:'지수',exact:true}).tap();
      const first=map.locator('details.pair').filter({hasText:'재현'}).first();
      await first.locator('summary').tap();
      return first;
    };
    const draft=()=>p.evaluate(()=>demoWUI.ui.dialogs().find(d=>d.type==='eRelationship')?.draft);
    const cancel=async()=>{
      await p.getByRole('button',{name:'취소',exact:true}).last().tap();
      await p.locator('.m3-dialog [data-act="eSave"]').waitFor({state:'detached'});
    };
    await open();
    const first=await select();
    assert.match(await first.innerText(),/지수 → 재현/);
    const add=first.locator('[data-map-new]');
    assert.equal(await add.count(),1);
    assert.match(await add.innerText(),/재현 → 지수/);
    assert.equal(await map.locator('details.pair').filter({hasText:'하늘'}).locator('[data-map-new]').count(),0);
    if(process.env.AD_SCREENSHOTS)await p.screenshot({path:require('node:path').join(process.env.AD_SCREENSHOTS,'network-'+width+'.png'),scale:'css'});
    await add.tap();
    await p.locator('.m3-dialog [data-act="eSave"]').waitFor();
    assert.equal(await map.count(),0);
    assert.equal((await draft()).speaker,'재현');
    assert.equal((await draft()).target,'지수');
    assert.equal((await draft()).current,'');
    await cancel();
    assert.equal(await p.evaluate(()=>rp.state.currentRoom.relationships.length),3);
    await open();
    const edit=(await select()).locator('[data-map-edit]');
    await edit.tap();
    await p.locator('.m3-dialog [data-act="eSave"]').waitFor();
    assert.equal((await draft()).current,'오래된 친구');
    await p.locator('.m3-dialog textarea[data-bind$=".current"]').fill('소꿉친구');
    await p.locator('.m3-dialog [data-act="eSave"]').tap();
    await p.waitForFunction(()=>rp.state.currentRoom.relationships.find(r=>r.id==='first')?.current==='소꿉친구');
    await p.locator('.m3-dialog [data-act="eSave"]').waitFor({state:'detached'});
    assert.equal(await p.evaluate(()=>rp.state.currentRoom.relationships.find(r=>r.id==='third')?.current),'동료');
    await open();
    const svgFirst=await map.locator('[data-map-svg] [data-map-node]').first().elementHandle();
    await map.locator('[data-map-search]').fill('하늘');
    await p.waitForFunction(()=>document.querySelector('#rpcm-hybrid-relation-map').shadowRoot.querySelector('[data-map-results]').textContent.includes('1명'));
    assert.equal(await svgFirst.evaluate(n=>n.isConnected),true);
    await map.locator('[data-map-search]').fill('');
    await map.locator('[data-map-filter="incoming"]').tap();
    assert.equal(await map.locator('.edge.lit').count(),1);
    assert.equal(await map.locator('[data-map-edit]').count(),1);
    await map.locator('[data-map-filter="outgoing"]').tap();
    assert.equal(await map.locator('[data-map-edit]').count(),2);
    await map.locator('[data-map-filter="all"]').tap();
    const stale=(await select()).locator('[data-map-edit]');
    await p.evaluate(()=>{rp.state.currentRoom.relationshipRevision++;});
    await stale.tap();
    await map.waitFor({state:'detached'});
    assert.equal(await draft(),undefined);
    await open();
    await map.locator('[data-map-close]').first().tap();
    await p.evaluate(()=>{
      const room=rp.state.currentRoom;
      const actor=name=>({name,aliases:['같은 별명']});
      room.personUiActors=[actor('정수'),actor('수진')];
      room.relationships.push({id:'aliases',speaker:'지수',target:'같은 별명',current:'두 명 중 어느 쪽인지 확인 필요',trajectory:'',unresolved:''});
    });
    await open();
    await select();
    assert.equal(await map.locator('details.pair').filter({hasText:'같은 별명'}).count(),1);
    assert.equal(await map.locator('details.pair').filter({hasText:'같은 별명'}).locator('[data-map-new]').count(),0);
    // Dispatch in the same turn. The route watcher may remove the old map before a later tap lands.
    await map.locator('footer [data-map-new]').evaluate(button=>{
      history.replaceState(null,'',location.pathname+'?forkId=other');
      button.click();
    });
    await map.waitFor({state:'detached'});
    assert.equal(await draft(),undefined);
    assert.deepEqual(p.errors,[]);
    console.log('Relationship map OK',width,story?'story':'character');
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await verify(b,411,false);await verify(b,320,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
