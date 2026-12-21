// Android Back keeps the contenteditable focused. An IME resize can still
// arrive after tapping Wish in the composer's toolbar.
const assert = require('node:assert/strict');
const { browser, page, run } = require('./fixture.cjs');
const overlay = '#wish-rp-root > .m3-overlay';
const input = '.__chat_input_textarea';
const draft = '한글 초안 보존';
const resize = (p, height) => p.evaluate(async h => {
    visualViewport.height = h;
    visualViewport.dispatchEvent(new Event('resize'));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}, height);
async function closePanel(p) {
    await p.locator(overlay + ' [data-act="closePanel"]').tap({ timeout: 10000 });
    await p.waitForSelector(overlay, { state: 'detached', timeout: 10000 });
}
async function check(b, mode) {
    const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
    try {
        await p.evaluate(text => {
            Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 10) Mobile EdgA/159.0' });
            Object.defineProperties(screen, { height: { value: 960 }, width: { value: 412 } });
            Object.defineProperties(visualViewport, {
                width: { value: 411.42856 }, height: { value: 759.619, writable: true }
            });
            Object.defineProperty(navigator, 'virtualKeyboard', { value: Object.assign(new EventTarget(), {
                overlaysContent: false, boundingRect: new DOMRect(0, 406, 411, 353)
            }) });
            const host = document.createElement('div'), box = document.querySelector('#compose');
            host.style.cssText = 'position:absolute;bottom:-0.6px;width:100%;padding:28px 0;overflow-y:scroll';
            box.before(host);
            host.append(box);
            box.style.cssText = 'margin:0 auto!important;height:255px';
            box.setAttribute('data-sgb-input-box', '1');
            const editor = document.createElement('div');
            editor.className = '__chat_input_textarea ProseMirror';
            editor.contentEditable = 'true';
            editor.style.height = '104px';
            editor.textContent = text;
            box.querySelector('textarea').replaceWith(editor);
            document.querySelector('#sc .wrtn-markdown').style.height = '1400px';
        }, draft);
        if (mode !== 'rp') await run(p, 'm');
        if (mode !== 'mobile') {
            await run(p, 'rp');
            await p.waitForFunction(() => document.documentElement.hasAttribute('data-wish-rp-manager-ready'));
            if (!await p.locator(overlay).count())
                await p.evaluate(() => document.dispatchEvent(new Event('wish-rp-manager:open')));
            await closePanel(p);
        }
        const editor = p.locator(input);
        await editor.tap();
        assert.ok(await editor.evaluate(el => el === document.activeElement));
        if (mode !== 'rp') {
            await resize(p, 405.33334);
            assert.equal(await p.locator('[data-cmu-keyboard-dock]:popover-open').count(), 1);
        }
        if (mode === 'both') {
            await resize(p, 759.619);
            assert.ok(await editor.evaluate(el => el === document.activeElement), 'Back should keep focus');
            await p.locator('#chud-wish-manager-btn').tap({ timeout: 10000 });
        } else if (mode === 'mobile') {
            // A previous version of Wish opens without moving focus.
            await p.evaluate(() => {
                const root = document.createElement('div');
                root.id = 'wish-rp-root';
                root.innerHTML = '<div class="m3-overlay"><div class="m3-shell" role="dialog"></div></div>';
                document.body.append(root);
            });
        } else {
            await p.evaluate(() => document.dispatchEvent(new Event('wish-rp-manager:open')));
        }
        await p.waitForSelector(overlay, { state: 'attached', timeout: 3000 });
        await resize(p, 405.33334);
        await p.waitForTimeout(420);
        const info = await p.evaluate(() => ({
            chatFocused: document.activeElement.matches('.__chat_input_textarea'),
            docked: !!document.querySelector('[data-cmu-keyboard-composer],[data-cmu-keyboard-dock],[data-cmu-keyboard-transcript]'),
            top: !!document.elementFromPoint(190, 254)?.closest('#wish-rp-root')
        }));
        console.log(mode, info);
        assert.equal(info.docked, false, 'no chat popover or transcript resize while Wish is open');
        if (mode !== 'mobile') {
            assert.equal(info.chatFocused, false, 'release Android chat keyboard');
            assert.ok(info.top, 'the manager must receive touches over the old editor position');
            // A manager repaint removes unowned nodes appended to the shell.
            // Exercise the actual search field through an IME resize.
            await p.locator(overlay + ' .m3-headtools [data-act="search"]').tap({ timeout: 10000 });
            const field = p.locator('#wish-rp-root .wish-dlg-layer input[data-bind="ui.search"]');
            await field.focus({ timeout: 10000 });
            await p.keyboard.insertText('검색');
            await resize(p, 390);
            assert.ok(await field.evaluate(el => el === document.activeElement), 'search must keep focus');
            assert.equal(await field.inputValue(), '검색');
            await resize(p, 759.619);
            await p.locator('#wish-rp-root .wish-dlg-layer .m3-dialog header [data-act="closeDlg"]').tap({ timeout: 10000 });
            await field.waitFor({ state: 'detached', timeout: 10000 });
            await closePanel(p);
        } else {
            await resize(p, 759.619);
            await p.evaluate(() => document.querySelector('#wish-rp-root').remove());
        }
        assert.equal(await editor.textContent(), draft);
        if (mode !== 'rp') {
            await editor.tap();
            await resize(p, 405.33334);
            const bottom = await p.locator('#compose').evaluate(el => el.getBoundingClientRect().bottom);
            assert.ok(Math.abs(bottom - 474.86) < 1, 'correct again after closing Wish, got ' + bottom);
        }
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
(async () => {
    const b = await browser();
    try {
        for (const mode of (process.argv.length > 2 ? process.argv.slice(2) : ['both', 'rp', 'mobile'])) {
            try { await check(b, mode); }
            catch (error) { console.error(mode, error); process.exitCode = 1; }
        }
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
