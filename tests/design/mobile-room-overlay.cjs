// A story's score strip can be a body-level fixed portal above the native side
// panel. Check the actual touch targets, not just the drawer's open class.
const assert = require('node:assert/strict');
const { browser, page, run, R, C } = require('./fixture.cjs');
const strip = '#igx-live-popup';
const handle = '#cmu-top-reveal-handle';

async function check(b, story) {
    const p = await page(b, { width: 411, height: 759, dpr: 2.625,
        path: story ? '/stories/' + C + '/episodes/' + R : undefined });
    p.setDefaultTimeout(3500);
    try {
        await p.evaluate(story => {
            Object.defineProperty(visualViewport, 'height', {value: 759, writable: true});
            window.ime = height => {
                visualViewport.height = height;
                visualViewport.dispatchEvent(new Event('resize'));
            };
            localStorage.cmu_settings_v010_beta = JSON.stringify({
                radiosonde: true, autoHideHeader: story, mobileLeftMenuButton: story,
                mobileRightMenuPosition: story ? 'both' : 'off', mobileMenuSwipeZone: story
            });
            document.querySelector('#compose').style.cssText += ';position:absolute;bottom:28px;left:10px;margin:0';
            // Menu labels can appear in an ordinary chat message.
            const message = document.querySelector('.wrtn-markdown');
            message.style.height = '310px';
            message.textContent = '채팅방 설정 · 유저 노트 · 키보드 단축키';
            const button = document.querySelector('main header [aria-label="방 설정"]');
            button.id = 'room';
            button.insertAdjacentHTML('beforebegin', '<button>모델</button>');
            window.panel = document.createElement('div');
            panel.id = 'drawer';
            panel.className = 'border-l border-outline_tertiary right-0 w-[260px] transition-all';
            panel.style.cssText = 'position:fixed;right:0;top:0;width:260px;height:100%;background:black;z-index:20;overflow:auto';
            panel.innerHTML = '<header>채팅방 설정<button>닫기</button></header><div style="height:1100px">스토리 고급 설정</div>';
            button.onclick = () => (story ? document.querySelector('main') : document.body).append(panel);
            window.strip = null;
        }, story);
        await run(p, 'm');
        const radio = p.locator(strip);
        await radio.waitFor();
        const before = await radio.boundingBox();
        assert.equal(await radio.evaluate(el => el.parentElement === document.body), story);
        await radio.evaluate(el => { window.strip = el; });
        await p.locator('#compose textarea').fill('임시 글');
        await p.locator('#compose textarea').blur();
        if (story) {
            await p.locator(handle).tap();
            await p.locator('#cmu-header-room-button').tap();
        } else {
            await p.locator('#room').tap();
        }
        const open = p.locator('html.cmu-mobile-room-panel-open');
        await open.waitFor();
        await p.evaluate(() => {
            panel.scrollTop = 220;
            window.dispatchEvent(new Event('resize'));
            visualViewport.dispatchEvent(new Event('scroll'));
        });
        await p.waitForTimeout(180);
        const covered = await p.evaluate(y => {
            const hits = (x, y) => panel.contains(document.elementFromPoint(x, y));
            const shown = sel => [...document.querySelectorAll(sel)].filter(el =>
                el.getClientRects().length && getComputedStyle(el).visibility === 'visible').map(el => el.id);
            return { overlap: shown('#igx-live-popup, #cmu-top-reveal-handle, #cmu-left-menu-handle, #cmu-right-menu-handle, #cmu-menu-swipe-zone'),
                top: hits(205, 12), score: hits(360, y), refresh: hits(390, y) };
        }, before.y + before.height / 2);
        assert.deepEqual(covered, { overlap: [], top: true, score: true, refresh: true });
        assert.equal(await radio.evaluate(el => el.offsetHeight), Math.round(before.height));
        await p.evaluate(() => panel.remove());
        await open.waitFor({state:'detached'});
        await radio.waitFor();
        if (story) await p.locator(handle).waitFor();
        assert.ok(await radio.evaluate(el => el === window.strip));
        assert.equal(await p.locator('#compose textarea').inputValue(), '임시 글');
        assert.ok(Math.abs((await radio.boundingBox()).y - before.y) < 1);
        // The native panel may stay mounted and slide in and out between taps.
        await p.evaluate(() => {
            panel.style.transform = 'translateX(100%)';
            panel.style.transition = 'transform 160ms';
            document.querySelector('main').append(panel);
        });
        await p.waitForTimeout(350);
        assert.ok(await radio.isVisible());
        await p.evaluate(() => { panel.style.transform = 'none'; });
        await open.waitFor();
        await p.waitForTimeout(240);
        assert.ok(!await radio.isVisible());
        await p.evaluate(() => { panel.style.transform = 'translateX(100%)'; });
        await open.waitFor({state:'detached'});
        await radio.waitFor();
        await p.evaluate(() => {
            panel.style.transition = 'none';
            panel.style.display = 'none';
            panel.style.transform = 'none';
        });
        await p.locator('#compose textarea').tap();
        await p.evaluate(() => ime(410));
        await p.locator('[data-cmu-keyboard-composer]').waitFor();
        await p.evaluate(() => { panel.style.display = 'block'; });
        await open.waitFor();
        await p.evaluate(() => ime(390));
        await p.waitForTimeout(120);
        assert.equal(await p.locator('[data-cmu-keyboard-composer]').count(), 0);
        assert.ok(!await radio.isVisible());
        await p.evaluate(() => { ime(759); panel.remove(); });
        await radio.waitFor();
        assert.equal(await p.locator('#compose textarea').inputValue(), '임시 글');
        assert.deepEqual(p.errors, []);
        console.log('PASS drawer overlay', story ? 'story / portal' : 'character / inline');
    } finally { await p.close(); }
}
(async () => {
    const b = await browser();
    try {
        await check(b, true);
        await check(b, false);
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
