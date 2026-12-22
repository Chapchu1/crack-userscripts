// The global Crack bar and the native room header fold independently. Search
// must never become the room target while the latter is hidden.
const assert = require('node:assert/strict');
const { browser, page, run } = require('./fixture.cjs');

const shortcut = '#cmu-header-room-button';
const edge = '#cmu-right-menu-handle';
const bar = '#wrtn-custom-global-header';

async function checkLayout(p) {
    await p.locator(shortcut).tap({ trial: true }); // Wait for the reveal animation to settle.
    const [logo, button, search] = await Promise.all(
        ['#brand', shortcut, '#search'].map(selector => p.locator(selector).boundingBox()));
    assert.ok(Math.abs(logo.x + logo.width / 2 - p.viewportSize().width / 2) < 1, 'logo stays centered');
    assert.ok(button.width >= 36 && button.height >= 36, 'finger-sized button');
    assert.ok(button.x >= logo.x + logo.width && button.x + button.width <= search.x + 1,
        'shortcut fits in the space left of search');
    assert.ok(Math.abs(button.y + button.height / 2 - search.y - search.height / 2) < 2,
        'icons on the same baseline');
}

(async () => {
    const b = await browser();
    try {
        const p = await page(b, { width: 411, height: 759, dpr: 2.625 });
        p.setDefaultTimeout(4000);
        await p.evaluate(selector => {
            localStorage.cmu_settings_v010_beta = JSON.stringify({
                radiosonde: false, autoHideHeader: true, mobileMenuSwipeZone: false
            });
            const site = document.querySelector(selector);
            site.style.cssText = 'height:56px;padding:0 12px';
            site.lastElementChild.remove();
            site.firstElementChild.nextSibling.remove();
            site.insertAdjacentHTML('beforeend', `
                <a id="brand" href="/" style="width:68px;text-align:center">크랙</a>
                <button id="search" style="width:40px;height:40px">
                  <svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
                </button>`);
            window.freshBar = site.cloneNode(true);
            const native = document.querySelector('main header [aria-label="방 설정"]');
            native.id = 'room';
            native.insertAdjacentHTML('beforebegin', '<button id="other">모델</button>');
            native.onclick = () => document.querySelector('main').insertAdjacentHTML('beforeend',
                '<div id="drawer" class="border-l border-outline_tertiary right-0" style="position:fixed;right:0;top:0;width:260px;height:100%;background:black">채팅방 설정</div>');
            window.taps = [];
            document.addEventListener('click', event => {
                const id = event.target.closest('button')?.id;
                if (['room', 'search', 'other', 'hamb'].includes(id)) taps.push(id);
            }, true);
        }, bar);
        await run(p, 'm');
        await p.locator('#cmu-top-reveal-handle').tap();
        await p.locator('#search').waitFor();
        assert.equal(await p.locator('#room').isVisible(), false);
        await checkLayout(p);
        await p.evaluate(() => {
            // Several mobile layouts wrap a second header row inside the folded one.
            const target = document.querySelector('#room');
            const nested = document.createElement('div');
            nested.dataset.testid = 'chat-header-actions';
            target.replaceWith(nested);
            nested.append(target);
        });
        assert.equal(await p.locator(edge).count(), 0);
        await p.locator(shortcut).tap();
        assert.deepEqual(await p.evaluate(() => taps), ['room']);
        await p.locator('#search').waitFor({ state: 'hidden', timeout: 800 });
        await p.locator('.cmu-mobile-room-panel-open #drawer').waitFor();
        await p.locator('#drawer').evaluate(el => el.remove());

        await p.evaluate(() => cmu.toggleSettingsPanel(true));
        for (const [value, headerCount, edgeCount] of [
            ['edge', 0, 1], ['off', 0, 0], ['both', 1, 1], ['header', 1, 0]
        ]) {
            const chip = p.locator(`[data-key="mobileRightMenuPosition::${value}"]`);
            await chip.tap();
            assert.equal(await chip.getAttribute('aria-pressed'), 'true');
            assert.equal(await p.evaluate(() => cmu.loadSettings().mobileRightMenuPosition), value);
            assert.equal(await p.locator(shortcut).count(), headerCount, value);
            assert.equal(await p.locator(edge).count(), edgeCount, value);
            assert.equal(await p.locator('#cmu-menu-swipe-zone').count(), 0);
        }
        await p.evaluate(() => {
            cmu.toggleSettingsPanel(false);
            cmu.setSettingFromQ('autoHideHeader', false);
        });
        await p.setViewportSize({ width: 320, height: 680 });
        await p.evaluate(selector => document.querySelector(selector).replaceWith(freshBar), bar);
        await checkLayout(p);
        await p.locator('#search').tap();
        // The site can replace the labelled control with only its native glyph.
        await p.locator('#room').evaluate(el => {
            el.removeAttribute('aria-label');
            el.style.cssText = 'width:40px;height:40px';
            el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 11h2v2h-2 M1.99 12"/></svg>';
        });
        await p.locator(shortcut).tap();
        assert.deepEqual(await p.evaluate(() => taps), ['room', 'search', 'room']);
        await p.locator('.cmu-mobile-room-panel-open #drawer').waitFor();
        assert.equal(await p.locator(shortcut).isVisible(), false);
        await p.locator('#drawer').evaluate(el => el.remove());
        await p.locator(shortcut).waitFor();

        // Do not place an invisible hit target over a new site action.
        await p.evaluate(() => {
            const search = document.querySelector('#search');
            search.setAttribute('aria-label', '검색');
            search.insertAdjacentHTML('beforebegin',
                '<button id="extra" style="position:absolute;right:54px;width:40px;height:40px">+</button>');
        });
        await p.locator(shortcut).waitFor({state:'detached'});
        await p.locator('#extra').evaluate(el => el.remove());
        await checkLayout(p);
        await p.locator('#room').evaluate(el => el.remove());
        await p.waitForTimeout(500);
        await p.locator(shortcut).tap();
        assert.deepEqual(await p.evaluate(() => taps), ['room', 'search', 'room'], 'avoid unrelated actions if the room button disappears');

        const legacy = await p.evaluate(() => [true, false].map(mobileRightMenuButton => {
            localStorage.cmu_settings_v010_beta = JSON.stringify({ mobileRightMenuButton });
            return cmu.loadSettings().mobileRightMenuPosition;
        }));
        assert.deepEqual(legacy, ['both', 'off']);
        await p.evaluate(() => history.pushState({}, '', '/'));
        await p.locator(shortcut).waitFor({ state: 'detached' });
        assert.equal(await p.locator('[data-cmu-room-anchor]').count(), 0);
        assert.deepEqual(p.errors, []);
        console.log('Mobile room menu placement, taps, remount and migration passed');
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
