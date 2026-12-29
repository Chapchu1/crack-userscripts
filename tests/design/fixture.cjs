const fs=require('fs');
const {chromium}=require('playwright');
const R='222222222222222222222222',C='111111111111111111111111',route='/characters/'+C+'/chats/'+R;
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const names={m:'crack-mobile-utility',rp:'wish-rp-suite',csp:'crack-theme-background',room:'crack-custom-room-background'};
const path=require('node:path');
const browser=()=>chromium.launch({executablePath:process.env.AD_CHROME||undefined});
const read=(k,source=process.env.AD_SOURCE||path.resolve(__dirname,'../..'))=>fs.readFileSync(path.join(source,names[k]+'.user.js'),'utf8');
const html=(opt={})=>`<!doctype html><html class="dark" lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#121212;margin:0;color:white;font:16px/1.5 sans-serif}*{box-sizing:border-box}main{height:100dvh}header{display:flex;height:52px;align-items:center;justify-content:space-between}button{border:0;color:inherit;background:#27272b;padding:8px}
#sc{height:calc(100dvh - 290px);overflow:auto}.flex-col-reverse{display:flex;flex-direction:column-reverse}.wrtn-markdown{padding:12px}
#compose{width:95%;margin:10px auto;background:#282828;border-radius:16px;padding:8px;position:relative}textarea{width:100%;background:none;color:white;padding:10px}
#deep{background:#141414}aside{position:fixed;top:0;left:0;width:254px;height:100%;background:#19191b;z-index:44;padding:10px}aside button{display:block}
#listhead{display:flex;gap:3px;align-items:center;font-size:14px;justify-content:space-between}
#nav{height:260px}
#model img{width:18px;height:18px}</style></head>
<body data-theme="dark"><header id="wrtn-custom-global-header">
<button class="md:hidden size-10" aria-label="메뉴" id="hamb" style="width:40px;height:40px"><svg viewBox="0 0 24 24"><path stroke="white" d="M4 6h16M4 12h16M4 18h16"/></svg></button>크랙<button>검색</button></header><main><header class="group/header"><span>연습 채팅</span>
<div class="flex gap-3 items-center">
<button aria-label="방 설정">···</button></div></header>
<div>
<div>
<div id="deep">
<div id="sc" class="overflow-y-auto">
<div class="flex flex-col-reverse gap-0">
<div data-message-group-id="abcdefabcdefabcdefabcdef" data-role="assistant">
<div class="break-all rounded-xl">
<div class="wrtn-markdown"><p>바람이 불어왔다. “오늘은 어땠어?”</p>${opt.scene?`<div class="csp-generated-scene-image" data-message-key="one"><img width="120" height="120" src="${image}"></div>`:''}</div></div></div>
<div data-message-group-id="bcd123abcdefabcdefabcdef" data-role="user">
<div class="break-all">
<div class="wrtn-markdown"><p>잠시 쉬어 갈까?</p></div></div></div></div></div></div></div></div>
<div id="compose" class="relative flex flex-col rounded-2xl border">
<div class="flex items-center justify-between">
<div>
<button id="model" aria-haspopup="dialog" aria-label="모델 선택"><img alt="모델 A" src="${image}"></button></div></div><textarea class="__chat_input_textarea" placeholder="메시지 보내기"></textarea>
<div class="flex items-center justify-between">
<button aria-label="설정">⚙</button>
<button aria-label="단축어">✎</button>
<button aria-label="전송">▶</button></div></div></main></body></html>`;
async function page(b,opts={}){
 const p=await b.newPage({deviceScaleFactor:opts.dpr||1,viewport:{width:opts.width||390,height:opts.height||830},isMobile:true,hasTouch:true,locale:"ko-KR",colorScheme:'dark'});
 p.errors=[];
 p.on('pageerror',e=>{p.errors.push(e.message);console.log("EXCEPTION",String(e.stack).slice(0,360))});
 p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))console.log('CONSOLE',m.text().slice(0,290))});
 p.on('dialog',d=>{console.log('DIALOG',d.message().slice(0,130));d.dismiss()});
 await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({status:200,contentType:'text/html',body:html(opts)}):r.fulfill({status:200,contentType:'application/json',body:'{"result":"SUCCESS","data":{"messages":[],"items":[],"chats":[],"hasNext":false}}'}));
 await p.goto("https://crack.wrtn.ai"+(opts.path||route));
 await p.evaluate(()=>{
  document.cookie='access_token=offline-test; path=/';
  window.unsafeWindow=window;window.GM_info={script:{version:'0.5.124'}};window.dbGM={};window.GM_getValue=(k,d)=>dbGM[k]??d;window.GM_setValue=(k,v)=>dbGM[k]=v;window.GM_deleteValue=k=>delete dbGM[k];window.GM_listValues=()=>Object.keys(dbGM);window.GM_addValueChangeListener=()=>1;window.GM_removeValueChangeListener=()=>{};window.GM_registerMenuCommand=()=>{};
  window.GM_xmlhttpRequest=({onerror})=>{setTimeout(()=>onerror?.({status:0,message:"offline fixture"}),35);return {abort(){}}};window.GM={xmlHttpRequest:GM_xmlhttpRequest};window.GM_addStyle=s=>{const st=document.createElement('style');st.textContent=s;document.head.appendChild(st);return st};
  localStorage.cmu_settings_v010_beta=JSON.stringify({radiosonde:false,autoHideHeader:false});
  document.getElementById('hamb').onclick=()=>window.menu(0);
  window.menu=(i)=>{document.querySelector('aside')?.remove();const nav=document.createElement('aside');nav.className='bg-sidebar shrink-0';nav.innerHTML='<div id="nav"><button id="story">스토리</button><button id="char">캐릭터</button><button>내 작품</button></div><div id="listhead"><span>'+(i?'채팅 내역':'채팅 목록')+'</span><button>'+(i?'편집':'···')+'</button></div><a>연습 대화</a>';document.body.appendChild(nav);nav.querySelector('#story').onclick=()=>window.menu(0);nav.querySelector('#char').onclick=()=>window.menu(1)};
 });
 return p;
}

// Expose references only inside the isolated test page. No hook ships in the userscripts.
async function run(p,k,source,transform=String) {
 let js=transform(read(k,source));
 const inject=(marker,statement)=>{
   if(js.split(marker).length!==2)throw Error('Expected one injection point: '+marker);
   js=js.replace(marker,()=>statement+'\n'+marker);
 };
 if(k==='rp'){
   await p.addScriptTag({path:require.resolve('dexie')});
   inject('WUI=createWishUI(WUI_ADAPTER);',
     'window.rp={U3,state,WUI_ADAPTER,WUIAutomationSave,WUIFlushAutomation,saveAiWorkflowSettings,loadAiSettings,AI_SETTINGS_KEY,WUICache,WUISettingsDraft};');
 }
 if(k==='csp')await p.addScriptTag({path:path.resolve(path.dirname(require.resolve('fflate')),'../umd/index.js')});
 if(k==='m'){
   inject('log(`loaded ${VERSION}`);',
     'window.cmu={toggleSettingsPanel,get settings(){return settings},loadSettings,setSettingFromQ,saveSettings,cmuSyncPanelDeps,omfLoadHidden,omfSaveHidden,nmfLoadVis,nmfSaveVis,cmuObserveModelCatalogResponse};');
 }
 await p.addScriptTag({content:js});
 await p.waitForFunction(kind=>({
    // The actual toolbar waits for registration. The test hook exists earlier, before init().
    m:window.cmu, rp:document.documentElement.hasAttribute('data-wish-rp-manager-ready') ? window.rp : undefined, csp:window.CSPGeneratedBackgroundBlur,room:window.CrackCustomRoomBackground
 })[kind]!==undefined,k,{timeout:12000});
 if(k==='rp'){
    await p.evaluate(()=>document.dispatchEvent(new CustomEvent('wish-rp-manager:open')));
    await p.waitForFunction(()=>window.rp.state.currentRoom&&document.querySelector('#wish-rp-root'),null,{timeout:10000});
 }
}
module.exports={browser,page,run,read,names,route,C,R};
