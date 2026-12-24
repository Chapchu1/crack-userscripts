// Offline replica of a mobile note with a persistent header, nested scroll
// region and native save action. Check the visible editor, not scrollHeight.
const assert = require('node:assert/strict');
const { browser, page, run, C, R } = require('./fixture.cjs');
const path = '/stories/' + C + '/episodes/' + R;
const initial = '기억할 내용과 약속\n'.repeat(24);
const tick = p => p.waitForTimeout(180);
async function viewport(p, height, top = 0) {
    await p.evaluate(({height, top}) => {
        Object.defineProperties(visualViewport, {
            height: {configurable:true, value:height},
            offsetTop: {configurable:true, value:top}
        });
        for (const type of ['resize','scroll']) visualViewport.dispatchEvent(new Event(type));
    }, {height, top});
    await tick(p);
}
async function mount(p, nested = true) {
    await p.evaluate(({initial,nested})=>{
        const d = document.createElement('div');
        d.id='note'; d.role='dialog'; d.dataset.state='open';
        const fields = '<div class="fields"><textarea id="original" maxlength="500" placeholder="잊으면 안 되는 중요한 내용"></textarea>' +
            '<div class="line"><label>유저노트 2000자 확장 <input type="checkbox"></label><span>235/500</span></div></div>';
        d.innerHTML = '<div class="head"><h2>유저노트</h2><button type="button" aria-label="닫기">×</button></div>' +
            '<p data-radix-dialog-description>이 채팅방에서 반드시 기억해 줬으면 하는 내용을 적어주세요</p>' +
            (nested?'<div class="scroller"><div class="wrap">'+fields+'</div></div>':fields) +
            '<div class="foot"><button id="save">수정</button></div>';
        if (!nested) {
            d.querySelector('p').removeAttribute('data-radix-dialog-description');
            d.querySelector('#original').parentNode.insertAdjacentHTML('beforebegin','<div style="overflow:auto"></div>');
        }
        window.initialFields=d.querySelector('.fields').cloneNode(true);
        document.body.append(d);
        window.original = d.querySelector('textarea');
        original.value=initial;
        window.saved=[];
        d.querySelector('#save').onclick=()=>saved.push(original.value);
    },{initial,nested});
    await p.waitForSelector('#note.cmu-memory-dialog');
    await tick(p);
}
async function measure(p) {
    return p.evaluate(()=>{
        const q = sel => document.querySelector('#note '+sel);
        const field = [...document.querySelectorAll('#note textarea')].find(n=>n.getClientRects().length);
        const style = getComputedStyle(field);
        const r = field.getBoundingClientRect();
        const vv = visualViewport;
        let y = vv.offsetTop, end = y+vv.height;
        const boxes = [];
        for (let n=field.parentElement; n && n!==document.body; n=n.parentElement) {
            const a=n.getBoundingClientRect();
            if(getComputedStyle(n).overflowY!=='visible') {
                y=Math.max(y,a.top);
                end=Math.min(end,a.bottom);
            }
            boxes.push([n.id||n.className,Math.round(a.height),n.scrollHeight-n.clientHeight,n.scrollTop]);
        }
        const action = q(field.id==='original'?'#save':'.cmu-notes-back').getBoundingClientRect();
        const visible = Math.round(Math.min(r.bottom,end)-Math.max(r.top,y));
        return {visible, height:Math.round(r.height), lines:Math.floor((visible-parseFloat(style.paddingTop)-
            parseFloat(style.paddingBottom)-2)/parseFloat(style.lineHeight)), boxes,
            save:action.height>0 && action.bottom<=vv.offsetTop+vv.height+1 && action.top>=r.bottom-1,
            width:r.width, font:parseFloat(style.fontSize), focus:field===document.activeElement};
    });
}
async function check(p, name, minimum) {
    const m=await measure(p);
    console.log(name,JSON.stringify(m));
    assert.ok(m.focus, name+' editor keeps input focus');
    assert.ok(m.visible>=m.height-1, name+' editor clipped by an ancestor');
    assert.ok(m.lines>=minimum, name+' needs at least '+minimum+' full lines');
    assert.ok(m.save && m.font>=15 && m.width>=280, name+' save, font and width');
}
async function test(b) {
    const p = await page(b,{path,width:411,height:759,dpr:2.625});
    try {
        p.setDefaultTimeout(5000);
        await p.addStyleTag({content:`
          #note{background:white;color:#222;padding:22px;gap:16px}
          #note .head,#note .line{display:flex;align-items:center;justify-content:space-between}
          #note .head{min-height:50px}#note h2{margin:0}#note .line{min-height:40px;font-size:13px}
          #note .scroller{overflow-y:auto;max-height:52dvh}
          #note .wrap{padding:0 12px}#note .foot{padding:20px 12px}
          #note .fields{display:flex;flex-direction:column}
        `});
        await p.evaluate(()=>{document.cookie='__w_id=offline; path=/'});
        await p.route('https://crack-api.wrtn.ai/crack-gen/v3/chats/'+R,r=>r.fulfill({
            json:{result:'SUCCESS',data:{story:{userNote:{content:initial,isExtend:false}}}}
        }));
        await run(p,'m');
        if (process.env.NOTE_MIX) {
            await p.addScriptTag({path:require.resolve('dexie')});
            await p.addScriptTag({content:require('node:fs').readFileSync('wish-rp-suite.user.js','utf8')});
            await p.waitForFunction(()=>document.documentElement.hasAttribute('data-wish-rp-manager-ready'));
        }
        await mount(p);
        console.log('full',JSON.stringify(await measure(p)));
        await p.locator('#original').focus();
        await p.evaluate(()=>{original.setSelectionRange(74,74); original.scrollIntoView({block:'center'});});
        await viewport(p,404);
        await check(p,'visual-only',8);
        assert.deepEqual(await p.evaluate(()=>[original.value,original.selectionStart]),[initial,74]);
        // A render of the same nodes can replace className without changing the draft.
        await p.evaluate(()=>{
            original.className='edited';
            document.querySelector('#note .wrap').className='wrap active';
        });
        await tick(p);
        await check(p,'site class update',8);
        assert.deepEqual(await p.evaluate(()=>[original.value,original.selectionStart]),[initial,74]);
        const original = p.locator('#original');
        const capture = name => process.env.AD_SCREENSHOTS
            ? p.screenshot({path:process.env.AD_SCREENSHOTS+'/'+name+'.png',scale:'css'}) : null;
        await capture('note-open');
        const controls = () => p.evaluate(()=>{
            const q = n => document.querySelector('#note '+n);
            const r=q('.cmu-notes-tabs').getBoundingClientRect();
            const active=q('.cmu-notes-info').getBoundingClientRect();
            const editor=[...document.querySelectorAll('#note textarea')].find(t=>t.getClientRects().length);
            const e=editor.getBoundingClientRect();
            return r.width>=65 && r.right<=active.left+1 && active.bottom<=e.top+1 &&
                q('.cmu-notes-import').getBoundingClientRect().right<=q('.cmu-notes-strip').getBoundingClientRect().right+2 &&
                (editor.id!=='original'||q('.line').getBoundingClientRect().top>=e.bottom+5);
        });
        assert.ok(await controls(), 'tabs, import, extension switch remain accessible');
        await p.keyboard.insertText('약속');
        const expected=initial.slice(0,74)+'약속'+initial.slice(74);
        await viewport(p,397,51);
        await check(p,'panned',8);
        assert.ok(await p.evaluate(()=>{
            const r = document.querySelector('#note').getBoundingClientRect();
            return r.top>=visualViewport.offsetTop && r.bottom<=visualViewport.offsetTop+visualViewport.height;
        }));
        await viewport(p,759);
        await check(p,'keyboard dismissed',10);
        assert.deepEqual(await p.evaluate(()=>[original.value,original.selectionStart]),[expected,76]);
        // Place the caret low in the expanded editor. These short lines
        // cannot wrap at either width. No keypress should be required to see it.
        await original.evaluate(t=>t.setSelectionRange(0,0));
        for(let i=0;i<12;i++) await p.keyboard.press('ArrowDown');
        const caret = () => original.evaluate(t=>{
            const css=getComputedStyle(t), lines=t.value.slice(0,t.selectionStart).split('\n').length;
            const bottom=lines*parseFloat(css.lineHeight)+parseFloat(css.paddingTop)-t.scrollTop;
            return {at:t.selectionStart, visible:bottom<=t.clientHeight+1 && bottom>=parseFloat(css.lineHeight)-1};
        });
        const before=await caret();
        assert.ok(before.visible);
        await viewport(p,404);
        await check(p,'reopened without blur',8);
        assert.deepEqual(await caret(),before,'caret stays visible on keyboard shrink');
        await original.evaluate(t=>{t.scrollTop=0;});
        await viewport(p,404,32);
        assert.equal(await original.evaluate(t=>t.scrollTop),0,'do not recenter on view panning');
        await p.locator('#save').click();
        assert.deepEqual(await p.evaluate(()=>saved),[expected]);
        await p.locator('.cmu-notes-tabs button').nth(1).click();
        const preset=p.locator('.cmu-notes-editor');
        await preset.focus();
        await check(p,'preset',8);
        await preset.fill('모델별 메모');
        await p.waitForTimeout(340);
        await capture('note-preset');
        assert.ok(await controls(),'preset count and tabs');
        await p.locator('.cmu-notes-back').click();
        assert.equal(await original.inputValue(),expected);
        await p.locator('.cmu-notes-tabs button').nth(1).click();
        assert.equal(await preset.inputValue(),'모델별 메모');
        await p.locator('.cmu-notes-back').click();
        await p.locator('#note input[type=checkbox]').check();
        await p.evaluate(()=>{original.maxLength=2000;});
        await original.fill('한글 입력\n'.repeat(300));
        await original.press('End');
        const pos=await original.evaluate(t=>t.selectionStart);
        await viewport(p,410,5);
        assert.equal(await original.evaluate(t=>t.selectionStart),pos);
        await viewport(p,759);
        await p.evaluate(()=>{delete visualViewport.height;delete visualViewport.offsetTop;});
        await p.setViewportSize({width:360,height:390});
        await tick(p);
        await check(p,'layout resize',7);
        assert.equal((await original.inputValue()).length,1800);
        await p.setViewportSize({width:730,height:210});
        await tick(p);
        await p.locator('#save').click();
        assert.equal(await p.evaluate(()=>saved.at(-1).length),1800);
        await p.setViewportSize({width:411,height:759});
        await tick(p);
        await p.evaluate(()=>{
            const box=document.querySelector('#note .fields');
            // React remounts its own markup without any injected model controls.
            box.replaceWith(window.initialFields.cloneNode(true));
            window.original=document.querySelector('#note textarea#original');
        });
        await tick(p);
        await original.focus();
        await viewport(p,404);
        await check(p,'remount',8);
        assert.equal(await p.locator('.cmu-notes-strip').count(),1);
        await p.evaluate(()=>cmu.setSettingFromQ('userNoteUi',false));
        await tick(p);
        assert.equal(await p.locator('#note:is(.cmu-memory-dialog,[data-cmu-note-fit]),.cmu-note-field,.cmu-note-stack').count(),0);
        await p.evaluate(()=>{cmu.setSettingFromQ('userNoteUi',true);document.querySelector('#note').remove();});
        await tick(p);
        await mount(p,false);
        await original.focus();
        await check(p,'direct wrapper',8);
        await p.evaluate(()=>{document.querySelector('#note').remove();cmu.setSettingFromQ('modeNotes',false);});
        await tick(p);
        await mount(p);
        await original.focus();
        await check(p,'without model tabs',8);
        await p.evaluate(()=>{
            document.querySelector('#note').remove();
            document.body.insertAdjacentHTML('beforeend','<div role="dialog" id="memory"><h2>요약메모리</h2><div><textarea maxlength="300"></textarea></div></div>');
        });
        await p.waitForSelector('#memory.cmu-memory-dialog[data-cmu-memory-kind="memory"]');
        assert.equal(await p.locator('[data-cmu-note-fit],.cmu-note-field,.cmu-note-stack').count(),0);
        assert.deepEqual(p.errors,[]);
    } finally {await p.close();}
}
(async()=>{const b=await browser();try{await test(b);}finally{await b.close();}})()
    .catch(e=>{console.error(e);process.exitCode=1;});
