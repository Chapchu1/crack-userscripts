// Cached answer prices and the loaded model sample are different populations.
const assert = require('node:assert/strict');
const path = require('node:path');
const { browser, page, run, R, C } = require('./fixture.cjs');

const roomB = '3'.repeat(24);
const roomC = '4'.repeat(24);
const key = 'cac:measured-costs:v1:';
const confirmed = (amount, isReroll = false) => ({ amount, confidence: 'confirmed', isReroll });
const item = (id, token, extra = {}) => ({ _id: id.repeat(24), role: 'assistant', crackerModel: token, ...extra });
const endpoint = id => 'https://crack-api.wrtn.ai/crack-gen/v3/chats/' + id + '/messages?limit=15';
const stats = '#cmu-settings-panel .cmu-room-stats';

async function check(b) {
    const p = await page(b, { width: 390, height: 830, dpr: 2.625, path: '/stories/' + C + '/episodes/' + R });
    p.setDefaultTimeout(5000);
    try {
        const costs = {
            [key + R]: JSON.stringify({
                ['a'.repeat(24)]: confirmed(70), ['b'.repeat(24)]: confirmed(121, true),
                ['c'.repeat(24)]: { amount: 300, confidence: 'estimated', isReroll: true },
                ['d'.repeat(24)]: { amount: 12 }, ['e'.repeat(24)]: confirmed(0),
                ['f'.repeat(24)]: confirmed(-40), bad: confirmed(555)
            }),
            [key + roomB]: JSON.stringify({
                ['a'.repeat(24)]: confirmed(30), ['b'.repeat(24)]: confirmed(60), ['c'.repeat(24)]: confirmed(180)
            }),
            [key + roomC]: JSON.stringify({ ['c'.repeat(24)]: { amount: 14, confidence: 'estimated' } })
        };
        await p.evaluate(costs => { Object.assign(localStorage, costs); }, costs);
        const rows = [
            item('a', 'prochat_1_0'), item('b', 'prochat_1_0'), item('b', 'prochat_1_0'),
            item('c', 'ultrachat_1_0'), item('d', 'ignore', { role: 'user' }),
            item('e', 'ignore', { isIntroMessage: true }), item('f', null),
            item('1', 'fromparent', { chatId: roomB }),
            item('2', 'foreign', { chat_id: roomB }),
            item('3', 'inherited', { chatId: roomB }),
            item('4', 'mixedroom', { chat_id: roomB }),
            item('5', 'fromparent', { chatId: roomB }), item('6', 'foreign', { chat_id: roomB })
        ];
        for (const [id, messages] of [[R, rows], [roomB, [item('a', null, { chatMode: 'pro' })]]]) {
            await p.route(endpoint(id), r => r.fulfill({ json: { result: 'SUCCESS', data: { messages } } }));
        }
        await run(p, 'm');
        for (const id of [R, roomB]) await p.evaluate(url => fetch(url).then(r => r.json()), endpoint(id));
        await p.locator('#cmu-settings-button').tap();
        await p.locator('.cmu-tab[data-tab=dashboard]').tap();
        const card = p.locator(stats), summary = card.locator('summary');
        await p.waitForTimeout(380);
        await p.locator('.cmu-panel-body').evaluate(el => { el.scrollTop = 400; });
        const requests = [];
        p.on('request', r => requests.push(r.url()));
        const state = () => p.evaluate(() => JSON.stringify([localStorage, sessionStorage, window.dbGM]));
        const before = await state();
        const exists = await summary.count();
        if (exists) await summary.tap();
        if (process.env.AD_SCREENSHOTS) {
            await p.waitForTimeout(250);
            await p.screenshot({ path: path.join(process.env.AD_SCREENSHOTS, 'stats.png'), scale: 'css' });
        }
        assert.equal(exists, 1, '도구바에서 이 방의 답변 통계를 볼 수 있어야 함');
        const verify = async values => {
            for (const value of values) await card.getByText(value, { exact: true }).waitFor();
        };
        await verify(['유료 답변 2개', '재생성 1개', '평균 95.5개', '중앙값 95.5개', 'Prochat 1.0 2회', 'Ultrachat 1.0 1회']);
        const initialModels = await card.locator('.cmu-model-counts').innerText();
        await summary.focus();
        await p.keyboard.press('Enter');
        assert.equal(await card.evaluate(el => el.open), false);
        await p.keyboard.press('Space');
        await verify(['중앙값 95.5개']);
        assert.equal(await state(), before, '통계 열기와 접기 중 저장 내용 보존');
        assert.deepEqual(requests, [], '통계 조회 추가 요청 없음');
        await summary.tap();
        // Editing an inherited message can return a full row or only its changed text.
        const changes = [
            ['1', { ...rows.find(m => m._id === '1'.repeat(24)), content: '수정 후' }],
            ['3', { content: '수정 후' }],
            ['4', { chatId: R, content: '수정 후' }],
            ['5', { chatId: R, content: '변경' }], ['6', { chat_id: null, content: '변경' }],
            ['a', { content: '이 방에서 수정', crackerModel: 'ultrachat_1_0' }]
        ];
        for (const [digit, message] of changes) {
            const url = endpoint(R).split('?')[0] + '/' + digit.repeat(24);
            await p.route(url, r => r.fulfill({ json: { result: 'SUCCESS', data: { message } } }));
            await p.evaluate(url => fetch(url, {method: 'PATCH', body: JSON.stringify({message:'수정'})}).then(r => r.json()), url);
        }
        await summary.tap();
        await verify(['Prochat 1.0 1회', 'Ultrachat 1.0 2회']);
        const updatedModels = await card.locator('.cmu-model-counts').innerText();
        if (process.env.AD_SCREENSHOTS) await p.screenshot({path:path.join(process.env.AD_SCREENSHOTS,'branch.png'),scale:'css'});
        assert.doesNotMatch([initialModels,updatedModels].join(' / '), /ignore|fromparent|inherited|foreign|mixedroom/i);
        await p.locator('.cmu-tab[data-tab=badge]').tap();
        await p.locator('.cmu-tab[data-tab=dashboard]').tap();
        await verify(['유료 답변 2개']);
        for (const [id, expected] of [
            [roomB, ['유료 답변 3개', '재생성 0개', '평균 90개', '중앙값 60개', 'Pro 1회']],
            [roomC, ['확인된 유료 답변이 없어요.', '모델이 확인된 답변이 없어요.']]
        ]) {
            await p.evaluate(id => history.pushState({}, '', '/characters/test/chats/' + id), id);
            await p.waitForFunction(sel => !document.querySelector(sel)?.open, stats);
            assert.doesNotMatch(await card.textContent(), /Prochat|95\.5|Pro 1회/);
            await summary.click();
            await verify(expected);
        }
        await summary.tap();
        const many = Array.from({length: 1200}, (_, i) => ({
            _id: i.toString(16).padStart(24, '0'), role: 'assistant',
            crackerModel: 'model' + 'x'.repeat(45) + (i % 20)
        }));
        await p.route(endpoint(roomC), r => r.fulfill({ json: { result: 'SUCCESS', data: { messages: many } } }));
        await p.evaluate(url => fetch(url).then(r => r.json()), endpoint(roomC));
        await p.setViewportSize({ width: 320, height: 695 });
        await summary.tap();
        await card.getByText(/60회$/).first().waitFor();
        assert.equal(await card.locator('.cmu-model-counts span').count(), 20);
        assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await p.keyboard.press('Escape');
        await p.locator('#cmu-settings-panel').waitFor({ state: 'hidden' });
        for (const [name, data] of Object.entries(costs)) {
            assert.equal(await p.evaluate(name => localStorage.getItem(name), name), data);
        }
        assert.deepEqual(p.errors, []);
        console.log('mobile-stats passed — 3 rooms, confirmed prices, model samples, keyboard, storage and requests');
    } finally { await p.close(); }
}

(async () => {
    const b = await browser();
    try { await check(b); } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
