// A mobile Crack history, with real native scrolling and an absolute composer.
// No network requests reach the site. All message content here is synthetic.
const assert = require('node:assert/strict');
const { browser, page, run } = require('./fixture.cjs');

async function chat(b, options = {}) {
    const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
    await p.evaluate(({ reverse, native }) => {
        Object.defineProperty(navigator, 'userAgent', { value: navigator.userAgent + ' Android EdgA/159.0.0.0' });
        Object.defineProperty(visualViewport, 'height', { value: 759, writable: true });
        const main = document.querySelector('main'), sc = document.querySelector('#sc');
        main.style.cssText = 'position:relative;height:100dvh';
        document.querySelector('body>header').remove();
        main.querySelector('header').remove();
        sc.style.cssText = 'height:100dvh;overflow-y:scroll';
        const stack = sc.firstElementChild;
        stack.style.cssText = 'display:flex;min-height:100%;padding-bottom:222px;flex-direction:' +
            (reverse ? 'column-reverse' : 'column');
        const [past, last] = stack.children;
        if (reverse) stack.prepend(last);
        last.id = 'latest';
        past.querySelector('.wrtn-markdown').innerHTML = Array.from({ length: 92 },
            (_, n) => '<p style="height:47px;margin:0">대화 ' + n + '</p>').join('');
        last.insertAdjacentHTML('beforeend', '<div id="actions"><button>수정</button></div>');
        const host = document.createElement('div'), box = document.querySelector('#compose');
        host.style.cssText = 'position:absolute;bottom:0;left:0;width:100%;padding:28px 0;overflow-y:' +
            (native ? 'visible' : 'scroll');
        stack.append(host);
        host.append(box);
        box.style.cssText = 'margin:0 auto!important;background:#223;height:169px';
        box.setAttribute('data-sgb-input-box', '');
        sc.scrollTop = sc.scrollHeight;
        window.lastLine = () => document.querySelector('#latest p');
        window.jump = () => Element.prototype.scrollTo.call(sc, { top: sc.scrollHeight, behavior: 'instant' });
        window.reading = () => ({
            y: sc.scrollTop, gap: box.getBoundingClientRect().top - Math.max(...Array.from(last.children, n => n.getBoundingClientRect().bottom)),
            remaining: sc.scrollHeight - sc.clientHeight - sc.scrollTop,
            lift: sc.style.getPropertyValue('--cmu-lift-space')
        });
    }, options);
    await run(p, 'm', undefined, src => src.replace('log(`loaded ${VERSION}`);',
        'window.reader=CMU_READING; window.freeScroll=cmuScrollLockFree; log(`loaded ${VERSION}`);'));
    await p.waitForTimeout(480);
    return p;
}
const measure = async (p, ms = 180) => {
    await p.waitForTimeout(ms);
    return p.evaluate(() => reading());
};
const wheel = async (p, dy) => {
    await p.mouse.move(190, 330);
    await p.mouse.wheel(0, dy);
    return measure(p, 320);
};
async function tail(b, reverse) {
    const p = await chat(b, { reverse });
    try {
        const gaps = [];
        for (const kind of ['padding', 'spacer', 'minimum', 'normal']) {
            await p.evaluate(kind => {
                const sc = document.querySelector('#sc'), stack = sc.firstElementChild;
                const row = document.querySelector('#latest');
                document.querySelector('#spacer')?.remove();
                stack.style.paddingBottom = kind === 'padding' ? '672px' : '222px';
                row.style.minHeight = kind === 'minimum' ? '580px' : '';
                if (kind === 'spacer') row.insertAdjacentHTML(getComputedStyle(stack).flexDirection === 'column-reverse'
                    ? 'beforebegin' : 'afterend', '<div id="spacer" style="height:900px"></div>');
                freeScroll(0);
                jump();
            }, kind);
            const v = await measure(p);
            gaps.push(Math.round(v.gap));
            if (kind === 'minimum') {
                // A late illustration can resize the answer while the native
                // minimum height, and hence scrollHeight, stay unchanged.
                await p.evaluate(() => { lastLine().style.height = '285px'; });
                await p.waitForTimeout(250);
                await p.evaluate(() => { freeScroll(0); jump(); });
                const taller = await measure(p);
                assert.ok(taller.y > v.y + 200 && taller.gap >= 4 && taller.gap < 48, 'late content is reachable');
                await p.evaluate(() => { lastLine().style.height = ''; });
                const shorter = await measure(p, 300);
                assert.ok(Math.abs(shorter.y - v.y) < 2, 'if it shrinks, remove the new blank tail');
            }
        }
        console.log({ reverse, gaps });
        for (const gap of gaps) assert.ok(gap >= 4 && gap < 48, 'action row to composer gap ' + gap);
        const footerGap = await p.evaluate(async reverse => {
            const row = document.querySelector('#latest');
            row.parentElement.style.paddingBottom = '705px';
            row.insertAdjacentHTML(reverse ? 'beforebegin' : 'afterend',
                '<button id="footer" style="height:80px">마지막 안내</button>');
            jump();
            await new Promise(r => setTimeout(r, 200));
            return document.querySelector('#compose').getBoundingClientRect().top -
                document.querySelector('#footer').getBoundingClientRect().bottom;
        }, reverse);
        assert.ok(footerGap >= 4 && footerGap < 48, 'keep controls after the last group reachable');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
async function jumps(b) {
    const p = await chat(b);
    try {
        const first = await wheel(p, -1350);
        assert.ok(first.remaining > 1200);
        await p.evaluate(() => lastLine().scrollIntoView({ block: 'end' }));
        const nested = await measure(p);
        await p.waitForTimeout(800);
        await p.evaluate(() => jump());
        const cached = await measure(p);
        console.log({ first, nested, cached });
        assert.ok(Math.abs(first.y - nested.y) < 2 && Math.abs(cached.y - first.y) < 2, 'retain the selected paragraph');
        await p.evaluate(() => reader.beginOutput());
        const next = await wheel(p, -400);
        assert.ok(next.y < first.y - 350);
        await p.evaluate(() => {
            document.querySelector('#sc').firstElementChild.style.paddingBottom = '672px';
            lastLine().textContent += ' 생성 중';
        });
        await p.waitForTimeout(250);
        await p.evaluate(() => jump());
        const during = await measure(p);
        assert.ok(Math.abs(next.y - during.y) < 2, 'a blank tail during streaming cannot replace the bookmark');
        await p.evaluate(() => {
            document.querySelector('#sc p').style.height = '207px';
            lastLine().textContent += ' 새 답변';
            jump();
            reader.finishOutput();
        });
        const done = await measure(p, 3950);
        assert.ok(Math.abs(next.y + 160 - done.y) < 2, 'follow the paragraph after layout, not the old scroll offset');
        await p.evaluate(() => jump());
        const late = await measure(p);
        assert.ok(Math.abs(late.y - done.y) < 2, 'late native bottom jump after Stop disappears');
        const down = await wheel(p, 420);
        assert.ok(down.y > late.y + 380, 'physical downward scroll remains free');
        await p.evaluate(() => { freeScroll(); jump(); });
        const clicked = await measure(p);
        assert.ok(clicked.gap >= 4 && clicked.gap < 48, 'explicit jump reaches content, not the empty spacer');
        const saved = await p.evaluate(() => JSON.parse(sessionStorage.getItem('cmu-reading:v1:' + location.pathname)));
        assert.ok(saved.bottom, 'the corrected tail is also the end on reload');
        const cdp = await p.context().newCDPSession(p);
        for (const [i, y] of [140, 200, 280, 360, 440].entries()) {
            await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
                touchPoints: [{ x: 170, y }] });
            await p.waitForTimeout(50);
        }
        await p.waitForTimeout(140);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const touch = await measure(p, 400);
        assert.ok(touch.y < clicked.y - 150, 'finger scroll can leave the corrected bottom');
        await p.evaluate(() => jump());
        assert.ok(Math.abs((await measure(p)).y - touch.y) < 2, 'retain the position chosen by touch');
        const end = await wheel(p, 1500);
        assert.ok(Math.abs(end.y - clicked.y) < 2, 'intentional scroll to the bottom wins');
        await p.evaluate(() => {
            document.querySelector('#sc').firstElementChild.style.paddingBottom = '222px';
            cmu.setSettingFromQ('scrollLock', false);
        });
        await wheel(p, -1000);
        await p.evaluate(() => jump());
        assert.ok((await measure(p)).remaining < 2, 'opt out of scroll lock');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
async function back(b) {
    const p = await chat(b, { native: true });
    try {
        const resize = height => p.evaluate(h => {
            visualViewport.height = h;
            visualViewport.dispatchEvent(new Event('resize'));
        }, height);
        await p.locator('#compose textarea').tap();
        await resize(320);
        const open = await measure(p, 850);
        assert.ok(parseFloat(open.lift) > 300, 'exercise actual lift padding');
        const chosen = await wheel(p, -1250);
        await p.waitForTimeout(750);
        await p.setViewportSize({ width: 411, height: 661 });
        await resize(661);
        const closed = await measure(p, 950);
        console.log({ open, chosen, closed });
        assert.equal(closed.lift, '', 'Back with a different toolbar height clears temporary padding');
        assert.ok(Math.abs(closed.y - chosen.y) < 2);
        await p.evaluate(() => { freeScroll(); jump(); });
        assert.ok((await measure(p)).gap < 48);
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
(async () => {
    const b = await browser();
    try {
        const results = await Promise.allSettled([tail(b, false), tail(b, true), jumps(b), back(b)]);
        for (const r of results) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
