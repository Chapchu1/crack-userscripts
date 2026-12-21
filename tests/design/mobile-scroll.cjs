// The site places an absolute, transparent composer host inside the history
// scroller. The 28px below the themed input used to show the next line of text.
const assert = require('node:assert/strict');
const { browser, page, run } = require('./fixture.cjs');
(async () => {
    const b = await browser();
    try {
        const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
        await p.evaluate(() => {
            Object.defineProperty(visualViewport, 'height', { value: 759, writable: true });
            const main = document.querySelector('main'), port = document.querySelector('#sc');
            main.style.cssText = 'position:relative;height:100dvh';
            document.querySelector('body>header').remove();
            main.querySelector('header').remove();
            port.style.cssText = 'height:100dvh;overflow-y:scroll';
            const stack = port.firstElementChild;
            stack.style.cssText = 'display:flex;flex-direction:column;min-height:100%;padding-bottom:190px';
            stack.querySelector('.wrtn-markdown').style.height = '1900px';
            const host = document.createElement('div'), box = document.querySelector('#compose');
            host.id = 'chat-host';
            host.style.cssText = 'position:absolute;bottom:0;left:0;width:100%;padding:28px 0;overflow-y:scroll';
            stack.append(host);
            host.append(box);
            box.style.cssText = 'margin:0 auto!important;background:rgba(32,38,40,.65);height:193px';
            box.setAttribute('data-sgb-input-box', '');
            port.scrollTop = port.scrollHeight;
        });
        await run(p, 'm');
        await p.waitForTimeout(550);
        // Let the site's action rows finish mounting, scroll to the end and
        // grow the editor by another line, as in the recording.
        await p.evaluate(() => {
            const port = document.querySelector('#sc');
            port.scrollTop = port.scrollHeight;
            document.querySelector('#compose').style.height = '214px';
        });
        await p.waitForTimeout(250);
        const snapshot = () => p.evaluate(() => {
            const port = document.querySelector('#sc'), box = document.querySelector('#compose');
            const host = document.querySelector('#chat-host'), css = getComputedStyle(host);
            const last = port.querySelector('[data-role="user"]').getBoundingClientRect();
            return { top: box.getBoundingClientRect().top, gap: box.getBoundingClientRect().top - last.bottom,
                y: port.scrollTop, end: port.scrollHeight - port.clientHeight - port.scrollTop,
                background: css.backgroundColor, image: css.backgroundImage };
        });
        const atEnd = await snapshot();
        const resize = async height => {
            await p.evaluate(h => {
                visualViewport.height = h;
                visualViewport.dispatchEvent(new Event('resize'));
            }, height);
            await p.waitForTimeout(550);
            return snapshot();
        };
        await p.locator('#compose textarea').tap();
        const open = await resize(420);
        const back = await resize(759);
        await p.evaluate(() => { document.querySelector('#sc').scrollTop = 680; });
        await p.waitForTimeout(350);
        const reading = await snapshot();
        console.log({ atEnd, open, back, reading });
        assert.ok(atEnd.gap >= 6 && atEnd.gap < 40, 'leave the last message above the composer');
        assert.ok(Math.abs(atEnd.end) < 2, 'stay at the end after line growth');
        assert.ok(open.top < 220 && open.gap >= 6 && open.gap < 40, 'show the last line with the keyboard up');
        assert.ok(Math.abs(back.gap - atEnd.gap) < 2, 'Back should return to the same line');
        assert.ok(Math.abs(reading.y - 680) < 2, 'preserve manual reading');
        assert.equal(reading.top, atEnd.top);
        assert.ok(reading.background !== 'rgba(0, 0, 0, 0)' || reading.image.includes('gradient'),
            'do not show text through the bottom of a transparent host');
        await p.evaluate(() => cmu.setSettingFromQ('keyboardStability', false));
        await p.waitForTimeout(180);
        assert.equal(await p.locator('[data-cmu-chat-floor],[data-cmu-end-room]').count(), 0);
        assert.deepEqual(p.errors, []);
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
