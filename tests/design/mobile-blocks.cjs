'use strict';
const assert = require('node:assert/strict');
const {browser, page, run, C, R} = require('./fixture.cjs');

async function check(b, story) {
    const p = await page(b, {width:story?390:320,height:830,path:story?'/stories/'+C+'/episodes/'+R:undefined});
    p.setDefaultTimeout(3500);
    try {
        await p.context().setOffline(true);
        await p.evaluate(story=>{
            localStorage.cmu_settings_v010_beta = JSON.stringify({
                ...JSON.parse(localStorage.cmu_settings_v010_beta),themeSkin:story,
                badgeTime:false,badgeChars:false,modelIcon:false,answerCost:false,
                wideView:false,pinsetEnabled:false,dashboard:false
            });
            const style=document.createElement('style');
            style.textContent='.wrtn-codeblock{border-radius:12px;border:1px solid #545263;margin:12px 0} .wrtn-codeblock>div{background:#282633;display:flex;align-items:center;padding:0 9px;justify-content:space-between;height:36px} .wrtn-codeblock pre{padding:10px;margin:0}';
            // The dossier and newsprint skins also push every header button to the right.
            if (!story) style.textContent+='.wrtn-codeblock>div button{margin-left:auto!important}';
            document.head.append(style);
            document.querySelector('#compose textarea').value='아직 보내지 않은 문장';
            const md=document.querySelector('[data-role=assistant] .wrtn-markdown');
            md.innerHTML='<p>“내일 다시 이곳에서 만나자.”</p>'+
                '<div class="wrtn-codeblock"><div><span>INFO</span><button id="copy">복사</button></div><pre id="status"><code>시간 · 저녁 여섯 시\n장소 · 항구\n예정 · 등대에 들르기</code></pre></div>'+
                '<p>편지 뒷면에 짧은 메모가 남아 있었다.</p><pre id="memo"><code>금요일, 3번 출구</code></pre>';
            const copy=document.querySelector('#copy');
            if (story) {
                copy.setAttribute('aria-label','복사');
                copy.style.cssText='display:flex;align-items:center;background:transparent';
                copy.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/></svg>';
            }
            copy.onclick=()=>window.copied=document.querySelector('#status').textContent;
            document.querySelector('[data-role=user] .wrtn-markdown').innerHTML='<pre>내가 작성한 글</pre>';
            document.querySelector('#sc').insertAdjacentHTML('beforeend',
                '<div id="next" data-role="assistant" data-state="streaming"><div class="wrtn-markdown"><pre>작성 중</pre></div></div>'+
                '<div id="edit" data-role="assistant" data-message-group-id="'+ 'd'.repeat(24)+'"><div class="wrtn-markdown" contenteditable="true"><pre>편집 중</pre></div></div>');
        },story);
        const reply=p.locator('[data-message-group-id][data-role=assistant]').first();
        const md=reply.locator('.wrtn-markdown'),raw=await md.textContent();
        const folds=md.getByRole('button',{name:'코드 블록 접기',exact:true});
        const expand=md.getByRole('button',{name:'코드 블록 펼치기',exact:true});
        const info=p.locator('#status'),memo=p.locator('#memo');
        await run(p,'m');
        await p.waitForTimeout(550);
        const capture=async()=>{
            if(story&&process.env.AD_SCREENSHOTS)
                await p.screenshot({path:process.env.AD_SCREENSHOTS+'/blocks.png',scale:'css'});
        };
        if(await folds.count()!==2)await capture();
        assert.equal(await folds.count(),2,'a control for each completed AI block');
        assert.equal(await p.locator('[data-role=user],#next,#edit').getByRole('button',{name:/코드 블록/}).count(),0);
        assert(await info.isVisible()&&await memo.isVisible());
        assert.equal(await md.textContent(),raw,'the answer must not include control labels');
        const checkHeader=async toggle=>{
            const [head,label,copy,fold]=await Promise.all([md.locator('.wrtn-codeblock>div'),
                md.getByText('INFO',{exact:true}),p.locator('#copy'),toggle].map(el=>el.boundingBox()));
            const gap=fold.x-copy.x-copy.width;
            assert(gap>=0&&gap<=16,'copy should sit next to the fold control, gap was '+gap+'px');
            assert(label.x-head.x<=16&&head.x+head.width-fold.x-fold.width<=20,'keep INFO left and controls right');
            assert(Math.abs(copy.y+copy.height/2-fold.y-fold.height/2)<=1,'keep both buttons on one row');
        };
        await checkHeader(folds.first());
        await folds.first().tap();
        await p.waitForTimeout(320);
        assert(!await info.isVisible()&&await memo.isVisible(),'fold only the first block');
        await checkHeader(expand);
        await capture();
        await p.locator('#copy').tap();
        assert.equal(await p.evaluate(()=>window.copied),await info.textContent());
        assert.equal(await md.textContent(),raw);
        assert(await md.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await p.evaluate(()=>document.querySelector('#status').outerHTML=document.querySelector('#status').outerHTML);
        await p.waitForTimeout(420);
        assert(!await info.isVisible(),'same answer after repaint');
        assert.equal(await expand.count(),1);
        await expand.press('Enter');
        assert(await info.isVisible());
        // During a repaint the native button can disappear before the fold button moves.
        const labelShift=await p.locator('#copy').evaluate(button=>{
            const label=button.previousElementSibling, left=label.getBoundingClientRect().left;
            button.remove();
            return label.getBoundingClientRect().left-left;
        });
        assert.equal(labelShift,0,'a title without a copy control should stay left during repaint');
        await folds.last().click();
        assert(!await memo.isVisible()&&await info.isVisible());
        await expand.press('Space');
        assert(await memo.isVisible());
        const next=p.locator('#next');
        await next.evaluate(n=>{n.dataset.messageGroupId='e'.repeat(24);});
        await p.waitForTimeout(320);
        assert.equal(await next.getByRole('button',{name:/코드 블록/}).count(),0,'still streaming');
        await next.evaluate(n=>n.dataset.state='completed');
        await next.getByRole('button',{name:'코드 블록 접기'}).waitFor();
        assert(await next.locator('pre').isVisible());
        await next.getByRole('button',{name:'코드 블록 접기'}).click();
        await next.evaluate(n=>{n.dataset.messageGroupId='f'.repeat(24);n.querySelector('pre').textContent='재생성한 답변';});
        await next.locator('pre').waitFor();
        assert.equal(await next.getByRole('button',{name:'코드 블록 접기'}).count(),1);
        await next.evaluate(n=>{
            n.insertAdjacentHTML('afterend',
                '<div id="late" data-message-author-role="assistant" data-message-group-id="'+ '7'.repeat(24)+'">'+
                '<div class="markdown-body"><button>복사</button><pre>INFO\n도착</pre></div></div>'+
                '<div id="own" data-message-author-role="user" data-message-group-id="'+ '8'.repeat(24)+'">'+
                '<div class="markdown-body"><pre>비공개 메모</pre></div><button data-cracker-model="model">모델</button></div>');
        });
        const late = p.locator('#late');
        await p.waitForTimeout(450);
        assert.equal(await late.getByRole('button',{name:'코드 블록 접기'}).count(),1,'late native author role');
        assert.equal(await p.locator('#own').getByRole('button',{name:'코드 블록 접기'}).count(),0);
        await late.evaluate(n=>n.dataset.streaming='true');
        await late.getByRole('button',{name:'코드 블록 접기'}).waitFor({state:'detached'});
        await late.evaluate(n=>delete n.dataset.streaming);
        await late.getByRole('button',{name:'코드 블록 접기'}).waitFor();
        await late.evaluate(n=>{
            n.insertAdjacentHTML('afterend',
              '<div id="svg-only" data-message-group-id="'+ '5'.repeat(24)+'"><div class="wrtn-markdown"><pre>내일 일정</pre></div>'+
              '<button><svg viewBox="0 0 24 24"><path d="M3.8 12 A9.8 9.8 0 0 1 15 3"/></svg></button></div>'+
              '<div id="stream" data-role="assistant" data-message-group-id="'+ '6'.repeat(24)+'"><div class="wrtn-markdown"><pre>도착</pre><span class="animate">…</span></div></div>');
        });
        const stream=p.locator('#stream'),svgOnly=p.locator('#svg-only');
        const controls=g=>g.getByRole('button',{name:'코드 블록 접기'});
        await p.waitForTimeout(450);
        assert.equal(await controls(stream).count(),0);
        await stream.locator('span').evaluate(el=>el.classList.remove('animate'));
        await p.waitForTimeout(450);
        assert.deepEqual([await controls(stream).count(),await controls(svgOnly).count()],[1,1],'Growing response settled and native reroll recognized');
        // Some renderers keep the same nodes and change only text or the streaming class.
        await folds.last().tap();
        await memo.evaluate(pre => { pre.querySelector('code').firstChild.data = '새 약속은 토요일'; });
        await p.waitForTimeout(420);
        if(process.env.AD_SCREENSHOTS&&!story)
            await p.screenshot({path:process.env.AD_SCREENSHOTS+'/blocks-refresh.png',scale:'css'});
        assert(await memo.isVisible(),'a changed answer must reopen even without the theme text observer');
        await late.evaluate(n=>{
            n.insertAdjacentHTML('beforebegin',
              '<div id="sgb" data-message-group-id="'+ '1'.repeat(24)+'"><div class="prose"><pre>개인 메모</pre></div>'+
              '<button data-cracker-model="model">모델</button></div>'+
              '<div id="fresh" data-role="assistant" data-message-group-id="'+ '2'.repeat(24)+'">'+
              '<div class="wrtn-markdown"><pre>새 답변</pre><span>…</span></div></div>');
            n.querySelector('.markdown-body').insertAdjacentHTML('beforeend','<span class="animate">작성 중</span>');
        });
        const sgb=p.locator('#sgb'),fresh=p.locator('#fresh');
        await controls(sgb).waitFor();
        await controls(fresh).waitFor();
        await sgb.evaluate(n=>n.dataset.sgbGroupRole='user');
        await fresh.locator('span').evaluate(el=>el.classList.add('animate'));
        await p.waitForTimeout(420);
        if(process.env.AD_SCREENSHOTS&&story) {
            await late.scrollIntoViewIfNeeded();
            await p.screenshot({path:process.env.AD_SCREENSHOTS+'/blocks-stream.png',scale:'css'});
        }
        assert.deepEqual([await controls(sgb).count(),await controls(late).count(),await controls(fresh).count()],[0,0,0],
            'no folding on a late user marker, an alternate Markdown stream, or a reused stream marker');
        await sgb.evaluate(n=>n.dataset.sgbGroupRole='assistant');
        await late.locator('span').evaluate(el=>el.classList.remove('animate'));
        await fresh.locator('span').evaluate(el=>el.classList.remove('animate'));
        for (const node of [sgb,late,fresh]) await controls(node).waitFor();
        await fresh.evaluate(n=>n.insertAdjacentHTML('afterbegin','<div class="relative mb-5 w-full"></div>'));
        await controls(fresh).waitFor();
        await fresh.locator('.relative').first().evaluate(n=>n.classList.add('items-end'));
        await controls(fresh).waitFor({state:'detached'});
        await fresh.locator('.relative').first().evaluate(n=>n.classList.remove('items-end'));
        await controls(fresh).waitFor();
        await next.getByRole('button',{name:'코드 블록 접기'}).tap();
        await p.evaluate(()=>history.pushState({},'',location.pathname.replace(/[^/]+$/,'9'.repeat(24))));
        await next.locator('pre').waitFor();
        assert.equal(await p.locator('#compose textarea').inputValue(),'아직 보내지 않은 문장');
        assert.deepEqual(p.errors,[]);
        console.log('block controls',story?'story':'character','OK');
    } finally { await p.close(); }
}
async function checkFoldRequest(b) {
    const p = await page(b);
    try {
        await p.context().setOffline(true);
        await p.evaluate(()=>{
            localStorage.cmu_settings_v010_beta = JSON.stringify({
                ...JSON.parse(localStorage.cmu_settings_v010_beta), themeSkin:false, dashboard:false,
                wideView:false, badgeChars:true, badgeTime:false, modelIcon:false, answerCost:false, pinsetEnabled:false
            });
            document.querySelector('.wrtn-markdown').innerHTML='<p>장면</p><pre id="memo"><code>첫 답변</code></pre>';
        });
        await run(p,'m');
        // A badge lookup failed at startup. Reopening a changed block shouldn't retry the badge.
        await p.waitForTimeout(4500);
        await p.locator('.cmu-code-toggle').first().tap();
        const memo = p.locator('#memo');
        await memo.waitFor({state:'hidden'});
        await p.waitForTimeout(450);
        const requests=[];
        p.on('request',req=>{if(req.url().includes('/messages')) requests.push(req.url());});
        await memo.locator('code').evaluate(el=>{el.firstChild.data='다음 답변'});
        await p.waitForTimeout(2400);
        assert(await memo.isVisible());
        assert.deepEqual(requests,[],'changing folded text must not retry badge lookups');
        console.log('changed folded text without a messages lookup OK');
    } finally { await p.close(); }
}
async function checkInfoPreference(b, story) {
    const p=await page(b,{width:story?390:320,height:830,path:story?'/stories/'+C+'/episodes/'+R:undefined});
    p.setDefaultTimeout(5000);
    try {
        await p.context().setOffline(true);
        const start=async()=>{
            await p.evaluate(story=>{
                localStorage.cmu_settings_v010_beta=JSON.stringify({
                    ...JSON.parse(localStorage.cmu_settings_v010_beta),themeSkin:story,
                    dashboard:false,wideView:false,pinsetEnabled:false,badgeTime:false,badgeChars:false,modelIcon:false,answerCost:false
                });
                const md=document.querySelector('[data-role=assistant] .wrtn-markdown');
                const block=(id,label)=>'<div class="wrtn-codeblock" id="'+id+'"><header>'+
                    (story?'<span>'+label+'</span>':label)+'<button>복사</button></header><pre><code>장소 · 자료실</code></pre></div>';
                md.innerHTML=block('info','INFO')+block('second','INFO')+block('near','INFOGRAPHIC')+'<pre id="plain">INFO\n일반 코드</pre>';
                document.querySelector('[data-role=user] .wrtn-markdown').innerHTML=block('own','INFO');
                md.closest('[data-message-group-id]').insertAdjacentHTML('afterend',
                    '<div data-role="assistant" data-message-group-id="'+ 'e'.repeat(24)+'"><div class="wrtn-markdown">'+block('older',' info ')+'</div></div>');
            },story);
            await run(p,'m');
            await p.locator('#older .cmu-code-toggle').waitFor();
            await p.waitForTimeout(300);
        };
        const body=id=>p.locator('#'+id+' pre');
        const toggle=id=>p.locator('#'+id+' .cmu-code-toggle');
        const closed=async(id,value)=>{
            assert.equal(await body(id).isVisible(),!value,id+' body');
            assert.equal(await toggle(id).getAttribute('aria-expanded'),String(!value),id+' state');
        };
        const navigate=async id=>{
            await p.evaluate(id=>history.pushState({},'',location.pathname.replace(/[^/]+$/,id)),id);
            await p.waitForTimeout(550);
            await toggle('info').waitFor();
        };
        await start();
        await closed('info',false);
        await toggle('info').tap();
        await closed('info',true);
        await closed('older',false);
        // A reused header may replace only the text node when switching renderers.
        const relabel=async text=>{
            await p.locator('#info header').evaluate((head,text)=>{
                (head.querySelector('span')||head).firstChild.data=text;
            },text);
            await p.waitForTimeout(150);
        };
        await relabel('javascript');
        await closed('second',false);
        await closed('info',false);
        await relabel('INFO');
        await closed('info',true);
        // A new comparison counter or an ordinary code sample must not move either INFO toggle.
        await p.locator('#info').evaluate(el=>el.before(Object.assign(document.createElement('pre'),{textContent:'일반 코드'})));
        await p.waitForTimeout(350);
        await closed('info',true);
        await closed('second',false);
        await p.locator('#info').evaluate(el=>el.after(Object.assign(document.createElement('button'),{textContent:'답변 비교 1/2'})));
        await p.waitForTimeout(350);
        await closed('second',false);
        await p.locator('#second').evaluate(box=>{
            const extra=box.cloneNode(true);
            extra.id='inserted';
            box.before(extra);
        });
        await p.waitForTimeout(350);
        await closed('second',false);
        await closed('inserted',true);
        const copy=p.locator('#info header button').first();
        await copy.evaluate(btn=>btn.setAttribute('aria-busy','true'));
        await p.waitForTimeout(180);
        await copy.evaluate(btn=>btn.removeAttribute('aria-busy'));
        await p.waitForTimeout(180);
        await closed('second',false);
        await p.locator('#older').evaluate((box,story)=>{
            const g=box.closest('[data-message-group-id]');
            g.dataset.state='streaming';
            // Rerolls may reuse the group id. Both variants should use the new room default.
            if (story) g.dataset.messageGroupId='f'.repeat(24);
            box.id='fresh';
            box.querySelector('code').textContent='다음 답변';
        },story);
        await toggle('fresh').waitFor({state:'detached'});
        assert(await body('fresh').isVisible());
        await p.locator('#fresh').evaluate(box=>box.closest('[data-message-group-id]').dataset.state='completed');
        await toggle('fresh').waitFor();
        await closed('fresh',true);
        await p.locator('#fresh header').evaluate(head=>head.innerHTML='<span><span>INFO</span><button>복사</button></span>');
        await p.waitForTimeout(350);
        await closed('fresh',true);
        // A reroll may clear the old answer before any new code is present.
        await toggle('fresh').tap();
        await toggle('second').tap();
        await closed('fresh',false);
        await p.locator('#fresh').evaluate(box=>{
            const md=box.closest('.wrtn-markdown');
            md.id='pending';
            md.closest('[data-message-group-id]').dataset.state='streaming';
            md.innerHTML='<p>생성 중</p>';
        });
        await p.waitForTimeout(350);
        await p.locator('#pending').evaluate(md=>{
            md.closest('[data-message-group-id]').dataset.state='completed';
            md.innerHTML='<div id="fresh" class="wrtn-codeblock"><header>INFO<button>복사</button></header><pre>새 답변</pre></div>';
        });
        await toggle('fresh').waitFor();
        await closed('fresh',true);
        await toggle('near').tap();
        await toggle('near').tap();
        await p.reload();
        await start();
        await closed('info',true);
        await closed('older',true);
        await closed('near',false);
        assert(await p.locator('#plain').isVisible());
        assert.equal(await toggle('own').count(),0);
        await navigate('9'.repeat(24));
        await closed('info',false);
        await navigate(R);
        await closed('info',true);
        await toggle('info').press('Enter');
        await closed('info',false);
        await p.locator('#older pre').evaluate(pre=>pre.outerHTML=pre.outerHTML);
        await p.waitForTimeout(350);
        await closed('older',true);
        await p.reload();
        await start();
        await closed('info',false);
        await closed('older',false);
        assert.deepEqual(p.errors,[]);
        console.log('INFO room preference',story?'story':'character','OK');
    } finally { await p.close(); }
}
(async()=>{const b=await browser();try{await checkFoldRequest(b);await check(b,true);await check(b,false);await checkInfoPreference(b,true);await checkInfoPreference(b,false);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
