// Android Back leaves the chat editor focused. Use the same editor for all
// openings and measure the painted box after each real userscript layout.
const assert = require('node:assert/strict');
const { browser, page, run } = require('./fixture.cjs');
const firstPan = 4.5714287757873535; // 12 physical pixels at 2.625 DPR

// The keyboard stays up while Edge pans to a new line. A fixed element's
// client rect is relative to the layout viewport, not the visible screen.
async function enterLines(p, bottom) {
    const measure = async (pan, height = 405.33334) => p.evaluate(async ({ pan, height }) => {
        const v = visualViewport, changed = height !== v.height;
        v.offsetTop = pan;
        v.height = height;
        v.dispatchEvent(new Event(changed ? 'resize' : 'scroll'));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = document.querySelector('#compose').getBoundingClientRect();
        const port = document.querySelector('[data-cmu-keyboard-transcript]').getBoundingClientRect();
        return { bottom: box.bottom - v.offsetTop, height: box.height, gap: box.top - port.bottom,
            atEdit: document.activeElement.bottomAtEdit };
    }, { pan, height });
    const editor = p.locator('.__chat_input_textarea');
    await editor.evaluate(input => {
        input.innerHTML = '<div>첫 줄</div>';
        getSelection().collapse(input.lastChild, 1);
        input.style.cssText = 'line-height:25.6px;height:auto;padding-bottom:12px;min-height:40px;max-height:126.4px;overflow-y:auto';
        const box = input.closest('#compose');
        box.style.height = 'auto';
        input.addEventListener('input', () => {
            // Inspect before ResizeObserver can schedule a correction for the next frame.
            input.bottomAtEdit = box.getBoundingClientRect().bottom - visualViewport.offsetTop;
        });
    });
    const start = await measure(0);
    for (const [key, pan] of [['Enter', firstPan], ['Enter', firstPan], ['Enter', 12], ['Enter', 24],
        ['Enter', 24], ['Backspace', 12], ['Backspace', 0]]) {
        await p.keyboard.press(key);
        const state = await measure(pan);
        console.log('line edit', key, pan, state);
        assert.ok(state.height > start.height + 20, 'the editor should grow with its content');
        assert.ok(Math.abs(state.bottom - bottom) < 1, 'visible bottom changed after ' + key + ': ' + state.bottom);
        assert.ok(Math.abs(state.atEdit - bottom) < 1, 'line growth displaced the controls before resize: ' + state.atEdit);
        assert.ok(state.gap >= 0, 'history should stay above the growing composer');
        assert.ok(await editor.evaluate(input => input === document.activeElement && input.innerText.includes('첫 줄')));
    }
    assert.ok((await measure(24, 358)).bottom <= 358, 'real keyboard growth still wins during a pan');
    assert.ok(Math.abs((await measure(24)).bottom - bottom) < 1, 'reacquire at the same pan');
    await p.evaluate(() => {
        const hit = document.elementFromPoint.bind(document);
        document.elementFromPoint = (x, y) => y >= visualViewport.offsetTop + visualViewport.height ? null : hit(x, y);
    });
    assert.ok((await measure(24)).bottom <= 405.34, 'a confirmed pan cannot override actual clipping');
    await p.evaluate(() => { delete document.elementFromPoint; });
    assert.ok((await measure(300)).bottom <= 405.34, 'do not extend beyond the layout viewport');
    await editor.evaluate(input => {
        input.style.cssText = 'height:63px';
        input.closest('#compose').style.height = '192.7px';
    });
    await measure(0);
}

// Edge can retain the *same* rectangle before tapping, while open and after
// Back. Only visualViewport changes. The themed composer sits inside a
// scrollable host with 28 CSS px between their lower edges.
async function retainedRect(b) {
    const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
    try {
        await p.evaluate(() => {
            Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 10) Mobile EdgA/159.0' });
            Object.defineProperties(screen, { height: { value: 960 }, width: { value: 412 } });
            Object.defineProperties(visualViewport, {
                width: { value: 411.42856 }, height: { value: 759.619, writable: true },
                scale: { value: 1, writable: true }, offsetTop: { value: 0, writable: true }
            });
            Object.defineProperty(navigator, 'virtualKeyboard', { value: Object.assign(new EventTarget(), {
                overlaysContent: false, boundingRect: new DOMRect(0, 406, 411, 353)
            }) });
            const host = document.createElement('div'), box = document.querySelector('#compose');
            host.style.cssText = 'position:absolute;bottom:-0.6px;width:100%;padding:28px 0;overflow-y:scroll';
            box.before(host);
            host.append(box);
            box.style.cssText = 'margin:0 auto!important;height:192.7px';
            box.setAttribute('data-sgb-input-box', '1');
            const input = document.createElement('div');
            input.className = '__chat_input_textarea ProseMirror';
            input.contentEditable = 'true';
            input.style.height = '63px';
            box.querySelector('textarea').replaceWith(input);
            document.querySelector('#sc .wrtn-markdown').style.height = '1400px';
        });
        await run(p, 'm');
        const resize = height => p.evaluate(async value => {
            visualViewport.height = value;
            visualViewport.dispatchEvent(new Event('resize'));
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            return document.querySelector('#compose').getBoundingClientRect().bottom;
        }, height);
        const editor = p.locator('.__chat_input_textarea');
        for (let i = 0; i < 3; i++) {
            await editor.tap();
            assert.ok(Math.abs(await resize(759.619) - 731.6) < 1, 'stale rectangle alone must not lift the editor');
            if (i === 1) {
                await p.evaluate(pan => { visualViewport.offsetTop = pan; }, firstPan);
                assert.ok(await resize(405.33334) - firstPan <= 405.34, 'a new opening needs its own unpanned measurement');
                await p.evaluate(() => { visualViewport.offsetTop = 0; });
            }
            if (i === 2) {
                // A genuinely clipped WebView cannot hit-test below its visible edge.
                await p.evaluate(() => {
                    const hit = document.elementFromPoint.bind(document);
                    document.elementFromPoint = (x, y) => y >= visualViewport.height ? null : hit(x, y);
                });
                const clipped = await resize(405.33334);
                assert.ok(clipped <= 406, 'clipped surface must keep Send above the visual edge, got ' + clipped);
                await p.evaluate(() => { delete document.elementFromPoint; });
            }
            const bottom = await resize(405.33334);
            console.log('retained rectangle, opening', i + 1, bottom);
            assert.ok(Math.abs(bottom - 474.86) < 1, 'expected the covered toolbar gap to be recovered, got ' + bottom);
            if (!i) {
                const sizes = await p.evaluate(async () => {
                    const port = document.querySelector('[data-cmu-keyboard-transcript]');
                    const heights = [];
                    for (let j = 0; j < 8; ++j) {
                        await new Promise(requestAnimationFrame);
                        heights.push(port.getBoundingClientRect().height);
                    }
                    return heights;
                });
                console.log('stationary transcript', sizes);
                assert.equal(new Set(sizes.slice(2)).size, 1, 'a fractional height must settle without a resize loop');
            }
            assert.ok(await p.evaluate(() => {
                const send = document.querySelector('#compose button[aria-label="전송"]'), r = send.getBoundingClientRect();
                return send.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
            }), 'Send must remain reachable');
            await editor.dispatchEvent('compositionstart', { data: 'ㅎ' });
            assert.ok(Math.abs(await resize(405.33334) - bottom) < 1, 'stable during composition');
            await editor.dispatchEvent('compositionend', { data: '한' });
            if (!i) await enterLines(p, bottom);
            if (i === 1) {
                assert.ok(await resize(358) <= 358, 'a different visual height must override the stale rectangle');
                assert.ok(Math.abs(await resize(405.33334) - bottom) < 1, 'reacquire after the toolbar changes');
            }
            const onBack = await p.evaluate(() => {
                visualViewport.height = 759.619;
                visualViewport.dispatchEvent(new Event('resize'));
                return document.querySelector('#compose').getBoundingClientRect().bottom;
            });
            assert.ok(Math.abs(onBack - 731.6) < 1, 'restore in the same resize on Back, got ' + onBack);
            assert.ok(Math.abs(await resize(759.619) - 731.6) < 1, 'stay restored without a geometry event');
            await p.evaluate(() => { document.querySelector('#sc').scrollTop += 80; });
        }
        await editor.tap();
        await p.evaluate(() => { navigator.virtualKeyboard.boundingRect = new DOMRect(0, 406, 300, 353); });
        assert.ok(await resize(405.33334) <= 406, 'narrow keyboard must not get the full-width estimate');
        await resize(759.619);
        await p.evaluate(() => { navigator.virtualKeyboard.boundingRect = new DOMRect(0, 406, 411, 353); });
        await editor.tap();
        await p.evaluate(() => { visualViewport.scale = 1.5; });
        assert.ok(Math.abs(await resize(405.33334) - 731.6) < 1, 'no correction while zoomed');
        await p.evaluate(() => { visualViewport.scale = 1; });
        await resize(759.619);
        // In an unclipped host the page may briefly take over the translation.
        // The next tap should recover even if Android never blurs the editor.
        await p.evaluate(() => { document.querySelector('#compose').parentElement.style.overflow = 'visible'; });
        await editor.tap();
        await resize(405.33334);
        await p.evaluate(() => document.querySelector('#compose').style.setProperty('translate', '0px 10px', 'important'));
        await resize(405.33334);
        await resize(759.619);
        await p.evaluate(() => document.querySelector('#compose').style.removeProperty('translate'));
        await editor.tap();
        const recovered = await resize(405.33334);
        assert.ok(Math.abs(recovered - 474.86) < 1, 'recover after a temporary site translation, got ' + recovered);
        await resize(759.619);
        await p.evaluate(() => cmu.setSettingFromQ('keyboardStability', false));
        await editor.tap();
        assert.ok(Math.abs(await resize(405.33334) - 731.6) < 1, 'disabled correction stays off');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

async function setup(b) {
    const p = await page(b, { width: 360, height: 665, dpr: 3 });
    await p.evaluate(() => {
        Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 15) Mobile EdgA/143.0' });
        Object.defineProperty(screen, 'height', { value: 840 });
        const keyboard = Object.assign(new EventTarget(), { overlaysContent: false, boundingRect: new DOMRect() });
        Object.defineProperty(navigator, 'virtualKeyboard', { value: keyboard });
        document.querySelector('#compose').style.cssText =
            'position:fixed!important;bottom:25px!important;left:2.5%;margin:0!important';
        document.querySelector('#sc .wrtn-markdown').style.height = '1400px';
    });
    await run(p, 'm');
    return p;
}

// Send the mock IME response in the same browser task as the opening
// gesture. A slow Playwright round trip can outlast the real 850ms timeout.
async function signal(p, height, { tap = false, clip = false } = {}) {
    return p.evaluate(async ({ height, tap, clip }) => {
        if (tap) {
            const editor = document.querySelector('textarea');
            editor.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, pointerType: 'touch' }));
            editor.focus({ preventScroll: true });
        }
        if (clip) Object.defineProperty(visualViewport, 'height', { value: 400, configurable: true });
        const keyboard = navigator.virtualKeyboard;
        keyboard.boundingRect = height ? new DOMRect(0, innerHeight - height / 3, 360, height / 3) : new DOMRect();
        keyboard.dispatchEvent(new Event('geometrychange'));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return Math.round(document.querySelector('#compose').getBoundingClientRect().bottom * 3);
    }, { height, tap, clip });
}

async function directRect(b) {
    const p = await setup(b);
    const open = height => signal(p, height, { tap: true });
    const close = async () => {
        assert.equal(await signal(p, 0), 1920, 'closed position');
        assert.ok(await p.evaluate(() => document.activeElement.matches('textarea')), 'focus must survive Back');
    };
    const aligned = (bottom, step) => {
        console.log(step, bottom);
        // Page ends at 1278 physical px above the thin address bar.
        assert.ok(bottom >= 1241 && bottom <= 1255, step + ': bottom = ' + bottom);
    };
    try {
        aligned(await open(926), 'direct open');
        await close();
        await p.evaluate(() => { document.querySelector('#sc').scrollTop = 120; });
        await p.evaluate(() => {
            // An unsuccessful write can last for the entire touch sequence.
            Object.defineProperty(navigator.virtualKeyboard, 'overlaysContent', {
                configurable: true, get: () => false, set: () => {}
            });
        });
        await p.locator('textarea').tap();
        await p.evaluate(() => {
            Object.defineProperty(navigator.virtualKeyboard, 'overlaysContent', {
                writable: true, configurable: true, value: false
            });
        });
        await p.waitForTimeout(300);
        aligned(await open(926), 'retry after one ignored overlay request');
        await close();

        const tall = await open(1010);
        assert.ok(tall <= 985, 'honor a taller keyboard');
        aligned(await signal(p, 926), 'normal height after a transient taller frame');
        await close();
        aligned(await open(926), 'reopen');
        assert.ok(await signal(p, 908) <= 1087, 'use the actual edge while height differs');
        aligned(await signal(p, 926), 'original height after a toolbar change');
        await close();
        await open(700);
        await p.waitForTimeout(500);
        aligned(await signal(p, 926), 'late full-height signal');
        await close();
        assert.ok(await signal(p, 926, { tap: true, clip: true }) <= 1069, 'do not extend a clipped overlay');
        await p.evaluate(() => { delete visualViewport.height; });
        aligned(await signal(p, 926), 'overlay surface restored');
        await close();
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
    }
}

(async () => {
    const b = await browser();
    try {
        await retainedRect(b);
        await directRect(b);
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
