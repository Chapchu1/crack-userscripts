const assert = require('node:assert/strict');
const { browser, page, run, R } = require('./fixture.cjs');

const key = 'cmu_chat_draft_v2:' + R;
const selector = '#compose .__chat_input_textarea';
const stored = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);

function replaceEditor(el, afterCommit) {
    const swap = () => {
        const next = el.cloneNode(false);
        if (next.tagName === 'TEXTAREA') next.value = '';
        el.replaceWith(next);
        next.focus();
        window.didRemount = true;
    };
    if (!afterCommit) return swap();
    el.addEventListener('compositionend', () => {
        window.committed = [el.value ?? el.textContent, JSON.parse(localStorage.getItem(afterCommit)).text];
        setTimeout(swap, 0);
    }, { once: true });
}

async function remount(b, rich) {
    const p = await page(b);
    try {
        const editor = p.locator(selector);
        if (rich) await editor.evaluate(el => {
            const div = document.createElement('div');
            div.className = el.className + ' ProseMirror';
            div.contentEditable = 'true';
            el.replaceWith(div);
        });
        await run(p, 'm');
        const value = () => rich ? editor.textContent() : editor.inputValue();
        const cdp = await p.context().newCDPSession(p);
        const compose = text => cdp.send('Input.imeSetComposition', {
            text, selectionStart: text.length, selectionEnd: text.length
        });
        await editor.focus();
        await p.keyboard.insertText('오늘');
        await p.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.text === '오늘', key, { timeout: 12000 });
        await compose('ㅇ');
        await compose('으');
        await compose('은');
        await editor.evaluate(replaceEditor, key);
        await p.keyboard.insertText('은');
        assert.deepEqual(await p.evaluate(() => window.committed), ['오늘은', '오늘']);
        await p.waitForFunction(sel => {
            const el = document.querySelector(sel);
            return window.didRemount && (el.value ?? el.textContent) === '오늘은';
        }, selector, { timeout: 5000 });
        assert.equal(await value(), '오늘은', 'remount before autosave lost the last syllable');
        assert.equal((await stored(p)).text, '오늘은');

        // Keep composing straight through a remount, before the normal delayed restore.
        await editor.focus();
        await compose('ㄴ');
        await compose('날');
        await p.keyboard.insertText('날');
        await editor.evaluate(replaceEditor);
        await compose('ㅆ');
        await compose('씨');
        await p.keyboard.insertText('씨');
        await p.waitForTimeout(650);
        assert.equal(await value(), '오늘은날씨', 'fast typing after a remount lost the sentence');
        assert.equal((await stored(p)).text, '오늘은날씨', 'next syllable replaced the saved draft');

        for (const initial of [' ', '새 문장']) {
            await editor.evaluate((el,initial)=>{
                const next=el.cloneNode(false);
                if (next.tagName==='TEXTAREA') next.value=initial;
                else next.textContent=initial;
                el.replaceWith(next);
                next.focus();
            },initial);
            await p.waitForTimeout(350);
            assert.equal(await value(), initial, 'keep prefilled replacement');
        }
        await editor.fill('');
        await editor.evaluate(replaceEditor);
        await p.waitForTimeout(850);
        assert.equal(await value(), '', 'an intentional deletion must stay deleted');
        assert.equal(await stored(p), null);
        if (rich) {
            // The first message page can remain stale for a second after send.
            const message = { id: 'new', role: 'user', content: '보낸 글', createdAt: Date.now() };
            await p.route('**/messages?*', r => r.fulfill({
                json: { result: 'SUCCESS', data: { messages: Date.now() - message.createdAt > 1100 ? [message] : [] } }
            }));
            await editor.fill(message.content);
            await editor.dispatchEvent('keydown', { key: 'Enter' });
            assert.equal((await stored(p)).pendingSend, true);
            await editor.evaluate(replaceEditor);
            await p.waitForFunction(k => !localStorage.getItem(k), key, { timeout: 10000 });
            assert.equal(await value(), '', 'a confirmed message must stay sent after remount');
            assert.equal(await stored(p), null);
        }
        // The message query can finish before the site clears the old editor.
        const sent = { id:'later', role:'user', content:'전송 확인됨' };
        await p.route('**/messages?*',r=>r.fulfill({json:{result:'SUCCESS',data:{messages:sent.createdAt?[sent]:[]}}}));
        await editor.fill(sent.content);
        await p.locator('#compose button[aria-label="전송"]').tap();
        sent.createdAt = Date.now();
        assert.equal((await stored(p)).pendingSend,true);
        await p.waitForFunction(k=>!localStorage.getItem(k),key,{timeout:5000});
        await editor.evaluate(replaceEditor);
        await p.waitForTimeout(350);
        assert.equal(await value(),'','confirmed message must not be reinserted');

        await p.keyboard.insertText('첫 번째 방의 초안');
        const other = 'd'.repeat(24);
        await p.evaluate(id=>history.pushState({},'',location.pathname.replace(/[^/]+$/,id)),other);
        await editor.evaluate(replaceEditor);
        await compose('ㅎ');
        await p.keyboard.insertText('한');
        await p.waitForTimeout(750);
        assert.equal(await value(),'한');
        assert.equal((await stored(p)).text,'첫 번째 방의 초안');
        assert.equal(await p.evaluate(id=>JSON.parse(localStorage.getItem('cmu_chat_draft_v2:'+id))?.text,other),'한');
        // A client-side navigation can also retain the focused DOM node.
        const last='e'.repeat(24);
        await editor.evaluate((el,id)=>{
            history.replaceState({},'',location.pathname.replace(/[^/]+$/,id));
            if (el.tagName==='TEXTAREA') el.value='';
            else el.textContent='';
        },last);
        await compose('ㄷ');
        await p.keyboard.insertText('두');
        await p.waitForTimeout(750);
        assert.equal(await value(),'두');
        assert.equal(await p.evaluate(id=>JSON.parse(localStorage.getItem('cmu_chat_draft_v2:'+id))?.text,other),'한');
        assert.equal(await p.evaluate(id=>JSON.parse(localStorage.getItem('cmu_chat_draft_v2:'+id))?.text,last),'두');
        assert.deepEqual(p.errors, []);
        console.log(rich ? 'ProseMirror' : 'textarea', 'draft checks passed');
    } finally { await p.close(); }
}

// A composer counter update must not dirty badges on unrelated past messages.
async function typingStyles(b) {
    const p = await page(b);
    try {
        await p.context().setOffline(true);
        await run(p, 'm');
        const editor = p.locator(selector);
        await editor.focus();
        await p.keyboard.insertText('아까 하던 이야기');
        await p.waitForTimeout(850);
        await editor.evaluate(el => {
            const counter = document.createElement('span');
            counter.textContent = String(el.value.length);
            el.after(counter);
            el.addEventListener('input', () => { counter.textContent = String(el.value.length); });
            const badge = document.createElement('span');
            badge.id = 'old-badge';
            badge.className = 'cmu-message-badge';
            badge.textContent = '120자';
            document.querySelector('[data-role=assistant]').append(badge);
        });
        await p.locator('#old-badge').waitFor({state:'attached'});
        await p.waitForTimeout(300);
        const cdp = await p.context().newCDPSession(p);
        const records = [];
        cdp.on('Tracing.dataCollected', ({value}) => records.push(...value));
        const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
        await cdp.send('Tracing.start', {
            categories:'devtools.timeline,disabled-by-default-devtools.timeline.invalidationTracking'
        });
        for (const text of ['ㅎ','하','한'])
            await cdp.send('Input.imeSetComposition', {text, selectionStart:1, selectionEnd:1});
        await p.keyboard.insertText('한');
        await p.waitForTimeout(100);
        await cdp.send('Tracing.end');
        await done;
        assert.equal(await editor.inputValue(), '아까 하던 이야기한');
        assert.equal(await p.locator('#old-badge').count(), 1);
        assert(records.some(e=>e.name==='StyleRecalcInvalidationTracking'), 'missing style trace');
        const badges = records.filter(e=>e.name==='StyleInvalidatorInvalidationTracking' &&
            e.args.data.nodeName?.includes('old-badge') && e.args.data.selectorPart==='span');
        assert.equal(badges.length,0,'typing recalculated an unrelated message badge');
        assert.deepEqual(p.errors,[]);
        console.log('typing without badge style invalidation passed');
    } finally { await p.close(); }
}

(async () => {
    const b = await browser();
    try {
        await typingStyles(b);
        await remount(b, true);
        await remount(b, false);
        console.log('Korean draft remount checks passed');
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
