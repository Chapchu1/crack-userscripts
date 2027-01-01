// The global Crack bar and the native room header fold independently. Search
// must never become the room target while the latter is hidden.
const assert = require('node:assert/strict');
const { browser, page, run, C, R } = require('./fixture.cjs');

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

async function checkFold(b, mode) {
    const compact = mode === 'compact';
    const p = await page(b, {
        width: compact ? 320 : 411, height: 759, dpr: 2.625,
        path: mode === 'late' ? '/stories/' + C + '/episodes/' + R : undefined
    });
    try {
        p.setDefaultTimeout(4000);
        await p.evaluate(mode => {
            localStorage.cmu_settings_v010_beta = JSON.stringify({ radiosonde: false, autoHideHeader: true });
            const site = document.querySelector('#wrtn-custom-global-header');
            site.style.cssText = 'position:fixed;top:0;width:100%;height:56px;background:#161616;padding:0 12px';
            let main = document.querySelector('main');
            let row = main.querySelector('header');
            row.id = 'roomTitle';
            row.style.cssText = 'height:56px;padding:0 10px;border-bottom:1px solid #444;background:#161616';
            row.firstElementChild.textContent = '연습 채팅방  〉';
            row.lastElementChild.insertAdjacentHTML('afterbegin', '<span>▤　⌕　</span>');
            row.querySelector('button').onclick = () => window.roomTap = true;
            if (mode === 'role') {
                const host = document.createElement('div');
                host.setAttribute('role', 'main');
                host.append(...main.children);
                main.replaceWith(host);
                main = host;
            } else if (mode === 'plain') {
                row.className = '';
                row.insertAdjacentHTML('beforeend', '<div role="menu" hidden></div>');
                row.insertAdjacentHTML('beforebegin', '<header id="news" style="position:absolute;top:0;width:100%">공지<button aria-label="더보기">···</button></header>');
            } else if (mode === 'compact') {
                const div = document.createElement('div');
                div.append(...row.children);
                row.replaceWith(div);
                div.id = row.id;
                div.style.cssText = row.style.cssText + ';display:flex;align-items:center;justify-content:space-between';
                row = div;
                row.className = 'h-12 justify-between border-b';
                row.style.height = '48px';
                row.querySelector('button').removeAttribute('aria-label');
                row.querySelector('button').innerHTML =
                    '<svg width="20" height="20"><path d="M11 11h2v2h-2 M1.99 12"/></svg>';
            }
            if (mode === 'late' || mode === 'compact') {
                // While the real row loads, a different pair of buttons can match the fallback.
                row.remove();
                if (mode === 'late') row.lastElementChild.insertAdjacentHTML('afterbegin', '<button>검색</button>');
                main.insertAdjacentHTML('afterbegin', '<div id="early"><button>공지</button><button>닫기</button></div>');
                const early = main.querySelector('#early');
                early.className = 'h-12 justify-between border-b';
                early.style.height = '48px';
                window.lateRow = row;
            }
            (mode === 'compact' ? document.body : main).style.paddingTop = '56px';
            main.id = 'chat';
            main.style.cssText += ';height:100dvh;display:flex;flex-direction:column';
            document.querySelector('#sc').style.height = 'calc(100dvh - 330px)';
            row.style.flexShrink = '0';
            document.querySelector('#compose').style.marginTop = 'auto';
            document.querySelector('.wrtn-markdown').style.paddingTop = '16px';
        }, mode);
        await run(p, 'm');
        await p.locator(bar).waitFor({state: 'hidden'});
        if (mode === 'late' || compact) {
            if (compact) {
                await p.evaluate(() => document.querySelector('#early').after(lateRow));
            } else {
                await p.evaluate(() => document.querySelector('#early').after(lateRow.cloneNode(false)));
                await p.waitForTimeout(350); // A separate render after the scan cooldown.
                await p.evaluate(() => document.querySelector('#roomTitle').append(...lateRow.children));
            }
        }
        const title = p.locator('#roomTitle');
        const top = async () => (await p.locator('#sc').boundingBox()).y;
        if (mode === 'role' && process.env.AD_SHOT) {
            await p.screenshot({ path: process.env.AD_SHOT + '-fold.png', scale: 'css' });
        }
        await title.waitFor({state:'hidden'});
        if (mode === 'plain') {
            assert.equal(await p.locator('#news').isVisible(), true, 'leave an unrelated more button alone');
            await p.locator('#news').evaluate(el => el.remove());
        }
        if (mode === 'late' || compact) {
            await p.locator('#early').waitFor({state:'visible'});
            await p.locator('#early').evaluate(el => el.remove());
        }
        assert.equal(await top(), 0, mode + ' has no reserved header space');
        if (compact) {
            await p.evaluate(() => document.body.style.paddingTop = '19px');
            await p.waitForFunction(() => document.querySelector('#sc').getBoundingClientRect().y === 19);
            await p.evaluate(() => document.body.style.paddingTop = '56px');
            await p.waitForFunction(() => document.querySelector('#sc').getBoundingClientRect().y === 0);
        }
        await p.locator('#cmu-top-reveal-handle').tap();
        await p.locator('#hamb').tap({trial:true});
        if (mode === 'role' && process.env.AD_SHOT) {
            await p.screenshot({ path: process.env.AD_SHOT + '-site.png', scale: 'css' });
        }
        assert.equal(await title.isVisible(), false);
        assert.equal(await top(), 0, 'site menu floats over chat');
        assert.equal(await p.locator('.wrtn-markdown').first().evaluate(el => getComputedStyle(el).paddingTop), '16px');
        await p.touchscreen.tap(145, 310);
        await title.locator('button').last().tap({trial:true});
        assert.equal((await title.boundingBox()).y, 56, 'both rows stack');
        await title.locator('button').last().tap();
        assert.equal(await p.evaluate(() => window.roomTap), true);
        await p.locator(bar).waitFor({state:'hidden', timeout:4800});
        await p.waitForFunction(() => document.querySelector('#roomTitle').getBoundingClientRect().y === 0);
        assert.equal(await top(), 0, 'room menu alone floats over chat');
        await p.touchscreen.tap(145, 310);
        await title.waitFor({state:'hidden'});
        assert.equal(await top(), 0, 'closing both menus leaves chat in place');
        await p.evaluate(() => cmu.setSettingFromQ('autoHideHeader', false));
        await title.waitFor({state:'visible'});
        assert.equal(await top(), compact ? 104 : 112, 'native layout restored');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

(async () => {
    const b = await browser();
    try {
        for (const mode of ['role', 'compact', 'late', 'plain']) await checkFold(b, mode);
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
