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
            document.head.append(style);
            document.querySelector('#compose textarea').value='아직 보내지 않은 문장';
            const md=document.querySelector('[data-role=assistant] .wrtn-markdown');
            md.innerHTML='<p>“내일 다시 이곳에서 만나자.”</p>'+
                '<div class="wrtn-codeblock"><div><span>INFO</span><button id="copy">복사</button></div><pre id="status"><code>시간 · 저녁 여섯 시\n장소 · 항구\n예정 · 등대에 들르기</code></pre></div>'+
                '<p>편지 뒷면에 짧은 메모가 남아 있었다.</p><pre id="memo"><code>금요일, 3번 출구</code></pre>';
            document.querySelector('#copy').onclick=()=>window.copied=document.querySelector('#status').textContent;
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
        await folds.first().tap();
        await p.waitForTimeout(320);
        assert(!await info.isVisible()&&await memo.isVisible(),'fold only the first block');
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
        await next.getByRole('button',{name:'코드 블록 접기'}).tap();
        await p.evaluate(()=>history.pushState({},'',location.pathname.replace(/[^/]+$/,'9'.repeat(24))));
        await next.locator('pre').waitFor();
        assert.equal(await p.locator('#compose textarea').inputValue(),'아직 보내지 않은 문장');
        assert.deepEqual(p.errors,[]);
        console.log('block controls',story?'story':'character','OK');
    } finally { await p.close(); }
}
(async()=>{const b=await browser();try{await check(b,true);await check(b,false);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
