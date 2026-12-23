'use strict';
const assert = require('node:assert/strict');
const {test, before, after} = require('node:test');
const {browser, page, run, R} = require('./fixture.cjs');

const key = 'cmu_chat_draft_v2:' + R;
const selector = '#compose .__chat_input_textarea';
const stored = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
let b;
before(async () => { b = await browser(); });
after(async () => { await b?.close(); });

async function room(t) {
    const p = await page(b);
    t.after(async () => { await p.close(); assert.deepEqual(p.errors, []); });
    await p.context().setOffline(true);
    // Isolate the tested GET from unrelated startup reads. All responses are fixtures.
    await p.evaluate(() => {
        localStorage.cmu_settings_v010_beta = JSON.stringify({
            ...JSON.parse(localStorage.cmu_settings_v010_beta), notifyAttend: false, notifyCrack: false,
            dashboard: false, modelIcon: false, answerCost: false, badgeChars: false, badgeTime: false
        });
    });
    p.setDefaultTimeout(8000);
    return p;
}

test('a blank composer remount during pagehide preserves the unsent draft', async t => {
    const p = await room(t);
    // Fire the lifecycle event precisely between adopting the new editor and restore.
    await run(p, 'm', undefined, js => js.replace('function cmuDraftScheduleRestore() {',
        '$& window.beforeRestore?.(CMU_DRAFT.input);'));
    const editor = p.locator(selector);
    await editor.fill('작성 중인 문장');
    await p.waitForFunction(k => !!localStorage.getItem(k), key);
    await editor.evaluate((el, k) => {
        const next = el.cloneNode(false);
        next.value = '';
        window.beforeRestore = input => {
            if (input !== next) return;
            delete window.beforeRestore;
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
            window.savedOnHide = JSON.parse(localStorage.getItem(k));
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        };
        el.replaceWith(next);
        next.focus();
    }, key);
    await p.waitForFunction(() => 'savedOnHide' in window);
    assert.equal(await p.evaluate(() => window.savedOnHide?.text), '작성 중인 문장');
    await p.waitForFunction(sel => document.querySelector(sel).value === '작성 중인 문장', selector);
    await editor.fill('');
    assert.equal(await stored(p), null, 'deliberate deletion must still work');
});

test('a failed message lookup keeps the send pending until a verified read', async t => {
    const p = await room(t);
    const msg = { id: 'new', role: 'user', content: '확인이 필요한 글', createdAt: Date.now() };
    let ready = false, reads = 0, verified = 0, writes = 0;
    await p.route(/\/messages(?:\?|$)/, r => {
        if (r.request().method() !== 'GET') ++writes;
        else if (ready) ++verified;
        else ++reads;
        return ready ? r.fulfill({json: {result: 'SUCCESS', data: {messages: [msg]}}})
            : r.fulfill({status: 401, json: {success: false}});
    });
    await p.evaluate(({key, R, msg}) => {
        localStorage.setItem(key, JSON.stringify({v: 2, roomId: R, text: msg.content,
            updatedAt: msg.createdAt, pendingAt: msg.createdAt, pendingSend: true, baselineIds: []}));
    }, {key, R, msg});
    await run(p, 'm');
    await p.waitForTimeout(1800); // Includes the second stored-send check at +650ms.
    assert(reads > 0);
    assert.equal((await stored(p))?.pendingSend, true);
    assert.equal(await p.locator(selector).inputValue(), '');
    ready = true;
    await p.evaluate(() => {
        document.cookie = 'access_token=offline-renewed; path=/';
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await p.waitForFunction(k => !localStorage.getItem(k), key);
    assert(verified > 0, 'only clear pending after a successful read');
    assert.equal(await p.locator(selector).inputValue(), '');
    assert.equal(writes, 0);
});

test('repeated 401s back off, a fresh session can read immediately', async t => {
    const p = await room(t);
    let reads = 0;
    await p.route('**/crack-cash/crackers', r => {
        ++reads;
        return r.request().headers().authorization === 'Bearer offline-renewed'
            ? r.fulfill({json: {result: 'SUCCESS', data: {quantity: 123}}})
            : r.fulfill({status: 401, json: {success: false}});
    });
    await run(p, 'm', undefined, js => js.replace('log(`loaded ${VERSION}`);', 'window.readBalance = fetchBalance; $&'));
    await p.evaluate(async () => {
        for (let i = 0; i < 4; i++) await window.readBalance().catch(() => null);
    });
    assert.equal(reads, 1);
    const balance = await p.evaluate(() => {
        document.cookie = 'access_token=offline-renewed; path=/';
        return window.readBalance();
    });
    assert.equal(balance, 123);
    assert.equal(reads, 2);
});

test('older GET cannot overwrite a newer forced verification', async t => {
    const p = await room(t);
    await run(p, 'm', undefined, js => js.replace('log(`loaded ${VERSION}`);',
        'window.checkPage = cmuSharedMessagePage; $&'));
    const first = Promise.withResolvers();
    let reads = 0;
    const reply = (route, id) => route.fulfill({json: {result: 'SUCCESS', data: {messages: [{id, role: 'user', content: id}]}}});
    await p.route('**/messages?*', route => {
        if (++reads === 1) first.resolve(route);
        else return reply(route, 'new');
    });
    await p.evaluate(R => { window.slow = checkPage(R, '', true); }, R);
    const blocked = await first.promise;
    assert.equal(await p.evaluate(async R => (await checkPage(R, '', true)).arr[0].id, R), 'new');
    await reply(blocked, 'old');
    await p.evaluate(() => slow);
    assert.equal(await p.evaluate(async R => (await checkPage(R)).arr[0].id, R), 'new');
    assert.equal(reads, 2);
});
