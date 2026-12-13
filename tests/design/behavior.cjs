const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');
const cases={};
const ok=(name,checks)=>{
  const failures=Object.keys(checks).filter(k=>checks[k]!==true);
  assert.deepEqual(failures,[],name+' failed: '+failures.join(', '));
  console.log(name,'passed',Object.keys(checks).length);
};
cases.m=async b=>{
 const p=await page(b);
 await p.evaluate(()=>{
    localStorage.chud_side_visible_parts=JSON.stringify({inputWrapperButton:false,noteButton:false});
    localStorage.CrackInputWrapperPopup_Settings_v1=JSON.stringify({showOnSelection:true});
 });
 await run(p,'m');
 const results=await p.evaluate(()=>{
   const out={},key='cmu_settings_v010_beta',backup=key+'_backup';
   const side=JSON.parse(localStorage.chud_side_visible_parts);
   out.hidden=side.inputWrapperButton===false&&side.noteButton===false;
   out.migrated=JSON.parse(localStorage.CrackInputWrapperPopup_Settings_v1).showOnSelection===false;
   const original=[{from:'a',to:'b'}];
   localStorage[backup]=JSON.stringify({logCaptureRules:original,otherVersionKey:24,logCapturePageLength:'single'});
   localStorage[key]='broken';
   cmu.settings.logCaptureRules=[{from:'draft',to:'x'}];
   cmu.setSettingFromQ('logCaptureOneImage',false);
   const saved=JSON.parse(localStorage[key]);
   out.backup=saved.otherVersionKey===24&&localStorage[key]===localStorage[backup];
   out.legacy=saved.logCaptureOneImage===false;
   out.draft=JSON.stringify(saved.logCaptureRules)===JSON.stringify(original)&&cmu.settings.logCaptureRules[0].from==='draft';
   cmu.saveSettings('logCaptureRules');
   out.commit=cmu.loadSettings().logCaptureRules[0].from==='draft';
   cmu.settings.logCaptureRules=[];
   cmu.saveSettings('logCaptureRules');
   out.clear=cmu.loadSettings().logCaptureRules.length===0;
   cmu.settings.outputModelSync=false;
   const catalog=(name,crackerModel)=>cmu.cmuObserveModelCatalogResponse({},{data:{models:[{name,crackerModel}]}});
   catalog('모델 A','model_1');
   cmu.omfSaveHidden(['모델 A']);
   out.validCatalog=catalog('모델 B','model_2');
   catalog('모델 A','model_1');
   out.keepModel=cmu.omfLoadHidden().includes('모델 A');
   const panel=document.createElement('div');
   panel.className='qputil';
   panel.innerHTML='<button data-cmu-dep="notifyAttend" data-key="notifyAttendAuto" class="sw" aria-checked="false"></button>';
   const sw=panel.firstElementChild;
   cmu.settings.notifyAttendAuto=true;
   cmu.settings.notifyAttend=true;
   cmu.cmuSyncPanelDeps(panel);
   out.restored=sw.getAttribute('aria-checked')==='true'&&sw.classList.contains('on')&&!sw.disabled;
   cmu.settings.notifyAttend=false;
   cmu.cmuSyncPanelDeps(panel);
   out.paused=sw.disabled&&!sw.classList.contains('on')&&cmu.settings.notifyAttendAuto===true;
   return out;
 });
 await p.close();
 assert.deepEqual(p.errors,[]);
 ok('mobile',results);
};

cases.bg=async b=>{
 for(const order of [['room','csp'],['csp','room']]){
   let storage={};
   for(const k of order){
     const p=await page(b);
     const key=k==='csp'?'sgb_background_settings_borderless_v2':'sgb_custom_background_settings_v2';
     const peer=k==='csp'?'sgb_custom_background_settings_v2':'sgb_background_settings_borderless_v2';
     await p.evaluate(({storage,key})=>{
       Object.assign(localStorage,storage);
       localStorage[key]=JSON.stringify({textShadowEnabled:true});
     },{storage,key});
     await run(p,k);
     const result=await p.evaluate(async({key,peer,peerValue})=>{
       const bg=window.CSPGeneratedBackgroundBlur||window.CrackCustomRoomBackground;
       const profile=bg.getState().appearanceProfile;
       const get=()=>JSON.parse(localStorage[key]);
       const modify=fn=>{const obj=get();fn(obj,profile?obj.appearanceProfiles[profile]:obj);localStorage[key]=JSON.stringify(obj);};
       const put=patch=>bg.saveSettings(patch,{skipRefresh:true});
       const out={ownMigration:bg.config.textShadowEnabled===false};
       put({textScale:1.1,textShadowEnabled:true,themeRecommendedColorsEnabled:false,emColor:'#117722'});
       modify(obj=>obj.textScale=.94);
       put({textScale:1.1});
       out.explicitRevert=get().textScale===1.1;
       modify(obj=>obj.textScale=.97);
       bg.config.paragraphSpacing=.79;
       const expected=localStorage[key];
       window.dispatchEvent(new Event('pagehide'));
       out.hide=localStorage[key]===expected;
       bg.openSettings();
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
       const input=document.querySelector('[data-sgb-color-code="textColor"]');
       if(!input)throw Error('Missing color input');
       modify((obj,colors)=>colors.emColor='#be2277');
       input.value='#123456';
       input.dispatchEvent(new Event('change',{bubbles:true}));
       const color=profile?get().appearanceProfiles[profile]:get();
       out.color=color.emColor.toLowerCase()==='#be2277'&&color.textColor.toLowerCase()==='#123456';
       const slider=document.querySelector('[data-sgb-setting-input="textScale"]');
       if(!slider)throw Error('Missing slider');
       const before=localStorage[key];
       slider.value='1.14';
       slider.dispatchEvent(new Event('input',{bubbles:true}));
       document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
       out.preview=before===localStorage[key];
       if(profile){
         const other=Object.keys(get().appearanceProfiles).find(x=>x!==profile);
         modify(obj=>obj.appearanceProfiles[other].brightness=.63);
         put({blurPx:6});
         out.otherProfile=get().appearanceProfiles[other].brightness===.63;
       }
       const original=Storage.prototype.setItem;
       Storage.prototype.setItem=function(k,v){
         if(k===key)throw new Error('offline quota');
         return original.call(this,k,v);
       };
       try{
         put({textScale:1.09});
         if(profile){
           bg.saveSettings({uiStyle:'pearlwave'},{profileKey:'dark-chat',skipRefresh:true});
           bg.saveSettings({uiStyle:'nyang'},{profileKey:'light-chat',skipRefresh:true});
           bg.saveSettings({brightness:.75},{profileKey:'dark-chat',skipRefresh:true});
           out.beforeRetry=bg.config.appearanceProfiles['dark-chat'].uiStyle==='nyang';
         }
       }finally{Storage.prototype.setItem=original;}
       modify(obj=>obj.paragraphSpacing=1.3);
       window.dispatchEvent(new Event('pagehide'));
       if(profile)out.themeOrder=['dark-chat','light-chat'].every(name=>get().appearanceProfiles[name].uiStyle==='nyang');
       out.retry=get().textScale===1.09&&get().paragraphSpacing===1.3;
       localStorage.removeItem(key);
       put({blurPx:5});
       out.reset=get().textScale!==1.09;
       out.peer=localStorage[peer]===peerValue;
       return {out,storage:{...localStorage}};
     },{key,peer,peerValue:storage[peer]});
     storage=result.storage;
     await p.close();
     assert.deepEqual(p.errors,[]);
     ok('background '+order.join('/')+' '+k,result.out);
     const legacy=await page(b);
     await legacy.evaluate(key=>{
       localStorage.sgb_text_shadow_default_off_v3_2_25='1';
       localStorage[key]=JSON.stringify({textShadowEnabled:true});
     },key);
     await run(legacy,k);
     assert.equal(await legacy.evaluate(()=>(window.CSPGeneratedBackgroundBlur||window.CrackCustomRoomBackground).config.textShadowEnabled),true);
     await legacy.close();
   }
 }
};


cases.rp=async b=>{
 const p=await page(b);
 await run(p,'rp',undefined,js=>js.replace('return {repairHistory,areasOf,AREAS,','window.startedTest=r=>unstartedRooms.delete(r);window.manualTimers=timers;return {repairHistory,areasOf,AREAS,')
   .replace('WUI=createWishUI(WUI_ADAPTER);',
    'window.holdAI=v=>{aiUpdateRunning=v};window.restoreEpoch=()=>localRestoreEpoch++;WUI=createWishUI(WUI_ADAPTER);'));
 const checks=await p.evaluate(async()=>{
   const {U3,WUI_ADAPTER:ui,WUIFlushAutomation:flush,WUIAutomationSave:queue,state}=rp;
   const room=state.currentRoom;
   const out={};
   const seed={enabled:false,memoryEnabled:false,observeEnabled:false,memoryEvery:4,observeEvery:5,
     memoryState:false,observeFacts:false,memoryEvents:false};
   const save=unifiedAutomation=>rp.saveAiWorkflowSettings({unifiedAutomation});
   const read=()=>rp.loadAiSettings().unifiedAutomation;
   const edit=(k,v)=>ui.bind['unified.'+k](v);
   const cursor=()=>JSON.stringify([room.unified?.memoryCursor,room.unified?.observeCursor,room.unified?.draft]);
   const before=cursor();
   save(seed);
   edit('memoryEvery',7);
   await ui.act.unifiedSave();
   out.area=read().memoryEvery===7&&read().memoryState===false&&read().observeFacts===false;
   out.locks=!U3.areasOf(read()).memory.timeline&&!U3.areasOf(read()).observe.concealments;
   edit('memoryEnabled',true);
   await flush();
   out.paused=read().enabled===false&&read().memoryEnabled===true;
   edit('memoryEvents',true);
   await flush();
   out.unlocked=U3.areasOf(read()).memory.timeline&&read().observeFacts===false;
   save(seed);
   await ui.act.unifiedToggle();
   out.master=read().enabled&&!read().memoryEnabled&&!read().observeEnabled;
   if(ui.act.unifiedEnableBoth){
     await ui.act.unifiedEnableBoth();
     out.bulk=read().enabled&&read().memoryEnabled&&read().observeEnabled;
   }
   save(seed);
   holdAI(true);
   edit('memoryEvery',6);
   await flush();
   out.waiting=!!queue.timer&&read().memoryEvery===4;
   save({...seed,observeEvery:8,observeSpeech:false});
   holdAI(false);
   await ui.act.unifiedSave();
   out.deferred=read().memoryEvery===6&&read().observeEvery===8&&read().observeSpeech===false;
   edit('memoryEvery',101);
   await flush();
   out.invalid=read().memoryEvery===6&&!!queue.error;
   edit('memoryEvery',9);
   await flush();
   out.retry=read().memoryEvery===9&&!queue.error;
   const manual={timer:setTimeout(()=>{},30000),due:Date.now()+30000,force:'memory'};
   startedTest(room);room.suiteAutomation="core";manualTimers.set(room.chatId,manual);
   edit('memoryEvery',9);
   await flush();
   out.manualTimer=manualTimers.get(room.chatId)===manual;
   clearTimeout(manual.timer);
   out.cursors=cursor()===before;
   edit('memoryEvery',12);
   restoreEpoch();
   await flush();
   out.restore=read().memoryEvery===9;
   return out;
 });
 await p.close();
 assert.deepEqual(p.errors,[]);
 ok('rp',checks);
};


async function main(){
 const b=await browser();
 try{
    for(const k of (process.argv.length>2?process.argv.slice(2):Object.keys(cases)))await cases[k](b);
 }finally{await b.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
