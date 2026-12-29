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
async function checkToolbar(b) {
    const p = await page(b);
    try {
        await p.context().setOffline(true);
        await run(p, 'm');
        await run(p, 'rp');
        await closePanel(p);
        const panel = p.locator(overlay + ' .m3-shell');
        const launcher = p.locator('#chud-wish-manager-btn');
        const editor = p.locator('#compose textarea');
        await launcher.waitFor({ timeout: 10000 });
        await editor.fill(draft);
        for (const from of [p.locator('#compose [aria-label="전송"]'), editor]) {
            await from.focus();
            assert.ok(await from.evaluate(el => el === document.activeElement));
            await launcher.tap({ timeout: 10000 });
            await panel.waitFor({ timeout: 10000 });
            assert.ok(await panel.evaluate(el => el.contains(document.activeElement)),
                'opening Wish from the toolbar must move focus off the hidden chat control');
            for (const key of ['Shift+Tab', 'Tab']) {
                await p.keyboard.press(key);
                assert.ok(await panel.evaluate(el => el.contains(document.activeElement)));
            }
            // Open a sheet without a designated input. Repeated Enter must not
            // reach the preview button underneath it.
            await panel.locator('[data-act="preview"]').first().focus();
            await p.keyboard.press('Enter');
            const dialogs = p.locator('#wish-rp-root > .wish-dlg-layer > .m3-dialog');
            await dialogs.first().waitFor();
            await p.waitForTimeout(350);
            if (process.env.AD_SCREENSHOTS) await p.screenshot({path:process.env.AD_SCREENSHOTS+'/preview.png',scale:'css'});
            const inPreview = await dialogs.first().evaluate(el=>el.contains(document.activeElement));
            await p.keyboard.press('Enter');
            await p.waitForTimeout(350);
            assert.deepEqual([inPreview, await dialogs.count()], [true, 1]);
            await p.keyboard.press('Escape');
            await dialogs.first().waitFor({state:'detached'});
            await panel.locator('[data-act=nav][data-arg=ai]:visible').first().tap();
            await panel.locator('[data-act=usageLedger]').first().focus();
            await p.keyboard.press('Enter');
            const ledger=dialogs.first();
            await ledger.locator('[data-approved-view] button').first().waitFor({state:'attached'});
            await p.keyboard.press('Tab');
            const active=()=>ledger.locator('[data-approved-view]').evaluate(el=>el.shadowRoot.activeElement?.outerHTML.slice(0,110));
            const first=await active();
            assert.ok(first,'Tab must reach the ledger inside the open sheet');
            await p.keyboard.press('Shift+Tab');
            assert.ok(await active());
            await p.keyboard.press('Tab');
            assert.equal(await active(),first);
            await p.keyboard.press('Escape');
            await ledger.waitFor({state:'detached'});
            await closePanel(p);
            assert.equal(await editor.inputValue(), draft);
        }
        assert.deepEqual(p.errors, []);
        console.log('Wish toolbar focus OK');
    } finally { await p.close(); }
}
async function check(b, mode) {
    if (mode === 'toolbar') return checkToolbar(b);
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
            const manager = p.locator(overlay + ' .m3-shell');
            const tabInside = async (panel, key) => {
                await p.keyboard.press(key);
                assert.ok(await panel.evaluate(el => el.contains(document.activeElement)),
                    key + ' must keep focus inside the top Wish dialog');
            };
            // Backward from the shell previously focused the obscured Send button.
            await tabInside(manager, 'Shift+Tab');
            await tabInside(manager, 'Tab');
            await tabInside(manager, 'Shift+Tab');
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
            const sheet = p.locator('#wish-rp-root .wish-dlg-layer .m3-dialog');
            const close = sheet.locator('header [data-act="closeDlg"]');
            await close.focus();
            await tabInside(sheet, 'Shift+Tab');
            await tabInside(sheet, 'Tab');
            assert.ok(await close.evaluate(el => el === document.activeElement));
            await tabInside(sheet, 'Tab');
            assert.ok(await field.evaluate(el => el === document.activeElement));
            await close.tap({ timeout: 10000 });
            await field.waitFor({ state: 'detached', timeout: 10000 });
            await tabInside(manager, 'Tab');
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
        for (const mode of (process.argv.length > 2 ? process.argv.slice(2) : ['both', 'rp', 'mobile', 'toolbar'])) {
            try { await check(b, mode); }
            catch (error) { console.error(mode, error); process.exitCode = 1; }
        }
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
