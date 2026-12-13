// A column is a single action on the real in-page settings handler.
// The second writer is simulated by an intervening storage write, not a simultaneous race.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
const fs=require('node:fs');
const bool=names=>Object.fromEntries(names.split(' ').map(k=>[k,[false,true]]));
const background={
  textScale:[.87,1.13],codeTextScale:[.83,1.11],fontWeight:[300,700],lineHeight:[1.4,2],
  letterSpacing:[-.02,.05],paragraphSpacing:[.3,1.2],
  ...bool('textShadowEnabled inputFontEnabled dialogueBgEnabled siteFontEnabled'),
  blurPx:[3,14],dim:[.2,.65],brightness:[.55,1.15],saturate:[.7,1.4]
};
const groups={
  m:bool('wideView scrollLock badgeChars badgeTime hideStatBar autoHideHeader drawerSwitch modelIcon emptySendGuard outputModelSync memoryUi userNoteUi answerCost themeSkin'),
  csp:background,room:background,
  rp:{...bool('enabled memoryEnabled observeEnabled'),memoryEvery:[3,7],observeEvery:[2,9],
     ...bool('memoryState memoryEvents memoryReferences memoryThreads memoryTimeline observeFacts observeSpeech observeConcealments observeRelationships')}
};
async function measure(kind,source){
 const p=await page(browserInstance);
 try{
  await run(p,kind,source);
  const cols=await p.evaluate(async({kind,fields})=>{
    const keys=Object.keys(fields), cols=[];
    const bg=window.CSPGeneratedBackgroundBlur||window.CrackCustomRoomBackground;
    const profile=bg?.getState().appearanceProfile;
    const key={csp:'sgb_background_settings_borderless_v2',room:'sgb_custom_background_settings_v2',m:'cmu_settings_v010_beta'}[kind];
    const select=(data,k)=>data.appearanceProfiles?.[profile]?.[k]??data[k];
    const project=data=>Object.fromEntries(keys.map(k=>[k,select(data,k)??(kind==='rp'?true:null)]));
    const make=v=>Object.fromEntries(keys.map(k=>[k,fields[k][v]]));
    const read=()=>project(kind==='rp'?rp.loadAiSettings().unifiedAutomation:JSON.parse(localStorage[key]));
    for(const axis of keys){
      for(const d of [0,1]){
        const fresh=make(d),stale=make(1-d),target=fields[axis][d];
        fresh[axis]=stale[axis];
        if(kind==='rp'){
          // Keep at least one usable memory area; never click a locked child.
          if(axis!=='memoryState')fresh.memoryState=true;else fresh.memoryReferences=true;
          if(axis==='memoryTimeline')fresh.memoryEvents=true;
          if(axis==='observeConcealments')fresh.observeFacts=true;
          if(axis==='memoryEnabled'||axis==='observeEnabled')fresh.enabled=false;
          rp.saveAiWorkflowSettings({unifiedAutomation:fresh});
        }else if(kind==='m'){
          Object.assign(cmu.settings,stale);
          localStorage[key]=JSON.stringify({...cmu.loadSettings(),...fresh});
        }else{
          bg.saveSettings(stale,{skipRefresh:true});
          const record=JSON.parse(localStorage[key]);
          for(const [k,v] of Object.entries(fresh)){
            const nested=record.appearanceProfiles?.[profile];
            (nested&&Object.hasOwn(nested,k)?nested:record)[k]=v;
          }
          localStorage[key]=JSON.stringify(record);
        }
        const before=read();
        if(keys.some(k=>before[k]!==fresh[k])||before[axis]===target)
          throw Error('Invalid starting state '+axis+JSON.stringify({fresh,before}));
        if(kind==='rp'){
          rp.WUI_ADAPTER.bind['unified.'+axis](target);
          await rp.WUIFlushAutomation();
          if(rp.WUIAutomationSave.error||rp.WUIAutomationSave.timer)throw Error('Save not committed '+axis+rp.WUIAutomationSave.error);
        }else if(kind==='m')cmu.setSettingFromQ(axis,target);
        else bg.saveSettings({[axis]:target},{skipRefresh:true});
        const after=read();
        cols.push({axis,d,ok:after[axis]===target,changed:keys.filter(k=>before[k]!==after[k])});
      }
    }
    return cols;
  },{kind,fields:groups[kind]});
  assert.deepEqual(p.errors,[]);
  const keys=Object.keys(groups[kind]);
  const matrix=keys.map(row=>keys.map(axis=>Number(cols.some(c=>c.axis===axis&&c.changed.includes(row)))));
  const spill=matrix.reduce((n,r,i)=>n+r.reduce((s,v,j)=>s+(i===j?0:v),0),0);
  const success=cols.filter(c=>c.ok&&c.changed.length===1).length;
  const missed=cols.filter(c=>!c.ok).map(c=>c.axis+'='+c.d);
  console.log(kind,{spill,success,total:cols.length,missed});
  return {keys,matrix,spill,success,total:cols.length,missed};
 }finally{await p.close();}
}
let browserInstance;
(async()=>{
 const kinds=process.argv.length>2?process.argv.slice(2):Object.keys(groups);
 browserInstance=await browser();
 try{
   const results={};
   for(const kind of kinds)results[kind]=await measure(kind,process.env.AD_SOURCE);
   if(process.env.AD_RESULT)fs.writeFileSync(process.env.AD_RESULT,JSON.stringify(results,null,2));
   for(const [kind,result] of Object.entries(results)){
     result.matrix.forEach((r,i)=>r.forEach((cell,j)=>assert.equal(cell,Number(i===j),kind+' '+result.keys[i]+' ← '+result.keys[j])));
     assert.deepEqual(result.missed,[]);
     assert.equal(result.success,result.total);
   }
 }finally{await browserInstance.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
