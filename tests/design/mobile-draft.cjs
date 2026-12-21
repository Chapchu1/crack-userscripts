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
        assert.deepEqual(p.errors, []);
        console.log(rich ? 'ProseMirror' : 'textarea', 'draft checks passed');
    } finally { await p.close(); }
}

(async () => {
    const b = await browser();
    try {
        await remount(b, true);
        await remount(b, false);
        console.log('Korean draft remount checks passed');
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
