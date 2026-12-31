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
        return { bottom: box.bottom - v.offsetTop, height: document.activeElement.getBoundingClientRect().height, gap: box.top - port.bottom,
            atEdit: document.activeElement.bottomAtEdit };
    }, { pan, height });
    const editor = p.locator('.__chat_input_textarea');
    await editor.evaluate(input => {
        input.innerHTML = '<div>첫 줄</div>';
        getSelection().collapse(input.lastChild, 1);
        // Preserve the userscript's inline spacing above the live editor.
        Object.assign(input.style, { lineHeight: '25.6px', height: 'auto', paddingBottom: '12px',
            minHeight: '40px', maxHeight: '126.4px', overflowY: 'auto' });
        const box = input.closest('#compose');
        box.style.height = 'auto';
        input.addEventListener('input', () => {
            // Inspect before ResizeObserver can schedule a correction for the next frame.
            input.bottomAtEdit = box.getBoundingClientRect().bottom - visualViewport.offsetTop;
        });
    });
    await p.waitForSelector('#cmu-shortcut-editor-style', { state: 'attached', timeout: 6000 });
    const start = await measure(0);
    await p.evaluate(() => {
        const port = document.querySelector('[data-cmu-keyboard-transcript]');
        const { get } = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
        port.historyReads = 0;
        Object.defineProperty(port, 'textContent', { configurable: true, get() {
            this.historyReads++;
            return get.call(this);
        } });
    });
    for (const [key, pan] of [['Enter', firstPan], ['Enter', firstPan], ['Enter', 12], ['Enter', 24],
        ['Enter', 24], ['Backspace', 12], ['Backspace', 0], ['Backspace', 0], ['Backspace', 0], ['Backspace', 0]]) {
        await p.keyboard.press(key);
        const state = await measure(pan);
        console.log('line edit', key, pan, state);
        if (key === 'Enter') assert.ok(state.height > start.height + 20, 'the editor should grow with its content');
        assert.ok(Math.abs(state.bottom - bottom) < 1, 'visible bottom changed after ' + key + ': ' + state.bottom);
        assert.ok(Math.abs(state.atEdit - bottom) < 1, 'line growth displaced the controls before resize: ' + state.atEdit);
        assert.ok(state.gap >= 0, 'history should stay above the growing composer');
        assert.ok(await editor.evaluate(input => input === document.activeElement && input.innerText.includes('첫 줄')));
    }
    assert.ok(Math.abs((await measure(0)).height - start.height) < 1, 'all extra lines removed');
    const reads = await p.evaluate(() => {
        const port = document.querySelector('[data-cmu-keyboard-transcript]');
        delete port.textContent;
        return port.historyReads;
    });
    assert.equal(reads, 0, 'a line change should not scan the full conversation');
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
        input.style.height = '63px';
        input.closest('#compose').style.height = '192.7px';
    });
    await measure(0);
}

// Two animation frames can span the entire confirmation delay on a busy
// phone. Check the first layout and the settled position independently.
async function checkOpening(p, height, label) {
    const first = await p.evaluate(async height => {
        visualViewport.height = height;
        visualViewport.dispatchEvent(new Event('resize'));
        await new Promise(requestAnimationFrame);
        return document.querySelector('#compose').getBoundingClientRect().bottom - visualViewport.offsetTop;
    }, height);
    assert.ok(first > 0 && first <= height, label + ': before confirmation ' + first);
    await p.waitForTimeout(180);
    const settled = await p.evaluate(() =>
        document.querySelector('#compose').getBoundingClientRect().bottom - visualViewport.offsetTop);
    console.log('opening', label, { first, settled });
    assert.ok(Math.abs(settled - 474.86) < 1, label + ': confirmed ' + settled);
}

// Android can reopen a focused editor through a caret handle, an ancestor
// or the IME itself. No pointerdown on the editor and no new focusin.
async function reopenFocused(p, editor, resize) {
    const closed = 759.619, open = 405.33334;
    const aligned = (actual, label) => {
        console.log('focused reopen', label, actual);
        assert.ok(Math.abs(actual - 474.86) < 1, label + ': ' + actual);
    };
    const restored = async () => {
        assert.ok(Math.abs(await resize(closed) - 731.6) < 1);
        assert.ok(await editor.evaluate(el => el === document.activeElement));
        assert.equal(await p.locator('[data-cmu-keyboard-transcript]').count(), 0);
    };
    await editor.tap();
    aligned(await resize(open), 'initial tap');
    await restored();
    const reading = await p.evaluate(() => {
        const port = document.querySelector('#sc');
        port.dispatchEvent(new Event('touchmove', { bubbles: true }));
        port.scrollTop = port.scrollTop < 300 ? 420 : 180;
        return port.scrollTop;
    });
    await p.waitForTimeout(720); // The closing toolbar guard has expired.
    aligned(await resize(open), 'after scrolling');
    assert.ok(Math.abs(await p.locator('#sc').evaluate(el => el.scrollTop) - reading) < 2, 'preserve the newly read line');
    await resize(670); // First frame of Back, before the full height returns.
    await restored();
    await p.waitForTimeout(360);
    aligned(await resize(open), 'after partial close');
    // Ignore an isolated stale resize immediately after Back.
    const bounce = await p.evaluate(async ({ open, closed }) => {
        // Keep both events inside the 320 ms guard, even on a slow CI runner.
        const now = performance.now();
        performance.now = () => now;
        try {
            for (const height of [closed, open]) {
                visualViewport.height = height;
                visualViewport.dispatchEvent(new Event('resize'));
                await new Promise(requestAnimationFrame);
            }
            return document.querySelector('#compose').getBoundingClientRect().bottom;
        } finally { delete performance.now; }
    }, { open, closed });
    assert.ok(Math.abs(bounce - 731.6) < 1, 'no jump on a closing bounce, got ' + bounce);
    await restored();
    await p.waitForTimeout(360);
    // A real keyboard change must override a saved rect.
    const short = await resize(358);
    assert.ok(short <= 358);
    const duringDelete = await editor.evaluate(el => {
        const box = el.closest('#compose'), previous = box.style.height;
        box.style.height = '169.5px';
        const bottom = box.getBoundingClientRect().bottom;
        box.style.height = previous;
        return bottom;
    });
    assert.ok(Math.abs(duringDelete - short) < 1, 'retain the current edge while deleting a line');
    aligned(await resize(open), 'after keyboard height change');
    await restored();
    await p.waitForTimeout(360);
    const panned = await p.evaluate(async ({ open, pan }) => {
        visualViewport.height = open;
        visualViewport.dispatchEvent(new Event('resize'));
        visualViewport.offsetTop = pan;
        visualViewport.dispatchEvent(new Event('scroll'));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return document.querySelector('#compose').getBoundingClientRect().bottom - pan;
    }, { open, pan: firstPan });
    aligned(panned, 'caret pan before first paint');
    await p.evaluate(() => { visualViewport.offsetTop = 0; });
    await restored();
    await p.evaluate(() => { navigator.virtualKeyboard.boundingRect = new DOMRect(); });
    await resize(closed);
    await p.waitForTimeout(360);
    await p.evaluate(() => { navigator.virtualKeyboard.boundingRect = new DOMRect(0, 406, 411, 353); });
    await checkOpening(p, open, 'live-only rectangle');
    await restored();
    // A page-selected policy takes precedence even after a matching close.
    await p.evaluate(() => { document.querySelector('meta[name=viewport]').content += ', interactive-widget=resizes-visual'; });
    await p.waitForTimeout(360);
    await resize(open);
    await p.waitForTimeout(180);
    assert.ok(await resize(open) <= 406, 'respect page policy after the keyboard settles');
    await restored();
    await p.evaluate(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width,initial-scale=1'; });
}

// Android Back can retain the caret and a draft. On the next tap the first
// short viewport may already be panned, or VK geometry may be missing/late.
// Measure the painted Send row relative to the visible page, excluding Edge UI.
async function draftReopen(p, editor, resize) {
    const closed = 759.619, open = 405.33334;
    const setRect = kind => p.evaluate(kind => {
        const k = navigator.virtualKeyboard;
        k.boundingRect = kind === 'empty' ? new DOMRect() :
            new DOMRect(0, 406, kind === 'narrow' ? 305 : 411, 353);
        k.dispatchEvent(new Event('geometrychange'));
    }, kind);
    const observe = () => p.evaluate(() => {
        const box = document.getElementById('compose'), input = box.querySelector('[contenteditable]');
        const send = box.querySelector('[aria-label="전송"]'), r = send.getBoundingClientRect();
        return {
            bottom: Math.round((box.getBoundingClientRect().bottom - visualViewport.offsetTop) * devicePixelRatio),
            ready: document.activeElement === input && input.innerText.trim() === '*' &&
                send.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        };
    });
    const back = async () => {
        await p.evaluate(() => { visualViewport.offsetTop = 0; });
        assert.ok(Math.abs(await resize(closed) - 731.6) < 1, 'restore the closed draft');
        assert.equal(await editor.evaluate(el => document.activeElement === el), true);
    };
    const verify = async label => {
        await p.waitForTimeout(180);
        const { bottom, ready } = await observe();
        console.log('draft reopen', label, bottom);
        assert.ok(Math.abs(bottom - 1247) <= 3, label + ': expected a small margin above the URL bar, got ' + bottom);
        assert.ok(ready, label + ': Send and the original draft remain usable');
    };
    await editor.evaluate(el => {
        el.innerHTML = '<div>*</div>';
        el.closest('#compose').style.height = '169.5px';
        getSelection().collapse(el.firstChild, 1);
    });
    await setRect('full');
    await back();
    const panCaret = () => p.evaluate(async pan => {
        visualViewport.offsetTop = pan;
        visualViewport.dispatchEvent(new Event('scroll'));
        await new Promise(requestAnimationFrame);
    }, firstPan);
    await editor.tap();
    await panCaret();
    await resize(open);
    await verify('caret pan persists');
    await resize(358);
    assert.ok((await observe()).bottom <= 940, 'taller keyboard wins immediately');
    await back();

    await editor.tap();
    await panCaret();
    await setRect('empty');
    await resize(closed); // VK can clear one frame before the short viewport.
    await resize(open);
    await verify('retained rectangle cleared during caret pan');
    await setRect('narrow');
    await p.waitForTimeout(180);
    assert.ok((await observe()).bottom <= 1065, 'never infer a full keyboard from a partial one');
    await setRect('empty');
    await back();

    await editor.tap();
    await resize(open);
    await verify('waiting for the first geometry event');
    await setRect('full');
    await verify('matching full-width keyboard arrives after visual resize');
    await p.evaluate(() => {
        const hit = document.elementFromPoint.bind(document);
        document.elementFromPoint = (x, y) => x > 350 && y >= visualViewport.height ? null : hit(x, y);
    });
    await resize(open);
    await p.waitForTimeout(180);
    assert.ok((await observe()).bottom <= 1066, 'clipping on the Send side cancels the estimate');
    await p.evaluate(() => { delete document.elementFromPoint; });
    await setRect('empty');
    await back();
    await p.waitForTimeout(370);
    await resize(open);
    await verify('same focused editor without a new tap');
    await back();

    await editor.tap();
    await p.evaluate(() => { visualViewport.offsetTop = 48; });
    await resize(open);
    await p.waitForTimeout(180);
    assert.ok((await observe()).bottom <= 1066, 'large unconfirmed pan keeps the reported height');
    await back();
}

async function coverPage(p) {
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
    return { resize, editor };
}

// Edge can retain the *same* rectangle before tapping, while open and after
// Back. Only visualViewport changes. The themed composer sits inside a
// scrollable host with 28 CSS px between their lower edges.
async function retainedRect(b) {
    const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
    try {
        const { resize, editor } = await coverPage(p);
        for (let i = 0; i < 3; i++) {
            await editor.tap();
            assert.ok(Math.abs(await resize(759.619) - 731.6) < 1, 'stale rectangle alone must not lift the editor');
            if (i === 1) {
                // Edge can send a caret scroll one frame before the new height.
                // Force this ordering instead of relying on the test runner's speed.
                await p.evaluate(async pan => {
                    visualViewport.offsetTop = pan;
                    visualViewport.dispatchEvent(new Event('scroll'));
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                }, firstPan);
                await checkOpening(p, 405.33334, 'caret pan before resize');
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
        await reopenFocused(p, editor, resize);
        await draftReopen(p, editor, resize);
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

// Reopen an empty editor without a reload. The caret can pan the closed
// page before the next pointerdown, including the very frame Android returns.
async function coverReopen(b) {
    const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
    try {
        const { resize, editor } = await coverPage(p);
        const css = physical => Math.fround(physical / 2.625);
        const open = async (label, height = 1064, adjusted = true) => {
            await editor.tap();
            await p.evaluate(() => { visualViewport.offsetTop = 0; });
            await resize(css(height));
            await p.waitForTimeout(180);
            const { bottom, ready } = await editor.evaluate(el => {
                const send = el.closest('#compose').querySelector('[aria-label="전송"]');
                const r = send.getBoundingClientRect();
                return { bottom: Math.round(el.closest('#compose').getBoundingClientRect().bottom * devicePixelRatio),
                    ready: document.activeElement === el && !el.textContent &&
                        send.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
            });
            console.log('empty editor', label, bottom, ready);
            assert.ok(ready, label + ': keep focus and Send');
            assert.ok(adjusted ? Math.abs(bottom - 1247) <= 3 : bottom <= height, label + ': bottom ' + bottom);
        };
        const back = async (closed, pan = 0) => {
            await p.evaluate(pan => { visualViewport.offsetTop = pan; }, pan);
            await resize(css(closed));
            await p.waitForTimeout(360);
        };
        await editor.evaluate(el => {
            el.closest('#compose').style.height = '169.5px';
            el.closest('#compose').querySelector('[aria-label="전송"]').parentElement.style.cssText =
                'display:flex;justify-content:space-between';
        });
        await back(1992);
        await p.evaluate(() => {
            const hit = document.elementFromPoint.bind(document);
            document.elementFromPoint = (x, y) => x > 350 && y >= visualViewport.height ? null : hit(x, y);
        });
        await open('clipped on the Send side', 1064, false);
        await p.evaluate(() => { delete document.elementFromPoint; });
        await back(1992);
        await p.evaluate(h => { navigator.virtualKeyboard.boundingRect = new DOMRect(0, 759 - h, 411, h); }, css(930));
        await open('rounded keyboard height');
        await back(1992);
        await p.evaluate(h => { navigator.virtualKeyboard.boundingRect = new DOMRect(0, 759 - h, 411, h); }, css(931));
        await open('larger keyboard', 1064, false);
        await back(1992);
        await p.evaluate(() => { navigator.virtualKeyboard.boundingRect = new DOMRect(0, 406, 411, 353); });
        await p.setViewportSize({ width: 411, height: 761 });
        await back(1996);
        await open('1996 to 1064 retained');
        await back(1996);
        await open('one pixel beyond the accepted loss', 1063, false);
        await p.evaluate(() => { navigator.virtualKeyboard.boundingRect = new DOMRect(); });
        await back(1996);
        await open('1996 to 1064 with no keyboard rectangle');
        await p.setViewportSize({ width: 411, height: 759 });
        await back(1992);
        await open('lower visual boundary', 1060);
        await back(1992);
        await open('upper visual boundary', 1072);
        await back(1992);
        await open('same screen before pan');
        await back(1992);
        await p.evaluate(pan => {
            visualViewport.offsetTop = pan;
            visualViewport.dispatchEvent(new Event('scroll'));
        }, firstPan);
        await open('pan before the next tap');
        await back(1992);
        await open('ordinary tap before Back');
        await back(1992, firstPan);
        await open('pan during Back');
        for (const retained of [false, true]) {
            await p.evaluate(pan => { visualViewport.offsetTop = pan; }, firstPan);
            await resize(670); // Back can restore height in multiple steps.
            if (retained) await p.evaluate(() => {
                navigator.virtualKeyboard.boundingRect = new DOMRect(0, 406, 411, 353);
            });
            await back(1992, firstPan);
            await open('pan during partial Back ' + (retained ? 'retained' : 'empty'));
        }
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

// A silently ignored first request must keep native resize for this touch
// but allow a working overlay on the next tap in the same page.
async function initialOverlay(b) {
    const p = await setup(b);
    try {
        const editor = p.locator('textarea');
        await p.evaluate(() => Object.defineProperty(navigator.virtualKeyboard, 'overlaysContent', {
            configurable: true, get: () => false, set: () => {}
        }));
        await editor.tap();
        await p.setViewportSize({ width: 360, height: 355 });
        await p.waitForTimeout(180);
        assert.ok(await editor.evaluate(el => el.closest('#compose').getBoundingClientRect().bottom <= innerHeight));
        await p.setViewportSize({ width: 360, height: 665 });
        await p.evaluate(() => Object.defineProperty(navigator.virtualKeyboard, 'overlaysContent', {
            writable: true, configurable: true, value: false
        }));
        await p.waitForTimeout(360);
        assert.ok(await editor.evaluate(el => el === document.activeElement && !navigator.virtualKeyboard.overlaysContent));
        await clippedOverlay(p, 926);
        alignedDirect(await signal(p, 926), 'first overlay request ignored, next tap');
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

function alignedDirect(bottom, step) {
    console.log(step, bottom);
    // Page ends at 1278 physical px above the thin address bar.
    assert.ok(bottom >= 1241 && bottom <= 1255, step + ': bottom = ' + bottom);
}

async function clippedOverlay(p, height) {
    await p.evaluate(() => {
        const send = document.querySelector('#compose [aria-label="전송"]');
        send.parentElement.style.cssText = 'display:flex;justify-content:space-between';
        const hit = document.elementFromPoint.bind(document);
        document.elementFromPoint = (x, y) => x > 310 && y >= 356 ? null : hit(x, y);
    });
    const bottom = await signal(p, height, { tap: true });
    const ready = await p.evaluate(() => {
        const send = document.querySelector('#compose [aria-label="전송"]');
        const r = send.getBoundingClientRect();
        return send.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    console.log('overlay clipped on Send side', height, bottom, ready);
    assert.ok(ready && bottom <= 1995 - height, 'Send must stay reachable at ' + height);
    await p.evaluate(() => { delete document.elementFromPoint; });
}

async function directRect(b) {
    const p = await setup(b);
    const open = height => signal(p, height, { tap: true });
    const close = async () => {
        assert.equal(await signal(p, 0), 1920, 'closed position');
        assert.ok(await p.evaluate(() => document.activeElement.matches('textarea')), 'focus must survive Back');
    };
    try {
        alignedDirect(await open(926), 'direct open');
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
        alignedDirect(await open(926), 'retry after one ignored overlay request');
        await close();

        const tall = await open(1010);
        assert.ok(tall <= 985, 'honor a taller keyboard');
        alignedDirect(await signal(p, 926), 'normal height after a transient taller frame');
        await close();
        alignedDirect(await open(926), 'reopen');
        assert.ok(await signal(p, 908) <= 1087, 'use the actual edge while height differs');
        alignedDirect(await signal(p, 926), 'original height after a toolbar change');
        await close();
        await open(700);
        await p.waitForTimeout(500);
        alignedDirect(await signal(p, 926), 'late full-height signal');
        await close();
        assert.ok(await signal(p, 926, { tap: true, clip: true }) <= 1069, 'do not extend a clipped overlay');
        await p.evaluate(() => { delete visualViewport.height; });
        alignedDirect(await signal(p, 926), 'overlay surface restored');
        await close();
        await clippedOverlay(p, 918);
        await close();
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
    }
}

module.exports = { coverPage };
if (require.main === module) (async () => {
    const b = await browser();
    try {
        await coverReopen(b);
        await retainedRect(b);
        await initialOverlay(b);
        await directRect(b);
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
