'use strict';
const assert=require('node:assert/strict');
const {browser,page,run,C,R}=require('./fixture.cjs');

async function check(b,story){
 const width=story?390:320;
 const p=await page(b,{width,height:736,path:story?'/stories/'+C+'/episodes/'+R:undefined});
 const shot=async name=>{
   if(!process.env.AD_SCREENSHOTS)return;
   await p.waitForTimeout(350);
   await p.screenshot({path:process.env.AD_SCREENSHOTS+'/'+name+'-'+width+'.png',scale:'css'});
 };
 try{
  p.setDefaultTimeout(7000);await p.context().setOffline(true);
  if(story){
   await p.emulateMedia({colorScheme:'light'});
   await p.evaluate(()=>{document.body.dataset.theme='light';document.documentElement.classList.remove('dark');});
  }else await run(p,'m');
  await run(p,'rp');
  await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal&&rp.state.v2Cognition);
  const ids=await p.evaluate(async rid=>{
    const bridge=__WishCognitionBridge,room=rp.state.currentRoom;
    const ids=[];
    for(let i=0;i<14;i++)ids.push(await bridge.upsertActor(rid,{
      name:['하율','리안 드 벨로아','디아'][i]||'인물 '+(i+1),
      aliases:[['하율 플로위즈'],['리안','공통','공통','공동 이름'],['디디','공통','공동  이름','리안 드 벨로아']][i]||[],isPlayer:!i,present:!i
    }));
    for(let i=0;i<42;i++)await bridge.upsertFact(rid,{
      label:'정보 '+(i+1),content:'기차역에서 만나자는 약속 '+(i+1),type:'event',knowledge:{[ids[i%3]]:'aware'}
    });
    rp.state.v2Cognition=await bridge.getView(rid);
    const pair=(id,speaker,target,current,extra={})=>({id,speaker,target,current,trajectory:'',unresolved:'',...extra});
    room.relationships=[
      pair('rel-test0001','이전 이름','하율','이름이 달라져도 연결',{speakerActorId:ids[1],targetActorId:ids[0]}),
      pair('rel-test0002','디아','리안 드 벨로아','반대 방향',{targetActorId:ids[1]}),
      pair('rel-test0003','리안','디아','다른 사람의 ID 우선',{speakerActorId:ids[3]}),
      pair('rel-test0004','공통','하율','중복 별칭'),
      pair('rel-test0005','리안의 친구','디아','본문에만 리안 등장'),
      pair('rel-test0006','공동 이름','하율','공백으로만 구분되는 별칭'),
      pair('rel-test0007','인물 14','디아','삭제된 동명이인',{speakerActorId:ids[13],targetActorId:'former-id'})
    ];
    room.speechRelations=['리안','공통','리안의 친구'].map((speaker,i)=>({
       id:'speech-example0'+i,speaker,target:'하율',address:'호칭 '+i,register:'honorific',active:true
    }));
    return ids;
  },R);
  const main=p.locator('.m3-main'),dialogs=p.locator('.m3-dialog:not(.m3-leaving)');
  const actor=dialogs.first(),sub=key=>main.locator('[data-act=cogSub][data-arg='+key+']').tap();
  const select=i=>main.locator('.m3-person-open').nth(i).tap();
  const tab=async name=>{
    await actor.getByRole('button',{name,exact:true}).tap();
    if(!['저장','취소'].includes(name))await actor.getByRole('button',{name,exact:true,pressed:true}).waitFor();
  };
  const read=()=>p.evaluate(async rid=>(await __WishCognitionBridge.snapshotRaw(rid)).actors,R);
  const initial=await read();
  await p.locator('.m3-bottomnav [data-arg=cognition]').tap();
  await main.locator('.m3-who').nth(13).waitFor({state:'attached'});
  await select(1);await actor.waitFor();
  const alias=actor.locator('input[data-bind$=".aliases"]');
  assert.equal((await alias.inputValue()).split(',')[0],'리안');
  await shot('actor');
  const manage=actor.locator('summary').filter({hasText:'인물 관리'});
  await manage.tap();
  await actor.getByRole('button',{name:'삭제',exact:true}).waitFor({timeout:1800});
  await manage.tap();
  await alias.fill('초안');
  await tab('인지 14');
  const record=actor.locator('.m3-card');
  assert.equal(await record.count(),14);
  assert.equal(await record.first().locator('summary b').innerText(),'정보 2');
  await record.first().locator('summary').tap();
  await record.first().getByText('편집',{exact:true}).waitFor();
  await shot('facts');
  await record.first().getByText('편집',{exact:true}).tap();
  await dialogs.nth(1).waitFor();
  assert.equal(await dialogs.last().locator('input[data-bind$=".label"]').inputValue(),'정보 2');
  await p.keyboard.press('Escape');
  await dialogs.nth(1).waitFor({state:'hidden'});
  assert(await record.first().evaluate(e=>e.open));
  await record.first().getByText('편집',{exact:true}).tap();
  const child=dialogs.nth(1);
  await child.locator('input[data-bind$=".label"]').fill('편집한 제목');
  await child.locator('[data-act=eSave]').tap();
  await child.waitFor({state:'hidden'});
  await record.first().getByText('편집한 제목',{exact:true}).waitFor();
  const savedFacts=await p.evaluate(async rid=>(await __WishCognitionBridge.snapshotRaw(rid)).facts,R);
  assert.equal(savedFacts.length,42);
  assert.equal(savedFacts[1].label,'편집한 제목');
  await tab('기본');assert.equal(await alias.inputValue(),'초안');
  await tab('관계 2');
  assert.equal(await record.count(),2);
  await record.first().locator('summary').tap();
  await record.first().getByText('편집',{exact:true}).tap();
  await dialogs.nth(1).waitFor();
  assert.equal(await dialogs.last().locator('[data-bind$=".current"]').inputValue(),'이름이 달라져도 연결');
  await child.locator('[data-bind$=".current"]').fill('수정한 관계');
  await child.locator('[data-act=eSave]').tap();
  await child.waitFor({state:'hidden'});
  const updated=await p.evaluate(()=>rp.state.currentRoom.relationships.find(r=>r.id==='rel-test0001'));
  assert.equal(updated.current,'수정한 관계');
  assert.equal(updated.speakerActorId,ids[1]);
  assert.equal(updated.targetActorId,ids[0]);
  await actor.getByRole('button',{name:'관계 2',pressed:true}).waitFor();
  await tab('호칭 1');
  assert.equal(await record.count(),1);
  await record.first().locator('summary').tap();
  await record.first().getByText('편집',{exact:true}).tap();
  await dialogs.nth(1).waitFor();
  assert.equal(await dialogs.last().locator('[data-bind$=".address"]').inputValue(),'호칭 0');
  await p.keyboard.press('Escape');
  await tab('기본');
  await alias.fill('임시 별칭');
  await tab('관계 2');await tab('기본');
  assert.equal(await alias.inputValue(),'임시 별칭');
  await tab('취소');await dialogs.waitFor({state:'hidden'});
  assert.deepEqual(await read(),initial);
  await select(0);await actor.waitFor();
  assert(await actor.locator('input[data-bind$=".pc"]').isChecked());
  await tab('취소');await dialogs.waitFor({state:'hidden'});
  await select(13);await actor.waitFor();
  await tab('관계 1');
  await record.first().locator('summary').tap();
  await record.first().getByText('편집',{exact:true}).tap();
  assert.equal(await child.locator('[data-bind$=".target"]').inputValue(),'');
  await child.getByText(/이전 이름.*디아/).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>rp.state.currentRoom.relationships.find(r=>r.id==='rel-test0007').targetActorId),'former-id');
  await tab('인지 0');
  assert.equal(await record.count(),0);
  await tab('기본');
  await alias.fill('열네번째');
  await tab('저장');await dialogs.waitFor({state:'hidden'});
  const saved=await read();
  assert.deepEqual(saved.find(a=>a.id===ids[13]).aliases,['열네번째']);
  assert.deepEqual(saved.slice(0,13),initial.slice(0,13));
  await sub('char');
  await main.getByText(/자동으로 작성하지/).waitFor();
  await shot('char');
  await sub('people');await select(1);await tab('인지 14');
  await p.evaluate(()=>history.pushState({},'',location.pathname.replace(/[^/]+$/,'9'.repeat(24))));
  await p.waitForFunction(()=>rp.state.currentRoom?.apiChatId==='9'.repeat(24)&&!rp.state.modal);
  assert.equal(await dialogs.count(),0);
  assert.deepEqual(await read(),saved);
  assert.deepEqual(p.errors,[]);
  console.log(story?'story':'character + mobile','actor settings, 14 actors, 42 facts, names, edits and route OK');
 }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const story of [true,false])await check(b,story);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
