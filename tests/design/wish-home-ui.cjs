'use strict';
// Synthetic profiles, with the real mobile manager and its offline room store.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {browser, page, run} = require('./fixture.cjs');

test('residence cards on a 320px screen', async t => {
    const b = await browser();
    t.after(() => b.close());
    for (const theme of ['light', 'dark']) await t.test(theme, async t => {
        const p = await page(b, {width: 320, height: 759});
        t.after(() => p.close());
        p.setDefaultTimeout(6000);
        await p.context().setOffline(true);
        await p.emulateMedia({colorScheme: theme});
        await p.evaluate(mode => {
            document.documentElement.classList.toggle('dark', mode === 'dark');
            document.body.dataset.theme = mode;
            localStorage.setItem('wish-rp-display-mode-v1', mode);
        }, theme);
        await run(p, 'rp');
        await p.waitForFunction(() => rp.state.routeReady && rp.state.modal && !rp.state.recovering);
        const timeline = await p.evaluate(() => {
            const room = rp.state.currentRoom;
            room.slots.push(
                {id:'home-known', group:'character', title:'서린', aliases:[], enabled:true, content:'거주지: 서해오피스텔'},
                {id:'home-unknown', group:'character', title:'윤재', aliases:[], enabled:true, content:'현재 위치: 도서관'}
            );
            return room.activeLogTimeline || '기본 시간선';
        });

        const screen = async stage => {
            await p.waitForTimeout(300);
            if (process.env.AD_SCREENSHOTS) await p.screenshot({
                path: process.env.AD_SCREENSHOTS + '/wish-home-320-' + theme + '-' + stage + '.png', scale:'css'
            });
        };
        const fits = async locator => {
            const size = await locator.evaluate(el => {
                const bounds = el.getBoundingClientRect();
                return [bounds.left, bounds.right, el.scrollWidth, el.clientWidth];
            });
            const [left, right, scroll, width] = size;
            assert(left >= -1 && right <= 321 && scroll <= width + 1, 'Horizontal overflow ' + JSON.stringify(size));
        };
        await p.locator('.m3-bottomnav [data-arg="cognition"]').tap();
        await p.locator('[data-act="cogSub"][data-arg="cards"]').tap();
        const group = p.locator('[data-ws-group="residences"]');
        const edit = group.locator('[data-ws-action="edit-home"][data-name="서린"]');
        const openGroup = async () => {
            await group.waitFor();
            if (!await group.evaluate(el => el.open)) await group.locator(':scope > summary').tap();
            await edit.waitFor();
            await group.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
            await fits(group);
            await fits(edit);
        };
        await openGroup();
        assert.match(await group.innerText(), /서해오피스텔/);
        assert.doesNotMatch(await group.innerText(), /도서관/, 'A current location does not establish a home');
        assert.deepEqual(await p.evaluate(() => rp.state.currentRoom.wishSuite.residences || []), []);
        await screen('automatic');

        await edit.tap();
        const dialog = p.locator('#wish-suite-editor');
        const place = dialog.locator('[name="place"]');
        await place.fill('푸른마을');
        await fits(dialog.locator('.ws-dialog'));
        await fits(place);
        await screen('edit');
        await dialog.locator('footer').getByRole('button', {name:'저장', exact:true}).tap();
        await dialog.waitFor({state:'detached'});
        await openGroup();
        await group.getByText(/푸른마을/).first().waitFor();
        await screen('saved');
        const saved = await p.evaluate(() => {
            const room = rp.state.currentRoom;
            return {
                rows: room.wishSuite.residences.map(({name, place, timeline}) => ({name, place, timeline})),
                source: room.slots.find(s => s.id === 'home-known')?.content
            };
        });
        assert.deepEqual(saved.rows, [{name:'서린', place:'푸른마을', timeline}]);
        assert.equal(saved.source, '거주지: 서해오피스텔');
        const stored = () => p.evaluate(() => new Promise((resolve, reject) => {
            const q = rp.state.db.transaction('rooms').objectStore('rooms').get(rp.state.currentRoom.chatId);
            q.onsuccess = () => resolve(q.result.wishSuite.residences);
            q.onerror = () => reject(q.error);
        }));
        assert.deepEqual(await stored(), saved.rows);
        await edit.tap();
        await dialog.locator('footer').getByRole('button', {name:'고정 해제', exact:true}).tap();
        await dialog.waitFor({state:'detached'});
        await openGroup();
        assert.match(await group.innerText(), /서해오피스텔/);
        assert.deepEqual(await stored(), []);
        assert.deepEqual(p.errors, []);
    });
});
