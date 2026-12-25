// Offline work revision notices. The site may mount the drawer closed and
// replace only a text node. No site account or external work is contacted.
const assert = require('node:assert/strict');
const {browser,page,run,C,R} = require('./fixture.cjs');
const path = '/stories/'+C+'/episodes/'+R, notice = '#cmu-work-update';
const key = 'cmu:work-update:v1:stories:'+C;
(async()=>{
    const b=await browser();
    try {
        await automatic(b);
        await clocks(b);
        await editions(b);
        await routes(b);
        await pairs(b);
        await onboarding(b);
        await roomOnly(b);
        await reconnect(b);
        await taggedPair(b);
        const p=await page(b,{width:390,height:820,path});
        p.setDefaultTimeout(4000);
        let calls=0, payload;
        const endpoint='https://crack-api.wrtn.ai/crack-gen/v3/chats/'+R;
        await p.route(endpoint, r=>{calls++; return r.fulfill({json:payload||{}});});
        await run(p,'m');
        const idle=()=>p.waitForTimeout(360);
        const none=async()=>{await idle();assert.equal(await p.locator(notice).count(),0);};
        const setVersion=async n=>p.evaluate(n=>document.querySelector('#ver').firstChild.data='V'+n,n);
        const stored=()=>p.evaluate(k=>localStorage.getItem(k),key);
        await p.evaluate(()=>{
            window.installMenu = version=>{
                document.querySelector('#workDrawer')?.remove();
                const panel=document.createElement('div');
                panel.id='workDrawer';
                panel.className='border-l border-outline_tertiary right-0';
                panel.style.cssText='position:fixed;top:0;right:0;width:260px;height:100%;background:#111';
                panel.innerHTML='<div><p>업데이트 정보</p><div><button><span id="ver">V'+version+
                    '</span><svg></svg></button></div></div><p>시작설정</p><span>V998</span>';
                document.body.appendChild(panel);
            };
            document.querySelector('.wrtn-markdown').insertAdjacentHTML('beforeend',
                '<aside><p>업데이트 정보</p><button>V9999</button></aside>');
            installMenu(74);
        });
        await p.waitForFunction(k=>localStorage.getItem(k)==='74',key);
        await none();
        await p.evaluate(()=>{const el=document.querySelector('#compose textarea');el.value='초안';el.focus();});
        await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend',
            '<aside data-story-id="other" id="foreign"><div class="drawer"><p>업데이트 정보</p><button>V999</button></div></aside>'));
        await setVersion('75');
        const popup=p.locator(notice);
        await popup.waitFor();
        async function checkView(mode) {
            await p.waitForFunction(mode=>document.documentElement.dataset.cmuTheme===mode,mode);
            const card=await popup.evaluate(el=>{
                const r=el.getBoundingClientRect(), css=getComputedStyle(el);
                return {fits:r.left>=0&&r.right<=innerWidth&&r.height>40&&r.height<150, fixed:css.position, bg:css.backgroundColor};
            });
            assert.ok(card.fits);
            assert.equal(card.fixed,'fixed');
            if (process.env.AD_SCREENSHOTS) await p.screenshot({path:process.env.AD_SCREENSHOTS+'/notice-'+mode+'.png',clip:{x:0,y:0,width:390,height:152}});
            return card.bg;
        }
        const dark=await checkView('dark');
        assert.match(await popup.innerText(),/작품 업데이트가 있습니다/);
        assert.match(await popup.innerText(),/V74.*V75/);
        assert.ok(await p.evaluate(()=>document.activeElement.value==='초안'));
        assert.equal(calls,0);
        await popup.locator('button').click();
        await p.evaluate(()=>document.querySelector('#foreign').remove());
        await p.evaluate(()=>installMenu(75));
        await none();
        await setVersion('72');
        await none();
        assert.equal(await stored(),'75');
        await p.evaluate(()=>{document.querySelector('#workDrawer').remove();document.body.dataset.theme='light';});
        const request=async (story,id=R)=>{
            payload={result:'SUCCESS',data:{_id:id,version:930,story}};
            await p.evaluate(url=>fetch(url).then(r=>r.json()),endpoint);
        };
        await request({_id:'another',latestVersion:960});
        await request({_id:C,latestVersion:960},'wrong');
        await request({_id:C});
        await none();
        await request({_id:C,latestVersion:76});
        await popup.waitFor();
        assert.match(await popup.innerText(),/V75.*V76/);
        assert.notEqual(await checkView('light'),dark);
        assert.equal(calls,4);
        assert.equal(await stored(),'76');
        await p.evaluate(()=>{installMenu(76);});
        await idle();
        await p.evaluate(()=>history.pushState({},'',location.pathname.replace('/stories/1','/stories/3')));
        await none();
        await p.evaluate(()=>installMenu(4));
        await none();
        await setVersion(5);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V4.*V5/);
        assert.equal(await stored(),'76');
        await p.evaluate(()=>{history.pushState({},'', '/');});
        await none();
        assert.deepEqual(p.errors,[]);
        console.log('PASS work update, native drawer, scoped metadata, focus, downgrade, route changes');
    }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// No setting panel, version button or manual request in this scenario.
async function automatic(b) {
    const p=await page(b,{width:390,height:820,path});
    p.setDefaultTimeout(5200);
    try {
        const detail='https://crack-api.wrtn.ai/crack-api/stories/'+C;
        const calls=[];
        let reading;
        await p.route(detail, async route=>{
            calls.push(route.request().method());
            if (calls.length===1) reading=await p.evaluate(()=>{
                const list=document.querySelector('#sc');
                list.scrollTop=430;
                return list.scrollTop;
            });
            return reply(route,{_id:C,version:59});
        });
        await p.evaluate(key=>{
            localStorage.setItem(key,'56');
            document.querySelector('.wrtn-markdown').innerHTML='<p>읽던 문단</p>'.repeat(95);
            const field=document.querySelector('#compose textarea');
            field.value='아직 보내지 않은 글'; field.focus();
        },key);
        if (process.env.WORK_MIX) {
            await p.addScriptTag({path:require.resolve('dexie')});
            await p.addScriptTag({content:require('node:fs').readFileSync('wish-rp-suite.user.js','utf8')});
            await p.waitForFunction(()=>document.documentElement.hasAttribute('data-wish-rp-manager-ready'));
        }
        await run(p,'m');
        const popup=p.locator(notice);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V56.*V59/);
        assert.deepEqual(calls,['GET']);
        assert.ok(reading>0);
        assert.equal(await p.locator('#sc').evaluate(el=>el.scrollTop),reading,'popup must leave the reading position alone');
        assert.ok(await p.evaluate(()=>document.activeElement.value==='아직 보내지 않은 글'));
        if (process.env.AD_SCREENSHOTS) await popup.screenshot({path:process.env.AD_SCREENSHOTS+'/notice-automatic.png'});
        await popup.locator('button').click();
        await p.evaluate(()=>{
            document.body.insertAdjacentHTML('beforeend','<aside><p>업데이트 정보</p><span>V59</span></aside>');
            for(let i=0;i<10;i++) window.dispatchEvent(new Event('focus'));
        });
        await p.waitForTimeout(400);
        assert.equal(await popup.count(),0,'opening the menu should not repeat the alert');
        assert.equal(calls.length,1);
        await p.reload();
        await run(p,'m');
        await p.waitForTimeout(2000);
        assert.equal(await popup.count(),0,'one notification per revision across reload');
        assert.deepEqual(p.errors,[]);
        console.log('PASS automatic before drawer, draft, reload');
    } finally {await p.close();}
}

const api='https://crack-api.wrtn.ai';
const workPath=api+'/crack-api/stories/'+C;
const roomPath=api+'/crack-gen/v3/chats/'+R;
const reply=(route,data)=>route.fulfill({json:{result:'SUCCESS',data}});
async function clocks(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(5000);
        await p.clock.install();
        const popup=p.locator(notice);
        let calls=0, roomCalls=0, version=59, fail=false;
        await p.route(workPath,r=>{
            calls++;
            assert.equal(r.request().method(),'GET');
            return fail ? r.fulfill({status:503,json:{}}) : reply(r,{_id:C,latestVersion:version});
        });
        await p.route(roomPath,r=>{roomCalls++;return reply(r,{_id:R,version:1111,story:{_id:C,version:56}});});
        await run(p,'m');
        await popup.waitFor();
        assert.match(await popup.innerText(),/V56.*V59/,'older room and latest public detail even on first check');
        assert.equal(roomCalls,1);
        await popup.locator('button').click();
        const visible=async value=>{
            await p.evaluate(value=>{
                Object.defineProperty(document,'hidden',{value:!value,configurable:true});
                document.dispatchEvent(new Event('visibilitychange'));
            },value);
            await p.waitForTimeout(480);
        };
        version=61;
        await visible(false);
        await p.clock.fastForward(145000);
        await p.waitForTimeout(150);
        assert.equal(calls,1,'background tabs do not poll');
        await visible(true);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V59.*V61/);
        await popup.locator('button').click();
        assert.equal(calls,2);
        version=62;
        await p.clock.fastForward(121000);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V61.*V62/);
        await popup.locator('button').click();
        assert.equal(calls,3);
        assert.equal(roomCalls,1,'do not fetch the room periodically');
        fail=true;
        await p.clock.fastForward(121000);
        await p.waitForTimeout(400);
        assert.equal(calls,4);
        assert.equal(await popup.count(),0);
        fail=false;version=63;
        await p.clock.fastForward(17000);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V62.*V63/);
        await p.evaluate(()=>cmu.setSettingFromQ('enabled',false));
        await p.clock.fastForward(155000);
        await p.waitForTimeout(400);
        assert.equal(await popup.count(),0);
        assert.equal(calls,5);
        assert.deepEqual(p.errors,[]);
        console.log('PASS initial pair, foreground, polling, retry, disabled');
    }finally{await p.close();}
}
async function editions(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(4800);
        const popup=p.locator(notice);
        let snap='public-edition-B', inRoom='room-edition-A';
        await p.route(workPath, r=>reply(r,{_id:C,snapshotId:snap,updatedAt:'2026-12-25'}));
        await p.route(roomPath, r=>reply(r,{_id:R,version:999,story:{_id:C,snapshotId:inRoom}}));
        await p.evaluate(key=>localStorage.setItem(key,'56'),key);
        await run(p,'m');
        await popup.waitFor();
        assert.match(await popup.innerText(),/버전이 달라요/);
        assert.doesNotMatch(await popup.innerText(),/V\d|edition/);
        await popup.locator('button').click();
        inRoom=snap;
        await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<aside><p>업데이트 정보</p><span>V59</span></aside>'));
        await p.waitForFunction(k=>localStorage.getItem(k)==='59',key);
        await p.waitForTimeout(200);
        assert.equal(await popup.count(),0,'applying an already announced snapshot must not alert again');
        await p.reload();
        await run(p,'m');
        await p.waitForTimeout(1700);
        assert.equal(await popup.count(),0);
        const read=async url=>p.evaluate(url=>fetch(url).then(r=>r.json()),url);
        snap='public-edition-C';
        await read(roomPath);
        await read(workPath);
        await popup.waitFor();
        assert.match(await popup.innerText(),/버전이 달라요/);
        await popup.locator('button').click();
        await read(workPath);
        await p.waitForTimeout(200);
        assert.equal(await popup.count(),0);
        assert.deepEqual(p.errors,[]);
        console.log('PASS snapshot only, no invented numbers or duplicate after applying');
    }finally{await p.close();}
}
async function routes(b) {
    const p=await page(b,{path});
    let release;
    try {
        p.setDefaultTimeout(5200);
        const next='3'.repeat(24), room='4'.repeat(24);
        const dest=api+'/crack-api/characters/'+next;
        const popup=p.locator(notice);
        let started=false;
        await p.route(workPath,async r=>{
            started=true;
            await new Promise(resolve=>{release=resolve;});
            await reply(r,{_id:C,version:100}).catch(()=>{});
        });
        await p.route(dest,r=>reply(r,{_id:next,version:23}));
        await p.evaluate(({key,next})=>{
            localStorage.setItem(key,'56');
            localStorage.setItem('cmu:work-update:v1:characters:'+next,'21');
        },{key,next});
        await run(p,'m');
        await p.waitForTimeout(1650);
        assert.ok(started);
        await p.evaluate(({next,room,dest})=>{
            history.pushState({},'', '/characters/'+next+'/chats/'+room);
            return fetch(dest).then(r=>r.json());
        },{next,room,dest});
        release();
        await p.waitForTimeout(420);
        assert.match(await popup.innerText(),/V21.*V23/);
        assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),'56');
        await popup.locator('button').click();
        await p.evaluate(()=>history.pushState({},'', '/'));
        await p.waitForTimeout(400);
        assert.equal(await popup.count(),0);
        assert.deepEqual(p.errors,[]);
        console.log('PASS stale delayed work, SPA, character detail before route callback');
    }finally{release?.();await p.close();}
}

// Independent room and edition responses, initial room lookup interrupted.
async function pairs(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(4800);
        const popup=p.locator(notice);
        let roomCalls=0;
        let detail={_id:C,version:59};
        let applied={_id:C,version:56};
        await p.route(workPath,r=>reply(r,detail));
        await p.route(roomPath,r=>++roomCalls===1?r.fulfill({status:503,json:{}}):reply(r,{_id:R,story:applied}));
        const get=url=>p.evaluate(url=>fetch(url).then(r=>r.json()),url);
        await run(p,'m');
        await p.waitForFunction(k=>localStorage.getItem(k)==='59',key);
        await p.waitForTimeout(400);
        assert.equal(roomCalls,1);
        assert.equal(await popup.count(),0);
        await p.reload();
        await run(p,'m');
        await popup.waitFor();
        assert.match(await popup.innerText(),/V56.*V59/,'pair survives a failed read and reload');
        await popup.locator('button').click();
        applied={_id:C,version:59,latestVersion:61,snapshotId:'applied-59'};
        await get(roomPath);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V59.*V61/);
        await popup.locator('button').click();
        detail={_id:C,snapshotId:'published-61'};
        await get(workPath);
        await p.waitForTimeout(250);
        assert.equal(await popup.count(),0,'same update must not produce a snapshot alert');
        detail={_id:C,snapshotId:'published-62'};
        await get(workPath);
        await popup.waitFor();
        assert.match(await popup.innerText(),/버전이 달라요/);
        await popup.locator('button').click();
        assert.deepEqual(p.errors,[]);
        console.log('PASS aborted pairing, independent revision and snapshot evidence');
    }finally{await p.close();}
}

// A clean install can have only opaque editions until the drawer is mounted.
async function onboarding(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(5200);
        let count=0;
        let detail={_id:C,snapshotId:'public-B'};
        await p.route(workPath,r=>{count++;return reply(r,detail);});
        await p.route(roomPath,r=>reply(r,{_id:R,story:{_id:C,snapshotId:'applied-A'}}));
        await p.evaluate(()=>{document.cookie='access_token=; Max-Age=0; path=/';});
        await run(p,'m');
        await p.waitForTimeout(1300);
        assert.equal(count,0);
        await p.evaluate(()=>{
            document.cookie='access_token=offline-test; path=/';
            window.dispatchEvent(new Event('focus'));
        });
        const popup=p.locator(notice);
        await popup.waitFor();
        assert.equal(count,1);
        assert.match(await popup.innerText(),/버전이 달라요/);
        await popup.locator('button').click();
        await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<aside><p>업데이트 정보</p><span>V59</span></aside>'));
        await p.waitForFunction(k=>localStorage.getItem(k)==='59',key);
        assert.equal(await popup.count(),0);
        detail={_id:C,version:60};
        await p.evaluate(url=>fetch(url).then(r=>r.json()),workPath);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V59.*V60/,'an old snapshot notice cannot swallow the next edition');
        assert.deepEqual(p.errors,[]);
        console.log('PASS late login, clean install, snapshot followed by numeric versions');
    }finally{await p.close();}
}

// Some site responses only identify the work. A room can still have both
// numbers. Never mistake the room's own version or timestamp for the work's.
async function roomOnly(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(4600);
        await p.clock.install();
        let version=59, rooms=0;
        await p.route(workPath,r=>reply(r,{_id:C,updatedAt:'2026-12-25'}));
        await p.route(roomPath,r=>{
            rooms++;
            return reply(r,{_id:R,version:999,story:{_id:C,version:56,latestVersion:version}});
        });
        await run(p,'m');
        const popup=p.locator(notice);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V56.*V59/);
        await popup.locator('button').click();
        assert.equal(rooms,1);
        version=60;
        await p.clock.fastForward(121000);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V59.*V60/);
        assert.equal(rooms,2);
        assert.deepEqual(p.errors,[]);
        console.log('PASS missing public version, confirmed latest in room metadata');
    }finally{await p.close();}
}

async function reconnect(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(4500);
        await p.clock.install();
        let calls=0, rooms=0, detail={_id:C,updatedAt:'2026-12-25'};
        await p.route(workPath,r=>{calls++;return reply(r,detail);});
        await p.route(roomPath,r=>{rooms++;return reply(r,{_id:R,version:900,story:{_id:C}});});
        const online=flag=>p.evaluate(flag=>{
            Object.defineProperty(navigator,'onLine',{value:flag,configurable:true});
            window.dispatchEvent(new Event(flag?'online':'offline'));
        },flag);
        const popup=p.locator(notice);
        await p.evaluate(k=>localStorage.setItem(k,'56'),key);
        await online(false);
        await run(p,'m');
        await p.clock.fastForward(125000);
        await p.waitForTimeout(300);
        assert.equal(calls,0);
        await online(true);
        await p.waitForTimeout(1250);
        assert.equal(calls,1);
        assert.equal(rooms,1);
        assert.equal(await popup.count(),0,'no work edition can be inferred from the room revision or date');
        detail={_id:C,version:'V59'};
        await p.evaluate(url=>new Promise((resolve,reject)=>{
            const req=new XMLHttpRequest();
            req.open('GET',url);
            req.onload=()=>resolve();
            req.onerror=reject;
            req.send();
        }),workPath);
        await popup.waitFor();
        assert.match(await popup.innerText(),/V56.*V59/);
        assert.deepEqual(p.errors,[]);
        console.log('PASS offline, reconnect, no metadata, native XHR');
    }finally{await p.close();}
}

// When the initial detail carries BOTH the revision and its snapshot, a
// different snapshot on the next read is not a delayed ID for the first one.
async function taggedPair(b) {
    const p=await page(b,{path});
    try {
        p.setDefaultTimeout(4000);
        let detail={_id:C,version:59,snapshotId:'B'};
        await p.route(workPath,r=>reply(r,detail));
        await p.route(roomPath,r=>reply(r,{_id:R,story:{_id:C,version:56,snapshotId:'A'}}));
        const popup=p.locator(notice);
        await run(p,'m');
        await popup.waitFor();
        assert.match(await popup.innerText(),/V56.*V59/);
        await popup.locator('button').click();
        detail={_id:C,snapshotId:'C'};
        await p.evaluate(url=>fetch(url).then(r=>r.json()),workPath);
        await popup.waitFor();
        assert.match(await popup.innerText(),/버전이 달라요/);
        assert.deepEqual(p.errors,[]);
        console.log('PASS public revision with ID before room, later distinct snapshot');
    }finally{await p.close();}
}
