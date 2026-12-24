// Offline work revision notices. The site may mount the drawer closed and
// replace only a text node. No site account or external work is contacted.
const assert = require('node:assert/strict');
const {browser,page,run,C,R} = require('./fixture.cjs');
const path = '/stories/'+C+'/episodes/'+R, notice = '#cmu-work-update';
const key = 'cmu:work-update:v1:stories:'+C;
(async()=>{
    const b=await browser();
    try {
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
