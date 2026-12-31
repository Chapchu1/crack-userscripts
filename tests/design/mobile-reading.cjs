// A mobile Crack history, with real native scrolling and an absolute composer.
// No network requests reach the site. All message content here is synthetic.
const assert = require('node:assert/strict');
const { browser, page, run } = require('./fixture.cjs');

async function chat(b, options = {}) {
    const p = await page(b, { path: options.edge && '/stories/111111111111111111111111/episodes/222222222222222222222222',
        width: 411, height: 759, dpr: 2.625 });
    await p.evaluate(({ reverse, native, edge }) => {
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
        if (edge) {
            const list = document.createElement('div');
            list.style.cssText = 'display:flex;flex-direction:column;min-height:100%;flex-shrink:0';
            sc.prepend(list);
            list.append(stack, host);
            last.dataset.role = 'assistant';
            last.querySelector('.wrtn-markdown p').style.height = '250px';
            last.querySelector('#actions').insertAdjacentHTML('beforeend',
                '<span class="dropdown-button"><button aria-label="메시지 옵션">…</button></span>');
            box.querySelector('textarea').value = '초안 유지';
            stack.style.paddingBottom = '510px';
            if (edge === 'nested') list.style.overflowY = 'auto';
            if (edge === 'reverse') {
                sc.style.display = 'flex';
                sc.style.flexDirection = 'column-reverse';
            }
            if (edge === 'sticky') {
                host.style.position = 'sticky';
                stack.style.paddingBottom = '287px';
            }
            if (edge === 'arrow') stack.insertAdjacentHTML('afterend', '<div style="position:absolute;right:18px;bottom:228px">' +
                '<button aria-label="맨 아래로">맨 아래로</button></div>');
            if (edge === 'wrapper') {
                stack.style.paddingBottom = '222px';
                last.tabIndex = -1;
                last.style.minHeight = (last.offsetHeight + 290) + 'px';
            }
            if (edge === 'hidden') stack.insertAdjacentHTML('afterbegin',
                '<div data-message-group-id="placeholder" hidden></div>');
            if (edge === 'transform') last.style.transform = 'translateZ(0)';
            if (edge === 'solo') localStorage.cmu_settings_v010_beta = JSON.stringify({
                keyboardCustom: true, keyboardReadingLift: false, keyboardComposerAssist: true,
                editCaretGuard: false, scrollLock: false, restoreReading: false
            });
        }
        sc.scrollTop = sc.scrollHeight;
        window.lastLine = () => document.querySelector('#latest p');
        window.jump = () => Element.prototype.scrollTo.call(sc, { top: sc.scrollHeight, behavior: 'instant' });
        window.reading = () => ({
            y: sc.scrollTop, gap: box.getBoundingClientRect().top - Math.max(...Array.from(last.children, n => n.getBoundingClientRect().bottom)),
            remaining: sc.scrollHeight - sc.clientHeight - sc.scrollTop,
            lift: sc.style.getPropertyValue('--cmu-lift-space')
        });
    }, options);
    await run(p, 'm', undefined, src => src
        .replace('const prev = writing;', 'if (window.midWrites) window.midWrites.push(value); const prev = writing;')
        .replace('o.expire = setTimeout(() => {', 'o.expire = setTimeout(window.expireWait = () => {')
        .replace('log(`loaded ${VERSION}`);',
        'window.reader=CMU_READING; window.freeScroll=cmuScrollLockFree; log(`loaded ${VERSION}`);'));
    if (options.edge) {
        await p.evaluate(() => cmu.setSettingFromQ('radiosonde', true));
        await p.waitForSelector('#igx-live-popup.inline', { state: 'attached', timeout: 4000 });
    }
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
            assert.ok(v.remaining < 2, kind+' must end at the native scroll limit, remaining '+v.remaining);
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
        const switchGap = await p.evaluate(async () => {
            const footer = document.querySelector('#footer');
            footer.outerHTML = '<div style="display:contents"><div id="opt" tabindex="0" role="switch" style="height:130px"></div></div>';
            await new Promise(r => setTimeout(r, 200));
            jump();
            await new Promise(r => setTimeout(r, 200));
            return document.querySelector('#compose').getBoundingClientRect().top -
                document.querySelector('#opt').getBoundingClientRect().bottom;
        });
        assert.ok(switchGap >= 4 && switchGap < 48, 'keep a switch inside a boxless footer reachable');
        await p.evaluate(() => {
            document.querySelector('#sc').setAttribute('data-virtuoso-scroller', 'true');
            freeScroll(0); jump();
        });
        assert.ok((await measure(p)).remaining < 2, 'preserve space for unmounted virtual items');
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
// Edge Back keeps the editor focused. The native list can reserve space
// inside a reply, next to it or in the stack, even when the viewport shrinks.
async function cycles(b) {
    const p = await chat(b, { reverse: true });
    try {
        await p.evaluate(() => {
            Object.defineProperty(navigator, 'virtualKeyboard', { value: Object.assign(new EventTarget(), {
                overlaysContent: false, boundingRect: new DOMRect(0, 406, 411, 353)
            }) });
            const edit = document.createElement('div');
            edit.contentEditable = 'true';
            edit.className = '__chat_input_textarea ProseMirror';
            edit.textContent = '남겨 둔 초안';
            edit.style.height = '40px';
            document.querySelector('#compose textarea').replaceWith(edit);
            const sc = document.querySelector('#sc'), list = sc.firstElementChild;
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:flex;flex-direction:column;min-height:100%';
            sc.prepend(wrap);
            wrap.append(list, document.querySelector('#compose').parentElement);
            window.lastGap = () => {
                const row = document.querySelector('#latest');
                const parts = [...row.children].filter(el => el.id !== 'reserve');
                const edge = Math.min(sc.getBoundingClientRect().bottom, document.querySelector('#compose').getBoundingClientRect().top);
                return Math.round(edge - Math.max(...parts.map(el => el.getBoundingClientRect().bottom)));
            };
        });
        const resize = h => p.evaluate(height => {
            visualViewport.height = height;
            visualViewport.dispatchEvent(new Event('resize'));
        }, h);
        const swipe = async () => {
            await p.mouse.move(142, 100);
            await p.mouse.wheel(0, 1450);
            await p.waitForTimeout(270);
            return p.evaluate(() => {
                const sc = document.querySelector('#sc');
                const remaining = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
                if (remaining > 2) throw Error('unexpected space at native end: ' + remaining);
                return lastGap();
            });
        };
        const gaps = [];
        const input = p.locator('#compose .ProseMirror');
        for (const layout of ['plain', 'inside', 'outside']) {
            await p.evaluate(kind => {
                const row = document.querySelector('#latest');
                if (kind === 'inside') {
                    row.insertAdjacentHTML('beforeend', '<div id="reserve"><div style="height:280px"></div></div>');
                } else if (kind === 'outside') {
                    row.before(document.querySelector('#reserve'));
                    document.querySelector('main').append(document.querySelector('#compose').parentElement);
                }
                freeScroll(0);
                jump();
            }, layout);
            await p.waitForTimeout(400);
            await input.tap();
            await resize(405.33);
            await p.waitForTimeout(750);
            assert.equal(await p.locator('[data-cmu-keyboard-transcript]').count(), 1);
            const open = await swipe();
            if (layout === 'plain') {
                const touch = await p.context().newCDPSession(p);
                for (const [i, y] of [20, 40, 65, 90, 120, 150].entries()) {
                    await touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
                        touchPoints: [{ x: 140, y }] });
                    await p.waitForTimeout(40);
                }
                await p.waitForTimeout(140);
                await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                const selected = await measure(p, 840);
                assert.ok((await p.evaluate(() => lastGap())) < -55, 'swipe into history with the keyboard open');
                await p.evaluate(() => jump());
                assert.ok(Math.abs((await measure(p)).y - selected.y) < 2,
                    'a cached native bottom jump cannot override a swipe with the keyboard open');
                await swipe();
                // A response arrives without unmounting the previous group.
                await p.evaluate(() => {
                    const old = document.querySelector('#latest');
                    old.id = 'prior';
                    old.insertAdjacentHTML('beforebegin', '<div id="latest" data-message-group-id="acb123abcdefabcdefabcdef">' +
                        '<div class="wrtn-markdown"><p>새 답변</p></div><div><button>수정</button></div>' +
                        '<div id="reserve" style="height:262px"></div></div>');
                });
                await p.waitForTimeout(250);
                const next = await swipe();
                assert.ok(next >= -1 && next < 48, 'a new answer must replace the previous endpoint ' + next);
                await p.evaluate(() => document.querySelector('#reserve').remove());
            }
            await resize(759);
            await p.waitForTimeout(620);
            const closed = await swipe();
            await p.waitForTimeout(650);
            gaps.push({ layout, open, closed, settled: await p.evaluate(() => lastGap()) });
            assert.ok(await input.evaluate(el => document.activeElement === el && el.textContent === '남겨 둔 초안'));
            assert.equal(await p.locator('[data-cmu-keyboard-transcript],[data-cmu-reading-lift]').count(), 0);
        }
        console.log({ gaps });
        for (const { layout, open, closed, settled } of gaps) {
            assert.ok(open >= -1 && open < 48, layout + ': excess space with keyboard open ' + open);
            assert.ok(closed >= 4 && closed < 48, layout + ': excess space after Back ' + closed);
            assert.ok(Math.abs(settled - closed) <= 1, layout + ': no late scroll after Back');
        }
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
// Reproduce the Edge recording using the browser's touch scroller. The strip
// above the draft and the reply's own action row are independently measured.
async function edgeTail(b, edge) {
    const p = await chat(b, { reverse: true, edge });
    try {
        const input = p.locator('#compose textarea');
        const client = await p.context().newCDPSession(p);
        const swipe = async (from, to) => {
            await p.evaluate(() => {
                window.lastMotion = performance.now();
                window.trackMotion ||= () => { window.lastMotion = performance.now(); };
                document.querySelector('#sc').addEventListener('scroll', window.trackMotion);
            });
            for (let i = 0; i <= 5; i++) {
                await client.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
                    touchPoints: [{ x: 130, y: from + (to - from) * i / 5 }] });
                await p.waitForTimeout(20);
            }
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            // A full fling can last longer than 390 ms. Check the actual
            // resting position, and fail if the list never stops moving.
            await p.evaluate(() => { window.lastMotion = performance.now(); });
            await p.waitForFunction(() => performance.now() - lastMotion >= 250, null, {timeout:2500});
        };
        const gap = () => p.evaluate(() => {
            const bar = document.querySelector('#igx-live-popup').getBoundingClientRect();
            const row = document.querySelector('#actions').getBoundingClientRect();
            return Math.round(bar.top - row.bottom);
        });
        const resize = h => p.evaluate(h => {
            visualViewport.height = h;
            visualViewport.dispatchEvent(new Event('resize'));
        }, h);
        await p.evaluate(() => { freeScroll(0); jump(); });
        await p.waitForTimeout(240);
        const closed = await gap();
        const excess = await p.evaluate(()=> {
            const sc = document.querySelector('#sc');
            return (getComputedStyle(sc).flexDirection === 'column-reverse' ? 0 : sc.scrollHeight-sc.clientHeight) - sc.scrollTop;
        });
        assert.ok(excess < 2, edge+' has '+excess+'px of hidden scroll range');
        await input.tap({ timeout: 3000 });
        await resize(405.33);
        await p.waitForTimeout(860);
        await swipe(159, 20);
        await swipe(159, 20);
        const open = await gap();
        await resize(759);
        await p.waitForTimeout(650);
        await swipe(455, 30);
        const back = await gap();
        await p.waitForTimeout(850);
        const settled = await gap();
        console.log({ edge, closed, open, back, settled });
        for (const value of [closed, open, back, settled])
            assert.ok(value >= -1 && value < 48, edge + ' actions to strip gap ' + value);
        assert.ok(Math.abs(settled - back) <= 1, 'no delayed shift');
        assert.ok(await input.evaluate(el => el === document.activeElement && el.value === '초안 유지'));
        assert.ok(await p.locator('#actions button').first().evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        }), 'the last action must be usable');
        await swipe(60, 355);
        assert.ok(await gap() < -90, 'free to swipe away from the end');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
// A short outgoing message can be followed by a centered animated dot in
// a full-height placeholder, before the network reports a new answer.
async function edgeWait(b, edge) {
    const p = await chat(b, { reverse:true, edge });
    try {
        await p.evaluate(() => { freeScroll(0); jump(); });
        await p.waitForTimeout(300);
        const anchor = await p.evaluate(edge => {
            const row = document.querySelector('#latest'), top = row.getBoundingClientRect().top;
            if (!reader.prepareSend()) throw Error('pending send did not start');
            row.insertAdjacentHTML('beforebegin',
                '<div data-message-group-id="bead123abcdefabcdefabcde" data-role="user" id="sent"><div class="wrtn-markdown"><p>짧은 메시지</p></div></div>');
            row.parentElement.insertAdjacentHTML('afterbegin', '<div id="pending" ' +
                (edge === 'nested' ? 'role="progressbar"' : '') +
                ' style="min-height:320px;display:flex;align-items:center;justify-content:center">' +
                '<span id="dot" class="animate-pulse" style="width:16px;height:16px;border-radius:50%;background:#999"></span></div>');
            return top;
        },edge);
        await p.waitForTimeout(420);
        const drift = () => p.evaluate(top => document.querySelector('#latest').getBoundingClientRect().top-top,anchor);
        const waiting = await drift();
        await p.evaluate(() => { expireWait(); jump(); });
        await p.waitForTimeout(380);
        const delayed = await drift();
        await p.evaluate(() => { freeScroll(0); jump(); });
        await p.waitForTimeout(320);
        const stats = await p.evaluate(() => {
            const sc = document.querySelector('#sc'), dot = document.querySelector('#dot').getBoundingClientRect();
            return {
                gap: document.querySelector('#igx-live-popup').getBoundingClientRect().top - dot.bottom,
                above: dot.top - document.querySelector('#sent').getBoundingClientRect().bottom,
                left: (getComputedStyle(sc).flexDirection === 'column-reverse'?0:sc.scrollHeight-sc.clientHeight) - sc.scrollTop
            };
        });
        console.log({edge, waiting, delayed, ...stats});
        assert.ok(Math.abs(waiting)<2 && Math.abs(delayed)<2, 'keep reading during long generation wait');
        assert.ok(stats.gap>=4 && stats.gap<48 && stats.above>=-1 && stats.above<48, 'preserve dot without empty row');
        assert.ok(Math.abs(stats.left)<2, 'native range must stop below the loading dot');
        await p.evaluate(() => { document.querySelector('#pending').innerHTML = '<button>새 답변</button>'; });
        await p.waitForTimeout(360);
        assert.equal(await p.locator('#pending').evaluate(el => el.style.minHeight), '320px');
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}


async function edgeStream(b, edge) {
    const p = await chat(b, { reverse: true, edge });
    try {
        await p.evaluate(() => {
            freeScroll(0);
            // A pending reply is a sibling until the site adds a group ID.
            const row = document.querySelector('#latest');
            row.insertAdjacentHTML('beforebegin', '<div id="stream" style="min-height:900px">' +
                '<div class="wrtn-markdown"><pre class="animate" style="margin:0;height:105px">생성 중</pre></div></div>');
            jump();
        });
        await p.waitForTimeout(350);
        const fling = () => p.evaluate(() => {
            const sc = document.querySelector('#sc');
            const md = document.querySelector('#stream .wrtn-markdown');
            const last = document.querySelector('#stream button') || md;
            const native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
            native.set.call(sc, sc.scrollHeight);
            return Math.round(document.querySelector('#igx-live-popup').getBoundingClientRect().top -
                last.getBoundingClientRect().bottom);
        });
        const first = await fling();
        const resized = await p.locator('#stream').evaluate(el => el.offsetHeight);
        await p.evaluate(() => {
            document.querySelector('#stream pre').style.height = '515px';
            document.querySelector('#stream').insertAdjacentHTML('beforeend', '<button>계속</button>');
        });
        await p.waitForTimeout(250);
        const grown = await fling();
        await p.evaluate(() => { document.querySelector('#stream pre').style.height = '1110px'; });
        await p.waitForTimeout(250);
        const full = await fling();
        const usable = await p.locator('#stream button').evaluate(button => {
            const r = button.getBoundingClientRect();
            return button.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2));
        });
        await p.evaluate(() => { document.querySelector('#stream').innerHTML = '<button>추천</button>'; });
        await p.waitForTimeout(250);
        const restored = await p.locator('#stream').evaluate(el => el.style.minHeight);
        console.log({edge, first, grown, full, resized, restored});
        for (const gap of [first,grown,full]) assert.ok(gap >= 4 && gap < 48, 'native gap below streamed reply ' + gap);
        assert.ok(resized < 900 && resized >= 105, 'remove only the unused height');
        assert.equal(usable, true, 'streamed action stays reachable');
        assert.equal(restored, '900px', 'restore a row reused for recommendations');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

// Replay both a held scroll and inertia. A correct settled screenshot alone
// misses an entire screen of blank space during the swipe.
async function edgeStatus(b, edge) {
    const p = await chat(b, { reverse: true, edge });
    try {
        const touch = await p.context().newCDPSession(p);
        const drag = async points => {
            for (const [i, y] of points.entries()) {
                await touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{x:150,y}] });
                await p.waitForTimeout(22);
            }
            await touch.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
        };
        await p.evaluate(() => {
            const sc = document.querySelector('#sc'), setter = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').set;
            window.readEnd = force => {
                if (force) setter.call(sc, sc.scrollHeight);
                const top = document.querySelector('#igx-live-popup').getBoundingClientRect().top;
                const line = document.querySelector('#line');
                const r = document.createRange();
                r.selectNodeContents(line);
                return [top-r.getBoundingClientRect().bottom, top, sc.scrollTop];
            };
            freeScroll(0); jump();
        });
        await p.waitForTimeout(300);
        const cases = {
            pending: '<div role="status" style="min-height:930px">$</div>',
            bare: '<div style="height:940px" id="line">세계관이 사용자의 행동 반영 중…</div>',
            nested: '<section style="min-height:920px"><div style="height:920px">$</div></section>',
            markdown: '<div class="wrtn-markdown" style="min-height:940px">$</div>',
            paragraph: '<div class="wrtn-markdown"><p style="min-height:940px;margin:0">$</p></div>',
            control: '<div role="status" style="height:900px"><button>취소</button>$</div>',
            spacing: '<div style="padding-bottom:940px;margin-bottom:95px">$</div>',
            spacer: '$<div style="height:930px;min-height:930px"></div>',
            lowPad: '<div style="height:900px">$</div>',
            noPad: '$<div style="height:900px"></div>',
            placeholder: '$<div data-message-group-id="ace123abcdefabcdefabcdef"><div style="min-height:930px"><span></span></div></div>',
            autoStatus: '<div style="height:100vh;overflow:auto">$</div>',
            locked: '<div style="height:940px!important;overflow:hidden">$</div>',
            guarded: '<div style="height:940px!important;max-height:940px!important">$</div>'
        };
        for (const [name, markup] of Object.entries(cases)) {
            await p.evaluate(({markup,name}) => {
                document.querySelector('#pending')?.remove();
                if (['lowPad','noPad','placeholder'].includes(name)) {
                    const padding = name === 'lowPad' ? 190 : name === 'noPad' ? 0 : 510;
                    document.querySelector('#latest').parentElement.style.paddingBottom = padding + 'px';
                }
                const html = markup.replace('$','<span class="animate-pulse" style="display:block;line-height:24px" id="line">세계관이 사용자의 행동 반영 중…</span>');
                document.querySelector('#latest').insertAdjacentHTML('beforebegin','<div id="pending">'+html+'</div>');
                freeScroll(0); jump();
            }, {markup,name});
            await p.waitForTimeout(320);
            if (name === 'guarded') {
                // Replacing a long reply can leave a reverse reader above
                // the end. Never require auto-follow. Ask for the actual end
                // once the new row exists, then test swipes beyond it.
                assert.ok(await p.evaluate(() => readEnd(false)[0]) < 48, 'no blank area on replacement');
                await p.evaluate(() => jump());
                await p.waitForTimeout(230);
            }
            const gaps = await p.evaluate(async force => {
                // The first read bypasses scrollTo wrappers except when the
                // site locks both dimensions and only the gesture guard applies.
                const values = [readEnd(force)[0]];
                for (let i=0; i<5; ++i) {
                    await new Promise(requestAnimationFrame);
                    values.push(readEnd(false)[0]);
                }
                return values;
            }, name !== 'guarded');
            console.log({edge,name,gap:gaps[0]});
            assert.ok(gaps.every(gap => gap >= 3 && gap < 48 && Math.abs(gap - gaps[0]) <= 1),
                edge+' '+name+' must stay at the actual line, gaps '+gaps);
            if (name === 'control') assert.ok(await p.locator('#pending button').evaluate(el => {
                const r = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.left + 3, r.top + 3));
            }), 'cancel control is reachable');
            if (name === 'autoStatus') {
                // Reuse that exact shell for the first token, controls
                // and a server ID, all without a resize of its parent.
                await p.evaluate(() => {
                    const shell = document.querySelector('#line').parentElement;
                    shell.innerHTML = '<div class="markdown-body"><p>새 답변</p></div><button>계속</button>';
                });
                for (const assigned of [false,true]) {
                    if (assigned) await p.evaluate(() => {
                        document.querySelector('#pending').dataset.messageGroupId = 'deed123abcdefabcdefabcde';
                    });
                    await p.waitForTimeout(260);
                    const space = await p.locator('#pending button').evaluate(el => {
                        jump();
                        return document.querySelector('#igx-live-popup').getBoundingClientRect().top -
                            el.getBoundingClientRect().bottom;
                    });
                    assert.ok(space >= 3 && space < 48,'no reservation after loading, gap '+space);
                }
                // A real nested scroller reusing the same shell still owns
                // its height, touch handling and independent scroll range.
                await p.evaluate(() => {
                    document.querySelector('#pending button').parentElement.innerHTML = '<pre style="height:1300px">INFO</pre>';
                });
                await p.waitForTimeout(250);
                assert.ok(await p.locator('#pending pre').evaluate(el => {
                    const card = el.parentElement;
                    card.scrollTop = 57;
                    return !card.hasAttribute('data-cmu-end-flow') && card.scrollTop === 57;
                }), 'return ownership to the scrollable INFO panel');
            }
            if (!['pending','locked','guarded'].includes(name)) continue;
            await p.waitForTimeout(300);
            await p.evaluate(() => {
                window.framesAtEnd = [];
                const sample = () => { framesAtEnd.push(readEnd(false)); window.endFrame = requestAnimationFrame(sample); };
                sample();
            });
            await drag([465,385,260,145,45]);
            await p.waitForTimeout(400);
            await drag([455,365,265,155,65]);
            await p.waitForTimeout(410);
            const trace = await p.evaluate(() => { cancelAnimationFrame(endFrame); return framesAtEnd; });
            assert.ok(trace.length >= 5);
            assert.ok(trace.every(row => row.every((x,i)=>Math.abs(x-trace[0][i])<=1)),
                edge+' no movement or bounce at the end '+JSON.stringify(trace.slice(0,15)));
            await drag([120,180,240,310,385]);
            await p.waitForTimeout(250);
            assert.ok((await p.evaluate(() => readEnd(false)))[0] < -85, 'scroll back into history');
            // Let the deliberate fling back into history finish before
            // replacing its DOM with the next independent test case.
            await p.waitForFunction(() => !reader.moving(), null, {timeout:6000});
            if (name === 'locked') {
                await p.evaluate(() => {
                    document.querySelector('#line').parentElement.innerHTML =
                        '<div class="markdown-body"><p style="height:1200px;margin:0">답변</p><button>계속</button></div>';
                });
                await p.waitForTimeout(320);
                const height = await p.locator('#pending button').evaluate(el => {
                    const shell = el.parentElement.parentElement;
                    return shell.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
                });
                assert.ok(height >= -1, 'a growing answer must not clip its actions');
            }
        }
        await touch.detach();
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}


// The server can assign the next answer's ID in place. A childList-only
// observer kept measuring the preceding message until a new room was opened.
async function liveTurns(b, edge) {
    const p = await chat(b, {reverse:true, edge});
    try {
        await p.evaluate(() => {
            const write = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').set;
            window.endGap = (travel = null, target = '#answer button') => {
                const port = document.getElementById('sc');
                if (travel != null) {
                    const limit = getComputedStyle(port).flexDirection === 'column-reverse' ? 0 :
                        port.scrollHeight - port.clientHeight;
                    write.call(port, limit - travel);
                }
                return Math.round(document.getElementById('igx-live-popup').getBoundingClientRect().top -
                    document.querySelector(target).getBoundingClientRect().bottom);
            };
            freeScroll(0);
            const past = document.getElementById('latest');
            past.insertAdjacentHTML('beforebegin', '<div id="answer" style="min-height:1250px">' +
                '<div class="wrtn-markdown"><pre style="height:300px">INFO</pre></div>' +
                '<div><button>다시</button></div></div>');
        });
        const check = async (phase, target) => {
            await p.waitForTimeout(300);
            const gaps = await p.evaluate(async target => {
                freeScroll(0);
                const samples = [endGap(0, target)];
                for (let i=0; i<5; ++i) {
                    await new Promise(requestAnimationFrame);
                    samples.push(endGap(null, target));
                }
                return samples;
            }, target);
            assert.ok(gaps.every(g => g >= 3 && g < 48 && Math.abs(g - gaps[0]) <= 1),
                edge+' '+phase+' physical endpoint '+gaps);
        };
        await check('stream');
        await p.evaluate(() => {
            document.getElementById('answer').dataset.messageGroupId = 'bead123abcdefabcdefabcde';
        });
        await check('saved in place');
        await p.addStyleTag({content:'#blank::after{display:block;content:"";height:1320px}'});
        await p.evaluate(() => {
            const row=document.getElementById('answer');
            row.style.minHeight='';
            row.insertAdjacentHTML('beforeend','<div id="blank"></div>');
        });
        await check('CSS-generated empty space');
        await p.evaluate(() => {
            const n=document.getElementById('blank');
            n.textContent='실제 답변';
            if (getComputedStyle(n,'::after').height!=='1320px') throw Error('the spacer now has real content');
            n.remove();
        });
        await p.evaluate(() => {
            const old = document.getElementById('answer');
            old.style.minHeight = '';
            old.insertAdjacentHTML('beforebegin', '<div id="waiting" data-message-group-id="baad123abcdefabcdefabcde" ' +
                'style="min-height:1250px"><span> </span></div>');
        });
        await p.waitForTimeout(200);
        await p.evaluate(() => { document.querySelector('#waiting span').firstChild.data = '생성 중'; });
        await check('first token in an empty group', '#waiting span');
        await p.evaluate(() => {
            document.getElementById('waiting').remove();
            const old = document.getElementById('answer');
            old.removeAttribute('id');
            old.insertAdjacentHTML('beforebegin', '<div id="answer" hidden data-message-group-id="feed123abcdefabcdefabcde">' +
                '<div class="wrtn-markdown"><pre style="height:540px">INFO</pre></div>' +
                '<div style="height:1300px"><button>수정</button></div>' +
                '<span class="cmu-message-badge" data-placement="fallback">12:15</span></div>');
        });
        await p.waitForTimeout(180);
        await p.evaluate(() => { document.getElementById('answer').hidden = false; });
        await check('revealed answer and action bar');
        await p.evaluate(() => {
            const old = window.previousPort = document.getElementById('sc');
            const next = document.createElement('div');
            next.id = 'sc';
            next.style.cssText = old.style.cssText;
            next.style.removeProperty('--cmu-end-room');
            old.replaceWith(next);
            next.append(...old.childNodes);
            document.querySelector('#answer pre').style.height = '980px';
        });
        await check('replaced viewport');
        assert.ok(await p.evaluate(() => reader.chatPort() === document.getElementById('sc') &&
            !previousPort.matches('[data-cmu-native-end],[data-cmu-end-room]')));
        // A gesture beginning in history must hit the native end even though
        // the touch guard only handles gestures that start at the bottom.
        const touch = await p.context().newCDPSession(p);
        await p.evaluate(() => { freeScroll(0); endGap(210); });
        await p.waitForTimeout(150);
        await p.evaluate(() => {
            window.travel = [];
            const sample = () => { travel.push(endGap()); window.travelFrame = requestAnimationFrame(sample); };
            sample();
        });
        for (const [i,y] of [465,395,300,195,95,25].entries()) {
            await touch.send('Input.dispatchTouchEvent', {type:i?'touchMove':'touchStart',touchPoints:[{x:140,y}]});
            await p.waitForTimeout(22);
        }
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await p.waitForTimeout(450);
        const trace = await p.evaluate(() => { cancelAnimationFrame(travelFrame); return travel; });
        assert.ok(trace[0] < -100 && trace.at(-1) >= 3 && Math.max(...trace) < 48, edge+' fling '+trace);
        await touch.detach();
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

// Final gaps alone miss repeated corrections during a single Edge fling.
// Simulate successive native compositor positions plus a resizing loading row.
async function edgeFling(b, edge) {
    const p = await chat(b, { reverse: true, edge });
    try {
        await p.evaluate(() => {
            freeScroll(0);
            const row = document.querySelector('#latest');
            row.insertAdjacentHTML('beforeend', '<div role="progressbar" style="height:38px">답변 생성 중</div>');
            jump();
        });
        const start = await measure(p, 300);
        const trace = await p.evaluate(async () => {
            const sc = document.querySelector('#sc'), row = document.querySelector('#latest');
            const native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
            const touch = (type, clientY) => row.dispatchEvent(Object.assign(new Event(type, {bubbles:true}),
                { touches: clientY == null ? [] : [{clientY}] }));
            const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
            const base = sc.scrollTop, steps = [];
            reader.beginOutput();
            touch('touchstart', 460);
            for (let i = 0; i < 16; i++) {
                if (i < 6) touch('touchmove', 425 - 35 * i);
                if (i === 6) touch('touchend');
                if (i === 4) row.lastElementChild.style.height = '48px';
                native.set.call(sc, base + 18 + 8 * i);
                await frame();
                steps.push(Math.round(sc.scrollTop - base));
            }
            return steps;
        });
        const after = await measure(p, 350);
        console.log({edge, trace, end:after.y - start.y});
        // The compositor must run out of scroll range at the last visible row.
        // The loader growing by 10px may add 10px of range, never the old blank padding.
        assert.ok(trace.every(n => n >= -1 && n <= 11), 'no travel into empty space during drag or inertia');
        assert.ok(trace.every((n,i) => !i || n >= trace[i-1]-1), 'no backwards jump during a fling');
        assert.ok(Math.abs(after.gap - start.gap) <= 2, 'settle to the updated last row');
        assert.ok(Math.abs((await measure(p, 250)).y - after.y) < 1, 'stationary after settling');
        if (edge === 'nested') {
            const positions = await p.evaluate(async () => {
                const sc = document.querySelector('#sc'), row = document.querySelector('#latest');
                const native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop');
                const offsets = [];
                for (let i = 0; i < 5; i++) {
                    row.dispatchEvent(new WheelEvent('wheel', {deltaY:30,bubbles:true}));
                    native.set.call(sc, sc.scrollTop + 30);
                    sc.dispatchEvent(new Event('scrollend'));
                    await new Promise(resolve => setTimeout(resolve, 85));
                    offsets.push(sc.scrollTop);
                }
                return offsets;
            });
            assert.ok(positions.every(y => Math.abs(y-after.y) <= 1),
                'wheel pulses stop at the native end ' + positions);
            assert.ok(Math.abs((await measure(p, 300)).y - after.y) < 2);
        }
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
async function toolbarBack(b) {
    const p = await chat(b);
    try {
        await p.evaluate(() => {
            document.querySelector('#compose').parentElement.style.paddingBottom = '10px';
            freeScroll(); jump();
        });
        const resize = height => p.evaluate(h => {
            visualViewport.height = h;
            visualViewport.dispatchEvent(new Event('resize'));
        }, height);
        await p.locator('#compose textarea').tap();
        await resize(405);
        const open = await measure(p, 750);
        assert.ok(parseFloat(open.lift) > 300);
        await p.mouse.move(150, 130);
        await p.mouse.wheel(0, -460);
        const chosen = await measure(p, 450);
        // The toolbar changes the layout independently of visualViewport.
        await p.evaluate(() => {
            document.querySelector('main').style.height = document.querySelector('#sc').style.height = '661px';
        });
        await resize(759);
        const closed = await measure(p, 1350);
        await p.mouse.wheel(0, 1600);
        const end = await measure(p, 300);
        console.log({ chosen, closed, end });
        assert.equal(closed.lift, '', 'a released lift must not survive Back');
        assert.ok(Math.abs(chosen.y - closed.y) < 2, 'keep manual reading after the toolbar changes');
        assert.ok(end.gap >= 4 && end.gap < 48, 'no residual space on the next swipe');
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
// Edge may replay its keyboard-open scroll offset after the composer has
// already returned. Record the paint frames, not only the final position.
async function lateClose(b) {
    const p = await chat(b, { reverse: true, edge: 'arrow' });
    try {
        await p.evaluate(() => { freeScroll(0); jump(); });
        await p.waitForTimeout(420);
        await p.locator('#compose textarea').tap();
        const resize = h => p.evaluate(height => {
            visualViewport.height = height;
            visualViewport.dispatchEvent(new Event('resize'));
        }, h);
        await resize(405.33);
        await p.waitForTimeout(900);
        await resize(759);
        await p.waitForFunction(() => reader.liftStatus()?.state === 'closing', null, { timeout: 2500 });
        const gaps = await p.evaluate(async () => {
            const sc = document.querySelector('#sc');
            const frame = () => new Promise(r => requestAnimationFrame(r));
            await new Promise(r => setTimeout(r, 130));
            const before = reading().gap;
            const native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').set;
            native.call(sc, sc.scrollTop - 204);
            const shifted = reading().gap;
            await frame();
            const first = reading().gap;
            await frame();
            const next = reading().gap;
            // A genuine gesture during the same close must still take priority.
            sc.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -130 }));
            native.call(sc, sc.scrollTop - 130);
            await frame();
            return { before, shifted, first, next, manual: reading().gap };
        });
        console.log({ lateClose: gaps });
        assert.ok(Math.abs(gaps.shifted - gaps.before) > 150, 'exercise a real late position change');
        assert.ok(Math.abs(gaps.first - gaps.before) <= 2 && Math.abs(gaps.next - gaps.before) <= 2,
            'no visible jump during dismissal');
        assert.ok(Math.abs(gaps.manual - gaps.before) > 100, 'user wheel wins during close');
        await p.waitForTimeout(500);
        assert.equal(await p.locator('[data-cmu-reading-lift]').count(), 0);
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}
// Edge can scroll the list before touchmove, especially after a pause,
// a direction change or a coalesced frame. Every native step must survive.
async function middleDrag(b, edge) {
    const p = await chat(b, { reverse:true, edge });
    try {
        const result = await p.evaluate(async edge => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            const wait = ms => new Promise(r => setTimeout(r, ms));
            const native = Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
            const touch = (type, y) => row.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),
                { touches: y == null ? [] : [{clientY:y}] }));
            const bottom = () => edge === 'reverse' ? 0 : sc.scrollHeight-sc.clientHeight;
            freeScroll(0);
            native.call(sc, bottom()-1860);
            await wait(250);
            const runs = [];
            for (const hold of [false,true,'busy']) {
                if (hold) reader.beginOutput();
                const before = sc.scrollTop;
                const errors = [], changes = [];
                window.midWrites = changes;
                let expected = before, y = 360;
                const check = () => errors.push(Math.round(sc.scrollTop-expected));
                const step = async (delta, ms=45) => {
                    expected += delta;
                    native.call(sc, expected);
                    if (hold === 'busy' && delta === -23) {
                        // Hold JS across the inertia timeout after the native
                        // offset has changed but before scroll is delivered.
                        const until = performance.now() + 225;
                        while (performance.now() < until) {}
                    }
                    await wait(ms);
                    check();
                };
                const move = d => touch('touchmove', y-=d);
                touch('touchstart',y);
                await step(24); move(24);
                move(18); await step(18);
                await wait(145);
                await step(11); move(11);
                await wait(140);
                await step(-17); move(-17);
                move(-45); await step(-45);
                await step(40); move(40);
                move(50); await step(50);
                await step(-62); move(-62);
                // A late native frame can be many times the last finger step.
                move(-8); await step(-8);
                touch('touchend');
                for (const d of [-62,-55,-49,-40,-32,-23,-15,-9,-4]) await step(d,24);
                await wait(300); check();
                // Mirror the fling back towards the end with no touchmove
                // during coasting. A new finger brakes and reverses it.
                touch('touchstart',y);
                move(9); await step(9);
                touch('touchend');
                for (const d of [65,58,50,37,31,22]) await step(d,24);
                touch('touchstart',y);
                await wait(125);
                await step(-9); move(-9);
                touch('touchend');
                await wait(320); check();
                window.midWrites = null;
                const writes = changes.length;
                jump(); await wait(200);
                const jumpError = Math.round(sc.scrollTop-expected);
                runs.push({ hold, writes, maxError: Math.max(...errors.map(Math.abs)), jumpError });
                freeScroll(0);
                native.call(sc, before);
                await wait(250);
            }
            return runs;
        },edge);
        console.log(edge,'middle',result);
        for (const run of result) {
            assert.equal(run.writes,0,'do not write against the finger or inertia');
            assert.ok(run.maxError<=1,'no mid-gesture kickback');
            assert.ok(Math.abs(run.jumpError)<=1,'keep final position when the site jumps');
        }
        const released = await p.evaluate(async edge => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            const wait = ms => new Promise(r => setTimeout(r,ms));
            const touch = (type,clientY) => row.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),
                {touches:clientY == null ? [] : [{clientY}]}));
            const gap = () => Math.round((edge==='reverse'?0:sc.scrollHeight-sc.clientHeight)-sc.scrollTop);
            const native = Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
            const positions = [];
            for (const end of ['touchend','touchcancel']) {
                freeScroll(0); jump();
                await wait(240);
                reader.beginOutput();
                touch('touchstart',250); touch('touchmove',370);
                native.call(sc,sc.scrollTop-120);
                await wait(end==='touchend'?190:55);
                positions.push(gap());
                touch(end);
                jump();
                await wait(280);
                positions.push(gap());
            }
            return positions;
        },edge);
        assert.deepEqual(released,[120,120,120,120],'do not grant momentum after pause or cancel');
        // Native compositor gestures only. Exercise both directions with
        // a stationary touch, a reversal and momentum away from either end.
        const client = await p.context().newCDPSession(p);
        await p.evaluate(() => {
            const md = document.querySelector('#latest .wrtn-markdown');
            md.innerHTML = Array.from({length:160},(_,i)=>'<p style="margin:0;height:50px">문단 '+i+'</p>').join('');
            freeScroll(0);
        });
        await p.waitForTimeout(320);
        const start = await p.evaluate(edge => {
            const sc = document.getElementById('sc');
            sc.scrollTop = (edge === 'reverse' ? 0 : sc.scrollHeight-sc.clientHeight)-4200;
            return sc.scrollTop;
        },edge);
        await p.waitForTimeout(250);
        await p.evaluate(() => { reader.beginOutput(); window.midWrites = []; });
        const positions = [];
        for (const [ys,delay] of [
            [[410,373,340,320,320,350,394,415,435],65],
            [[435,380,300,210,125],28],
            [[140,220,302,390,457],28]
        ]) {
            for (const [i,y] of ys.entries()) {
                await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:125,y}]});
                await p.waitForTimeout(ys[i-1]===y ? 165 : delay);
                positions.push(await p.evaluate(()=>document.getElementById('sc').scrollTop)-start);
            }
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await p.waitForTimeout(620);
        }
        const writes = await p.evaluate(()=>window.midWrites);
        console.log(edge,'compositor',positions,'writes',writes);
        assert.ok(positions[3]>50 && positions[8]<positions[3]-65, 'reverse while touching');
        assert.ok(positions[13]>positions[9]+200 && positions[18]<positions[14]-195, 'fling freely both ways');
        assert.deepEqual(writes,[],'do not fight native scrolling');
        await client.detach();
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// Position is measured on the reading line, never at the newest reply.
// New lines arrive while idle, while dragging, and after touchend.
async function stayPut(b,edge) {
    const p=await chat(b,{reverse:true,edge});
    try {
        const actual=await p.evaluate(async ()=>{
            const sc=document.getElementById('sc'), last=document.getElementById('latest');
            const wait=ms=>new Promise(r=>setTimeout(r,ms));
            const frame=()=>new Promise(requestAnimationFrame);
            const setter=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
            const touch=(type,clientY)=>last.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),
                {touches:clientY==null?[]:[{clientY}]}));
            const md=last.querySelector('.wrtn-markdown');
            md.innerHTML=Array.from({length:55},(_,i)=>'<p style="margin:0;height:50px">문단 '+i+'</p>').join('');
            freeScroll(0);await wait(240);jump();await wait(160);
            setter.call(sc,sc.scrollTop-530);await wait(220);
            const line=md.children[38];
            const top=()=>Math.round(line.getBoundingClientRect().top);
            const base=top();
            if (!reader.beginOutput()) throw Error('hold');
            const stream=document.createElement('div');
            stream.className='wrtn-markdown';
            last.before(stream);
            const grow=()=>stream.insertAdjacentHTML('beforeend','<p style="margin:0;height:18px">아래쪽 새 문장</p>');
            const errors={};
            let expected=base;
            const check=name=>{errors[name]=Math.max(errors[name]||0,Math.abs(top()-expected));};
            await wait(235);
            for (let i=0;i<6;++i) {
                await frame();grow();
                await new Promise(r=>setTimeout(r,0));check('idlePaint');
                await wait(65);check('idle');
            }
            touch('touchstart',420);
            for (let i=0;i<7;++i) {
                touch('touchmove',410-10*i);
                grow();
                setter.call(sc,sc.scrollTop+10);expected-=10;
                await wait(66);check('drag');
            }
            for (let i=0;i<6;++i) {
                grow();await wait(48);check('rest');
            }
            touch('touchend');
            for (let i=0;i<3;++i) {
                grow();await wait(46);check('release');
            }
            await wait(265);check('settle');
            // While reading, the last item can turn into a short answer.
            freeScroll(0);jump();await wait(235);
            reader.beginOutput();
            const prior=md.lastElementChild;
            const before=prior.getBoundingClientRect().top;
            if (before < 0 || before > document.getElementById('igx-live-popup').getBoundingClientRect().top)
                throw Error('need a visible line at shrink');
            stream.replaceChildren();
            await wait(390);
            errors.shrink=Math.abs(prior.getBoundingClientRect().top-before);
            for (let i=0;i<24;++i) {
                grow();
                await frame();
            }
            await wait(180);
            errors.regrow=Math.abs(prior.getBoundingClientRect().top-before);
            if (sc.hasAttribute('data-cmu-reading-room')) throw Error('growth must release the temporary space');
            reader.finishOutput();
            await wait(200);
            errors.finished=Math.abs(prior.getBoundingClientRect().top-before);
            last.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));
            jump();
            await wait(270);
            errors.endKey=Math.abs((getComputedStyle(sc).flexDirection==='column-reverse' ? 0 :
                sc.scrollHeight-sc.clientHeight)-sc.scrollTop);
            // Android may scroll the final 10px before it delivers touchmove.
            // An arriving line must not spend the same finger movement twice.
            freeScroll(0);
            setter.call(sc,sc.scrollTop-10);await wait(225);
            reader.beginOutput();
            const endLine=stream.lastElementChild, endY=endLine.getBoundingClientRect().top;
            touch('touchstart',420);
            setter.call(sc,sc.scrollTop+10);
            await wait(65);
            touch('touchmove',410);
            grow();await wait(120);
            touch('touchend');await wait(265);
            errors.lateTouch=Math.abs(endLine.getBoundingClientRect().top-endY+10);
            return errors;
        });
        console.log(edge,actual);
        assert.ok(Object.values(actual).every(n=>n<=1),'keep selected line through streaming');
        assert.deepEqual(p.errors,[]);
    } finally {await p.close();}
}


// Crossing the ten-turn limit must not hide the line being read, even
// briefly. On a reverse scrollport, the next scroll can unfold it again.
async function foldTest(b, edge) {
    const p = await page(b);
    try {
        await p.evaluate(edge => {
            const sc = document.getElementById('sc'), list = sc.firstElementChild;
            if (edge === 'reverse') {
                sc.style.cssText = 'display:flex;flex-direction:column-reverse';
                list.style.flexShrink = '0';
            } else if (edge === 'nested') list.style.overflowY = 'auto';
            list.replaceChildren();
            window.addTurnRow = i => list.insertAdjacentHTML('afterbegin',
                '<div data-message-group-id="' + i + '" style="height:34px">' +
                '<div class="wrtn-markdown" style="padding:0!important;height:34px">' +
                '<p style="height:30px;margin:0">대화 ' + i + '</p></div></div>');
            for (let i = 0; i < 20; i++) addTurnRow(i);
        }, edge);
        await run(p, 'm');
        await p.waitForTimeout(650);
        await p.evaluate(() => {
            const sc = document.getElementById('sc');
            sc.scrollTop = -sc.scrollHeight;
        });
        await p.waitForTimeout(320);
        const result = await p.evaluate(async () => {
            const sc = document.getElementById('sc');
            const row = sc.querySelector('[data-message-group-id="1"]');
            const line = row.querySelector('p'), before = line.getBoundingClientRect().top;
            const visible = before >= sc.getBoundingClientRect().top && before < sc.getBoundingClientRect().bottom;
            let folded = false;
            const watch = new MutationObserver(() => { folded = true; });
            watch.observe(row, { attributes:true, attributeFilter:['data-cmu-fold'] });
            window.dataLayer.push({event:'generate_open'});
            addTurnRow(20);
            addTurnRow(21);
            const reply = sc.querySelector('[data-message-group-id="21"] p');
            for (let i = 0; i < 8; i++) {
                reply.textContent += ' 답';
                await new Promise(resolve => setTimeout(resolve, 90));
            }
            watch.disconnect();
            const drift = line.getBoundingClientRect().top - before;
            const held = sc.hasAttribute('data-cmu-output-hold');
            window.dataLayer.push({event:'generate_done'});
            return { visible, folded, drift, held };
        });
        console.log(edge, 'fold', result);
        assert.ok(result.visible && result.held, 'exercise a visible older line during generation');
        assert.ok(!result.folded && Math.abs(result.drift) < 2, 'keep the visible old turn while a new reply streams');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

// Send native touch events to the browser while new paragraphs are still
// arriving. Keep the same visible line after braking, release and completion.
async function realLive(b, edge) {
    const p = await chat(b, {reverse:true,edge});
    try {
        const client = await p.context().newCDPSession(p);
        await p.evaluate(async()=>{
            const last=document.querySelector('#latest'), wait=ms=>new Promise(r=>setTimeout(r,ms));
            const md=last.querySelector('.wrtn-markdown');
            md.innerHTML=Array.from({length:52},(_,i)=>'<p style="height:48px;margin:0">읽는 문장 '+i+'</p>').join('');
            freeScroll(0);await wait(320);jump();await wait(140);
            const sc=document.getElementById('sc');
            sc.scrollTop-=700;await wait(210);
            const row=document.createElement('div');
            row.className='markdown-body';
            window.pos=()=>Math.round(md.children[33].getBoundingClientRect().top);
            window.base=pos();
            window.dataLayer.push({event:'generate_open'});
            last.before(row);
            window.count=0;
            window.timer=setInterval(()=>{
                row.insertAdjacentHTML('beforeend','<p style="margin:0;height:18px">새 글 '+count+++'</p>');
            },53);
        });
        const distance=()=>p.evaluate(()=>base-pos());
        await p.waitForTimeout(420);
        const r=[await distance()];
        for(const y of [435,400,365,330,295,260,225,190]) {
            await client.send('Input.dispatchTouchEvent',{type:y===435?'touchStart':'touchMove',touchPoints:[{x:138,y}]});
            await p.waitForTimeout(85);r.push(await distance());
        }
        await p.waitForTimeout(235);r.push(await distance());
        await p.waitForTimeout(325);r.push(await distance());
        await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await p.waitForTimeout(490);r.push(await distance());
        await p.evaluate(()=>{clearInterval(timer);window.dataLayer.push({event:'generate_done'})});
        await p.waitForTimeout(400);r.push(await distance());
        // The saved position must outlast the post-generation hold.
        await p.waitForTimeout(3900);r.push(await distance());
        await p.evaluate(()=>jump());
        await p.waitForTimeout(350);r.push(await distance());
        const count=await p.evaluate(()=>window.count);
        console.log('live-CDP',edge,JSON.stringify(r),count);
        assert.ok(Math.abs(r[0])<=1 && count>=8,'stream while reading without touching');
        assert.ok(Math.abs(r[9]-230)<=8,'follow one 245px swipe after Chromium touch slop');
        for(const n of r.slice(9)) assert.ok(Math.abs(n-r[9])<=1, 'stationary finger, release and completion');
        await client.detach();
        assert.deepEqual(p.errors,[]);
    } finally {await p.close()}
}


// Correcting reverse-list growth fires a scroll event of its own. It must
// never prolong the wheel gesture or authorize a later site jump.
async function wheelLive(b, edge) {
    const p = await chat(b, { reverse: true, edge });
    try {
        const result = await p.evaluate(async edge => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            const md = row.querySelector('.wrtn-markdown');
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
            const native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').set;
            const end = () => edge === 'reverse' ? 0 : sc.scrollHeight - sc.clientHeight;
            freeScroll(0);
            native.call(sc, end() - 880);
            await wait(220);
            const line = Array.from(sc.querySelectorAll('.wrtn-markdown p')).find(el => {
                const rect = el.getBoundingClientRect();
                return rect.top >= 100 && rect.bottom < 350;
            });
            if (!line || !reader.beginOutput()) throw Error('Expected a visible line during generation');
            const top = () => Math.round(line.getBoundingClientRect().top);
            const start = top();
            line.dispatchEvent(new WheelEvent('wheel', { deltaY:31, bubbles:true }));
            native.call(sc, sc.scrollTop + 31);
            await wait(68);
            const chosen = top();
            // Each insertion is inside the inertia grace period. The whole
            // series outlasts even the longer manual keyboard grace period.
            for (let i = 0; i < 18; ++i) {
                md.insertAdjacentHTML('beforeend', '<p style="margin:0;height:18px">새 문장</p>');
                await wait(55);
            }
            const settled = top(), manual = reader.manual();
            native.call(sc, end());
            await wait(280);
            return { start, chosen, settled, manual, after:top() };
        }, edge);
        console.log(edge, 'wheel during generation', result);
        assert.ok(Math.abs(result.start - result.chosen - 31) <= 1, 'apply the real wheel movement');
        assert.ok(Math.abs(result.chosen - result.settled) <= 1, 'hold the visible line during growth');
        assert.ok(Math.abs(result.chosen - result.after) <= 1, 'ignore the late native bottom jump');
        assert.equal(result.manual, false, 'layout corrections must not renew a wheel gesture');
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

// A reply may spend several swipes without a group ID. Test the actual
// last painted position, both before and after the motion timer expires.
async function streamDrag(b, edge) {
    const p = await chat(b, {reverse:true, edge});
    try {
        const results = await p.evaluate(async () => {
            const sc = document.getElementById('sc'), old = document.getElementById('latest');
            const wait = ms => new Promise(r => setTimeout(r,ms));
            const native = Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
            const probes = [];
            for (const cls of ['markdown-body','unmarked','nohit']) {
                freeScroll(0); jump(); await wait(205);
                reader.beginOutput();
                const row = document.createElement('div');
                row.className = cls;
                if (cls === 'nohit') row.style.pointerEvents = 'none';
                row.innerHTML = '<p style="margin:0;height:100px">시작</p>' +
                    '<img alt="장면" style="width:100%;height:538px;display:block">' +
                    Array.from({length:38},(_,n)=>'<p style="margin:0;height:41px">문단 '+n+'</p>').join('');
                old.before(row);
                await wait(300);
                const y = () => Math.round(row.getBoundingClientRect().top);
                const fire = (type,clientY) => row.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),
                    {touches:clientY == null ? [] : [{clientY}]}));
                const drift = [];
                const writes = window.midWrites = [];
                for (const step of [47,43,39,35,27,-21,48]) {
                    fire('touchstart',365);
                    for (let j=1;j<=6;j++) {
                        fire('touchmove',365-step*j);
                        native.call(sc,sc.scrollTop+step);
                        await wait(23);
                    }
                    fire('touchend');
                    const released = y();
                    await wait(295);
                    drift.push(y()-released);
                }
                window.midWrites = null;
                const chosen = y();
                row.insertAdjacentHTML('beforeend','<p>추가된 문장</p>');
                await wait(180);
                const growth = y()-chosen;
                jump(); await wait(190);
                const forced = y()-chosen;
                const paragraph = row.querySelectorAll('p')[13];
                const before = paragraph.getBoundingClientRect().top;
                row.querySelector('img').style.height = '680px';
                await wait(210);
                row.dataset.messageGroupId = 'bead123abcdefabcdefabcde';
                reader.finishOutput(); await wait(270);
                const settled = Math.round(paragraph.getBoundingClientRect().top-before);
                probes.push({cls, drift, writes:writes.length, growth, forced, settled});
                freeScroll(0); row.remove(); await wait(175);
            }
            return probes;
        });
        console.log(edge,'stream drag',JSON.stringify(results));
        for (const test of results) {
            assert.ok(test.drift.every(v=>Math.abs(v)<=1),test.cls+' returned to a previous swipe');
            assert.equal(test.writes,0,'no unsolicited correction when the layout is stable');
            assert.ok(Math.abs(test.growth)<=1 && Math.abs(test.forced)<=1,'keep the accepted stream position');
            assert.ok(Math.abs(test.settled)<=1,'preserve the line during late image layout and group assignment');
        }
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// A cached scroll method bypasses an instance guard. Exercise it while
// a user slowly reads the same answer, including the inertia window.
async function slowReading(b, edge) {
    const p = await chat(b, { reverse:true, edge });
    try {
        await p.evaluate(edge => {
            const row = document.getElementById('latest'), sc = document.getElementById('sc');
            row.querySelector('.wrtn-markdown').innerHTML = Array.from({length:48}, (_,i) =>
                '<p id="line'+i+'" style="height:50px;margin:0">문단 '+i+'</p>').join('');
            window.setOffset = value => Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set.call(sc, value);
            window.endTop = () => edge === 'reverse' ? 0 : sc.scrollHeight-sc.clientHeight;
            window.lineY = () => document.getElementById('line19').getBoundingClientRect().top;
            window.drag = (type, clientY) => row.dispatchEvent(Object.assign(new Event(type, {bubbles:true}),
                {touches: clientY == null ? [] : [{clientY}]}));
            freeScroll(0);
        }, edge);
        await p.waitForTimeout(320);
        await p.evaluate(() => setOffset(endTop()-1350));
        await p.waitForTimeout(120);
        const trace = await p.evaluate(async () => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            const wait = ms => new Promise(r => setTimeout(r,ms));
            const trace = {}, start = lineY();
            const mark = name => trace[name] = Math.round(start-lineY());
            reader.beginOutput();
            drag('touchstart',460);
            for (let i=1; i<=4; i++) {
                drag('touchmove',460-10*i);
                setOffset(sc.scrollTop+10);
                await wait(60);
            }
            mark('slow');
            jump();
            await wait(55); mark('dragJump');
            drag('touchmove',410);
            setOffset(sc.scrollTop+10);
            await wait(100); mark('continued');
            row.querySelector('#line47').style.height = '350px';
            await wait(170); mark('growth');
            drag('touchend');
            jump();
            await wait(100); mark('releaseJump');
            await wait(350); mark('settled');
            drag('touchstart',400);
            drag('touchmove',393); setOffset(sc.scrollTop+7);
            await wait(145);
            for (let i=0;i<12;i++) {
                setOffset(sc.scrollTop+12);
                await wait(23);
            }
            mark('creep');
            drag('touchend');
            reader.finishOutput();
            await wait(350); mark('finished');
            return trace;
        });
        console.log(edge, trace);
        assert.equal(trace.slow,40);
        assert.ok(Math.abs(trace.dragJump-40)<=2, 'bottom jump while reading '+trace.dragJump);
        for (const point of ['continued','growth','releaseJump','settled'])
            assert.ok(Math.abs(trace[point]-50)<=2, point+' '+trace[point]);
        for (const point of ['creep','finished']) assert.ok(Math.abs(trace[point]-57)<=2, point+' '+trace[point]);
        const together = await p.evaluate(async () => {
            const sc = document.getElementById('sc'), start = lineY();
            const wait = ms => new Promise(r=>setTimeout(r,ms));
            drag('touchstart',440);
            drag('touchmove',430);
            setOffset(sc.scrollTop+10);
            document.getElementById('line47').style.height='650px';
            await wait(160);
            const step = Math.round(start-lineY());
            drag('touchmove',355); drag('touchmove',280); drag('touchmove',205);
            setOffset(sc.scrollTop+225);
            await wait(140);
            drag('touchend');
            await wait(220);
            return { step, total: Math.round(start-lineY()) };
        });
        assert.deepEqual(together,{step:10,total:235});
        const pad = await p.evaluate(async () => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            const before = lineY(), max = sc.scrollHeight;
            row.parentElement.style.paddingBottom = '750px';
            await new Promise(r=>setTimeout(r,340));
            return { change: sc.scrollHeight-max, drift: lineY()-before };
        });
        assert.ok(Math.abs(pad.change)<=2 && Math.abs(pad.drift)<=2, 'delayed padding '+JSON.stringify(pad));
        const late = await p.evaluate(async () => {
            expireWait();
            const sc = document.getElementById('sc'), start = lineY();
            const wait = ms => new Promise(r=>setTimeout(r,ms));
            drag('touchstart',420);
            drag('touchmove',410);
            setOffset(sc.scrollTop+10);
            jump();
            await wait(150);
            const coalesced = Math.round(start-lineY());
            drag('touchmove',430);
            setOffset(sc.scrollTop-20);
            await wait(120);
            jump();
            await wait(110);
            drag('touchend');
            await wait(230);
            return {coalesced,reverse:Math.round(start-lineY())};
        });
        assert.deepEqual(late,{coalesced:10,reverse:-10});
        await p.evaluate(() => { freeScroll(); jump(); });
        await p.waitForTimeout(250);
        assert.ok(await p.evaluate(()=> Math.abs(document.getElementById('sc').scrollTop-endTop())<=2));
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

// Mobile Chrome delivers scroll and touchmove in either order. Use real
// compositor gestures as well as the exact offsets in the cases above.
async function touchReading(b, edge) {
    const p = await chat(b, { reverse:true, edge });
    try {
        const session = await p.context().newCDPSession(p);
        const swipe = async (ys, ms, hold = 0) => {
            for (const [i,y] of ys.entries()) {
                await session.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:120,y}]});
                await p.waitForTimeout(ms);
            }
            if (hold) await p.waitForTimeout(hold);
            await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        };
        await p.evaluate(edge => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            row.querySelector('.wrtn-markdown').innerHTML = Array.from({length:64},(_,i)=>
                '<p style="height:60px;margin:0">글 '+i+'</p>').join('')+
                '<pre id="info" style="height:180px;overflow:auto;margin:0"><div style="height:900px">INFO</div></pre>';
            window.remaining = () => Math.round((edge === 'reverse'?0:sc.scrollHeight-sc.clientHeight)-sc.scrollTop);
            window.position = n => {
                freeScroll(0);
                Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set.call(sc, sc.scrollTop+remaining()-n);
            };
        },edge);
        await p.waitForTimeout(360);
        await p.evaluate(()=>position(1620));
        await p.waitForTimeout(280);
        await p.evaluate(()=>reader.beginOutput());
        const measure = () => p.evaluate(()=>remaining());
        const sequence = [await measure()];
        for (const [i,y] of [420,390,380,370,360,350,340,330].entries()) {
            await session.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:120,y}]});
            await p.waitForTimeout(65);
            sequence.push(await measure());
            if (i===4) {
                await p.evaluate(()=>jump());
                await p.waitForTimeout(160);
                sequence.push(await measure());
            }
        }
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await p.waitForTimeout(30);
        await p.evaluate(()=>jump());
        await p.waitForTimeout(340);
        sequence.push(await measure());
        console.log('native drag',edge,sequence);
        assert.ok(sequence.every(n=>n>=1525 && n<=1622),'native jump during a slow swipe '+sequence);
        assert.ok(sequence.at(-1)<1570 && Math.abs(sequence[6]-sequence[5])<2, 'keep position, continue reading '+sequence);
        await swipe([480,424,351,273,173,74],23);
        await p.waitForTimeout(1600);
        const flick = await measure();
        console.log(edge,'flick',flick);
        assert.ok(flick<=1175,'keep fast finger movement '+flick);
        await p.evaluate(()=> {
            const info=document.getElementById('info');
            info.scrollTop=0;
            position(125);
        });
        await p.waitForTimeout(350);
        await p.evaluate(()=>reader.beginOutput());
        const preInfo = await p.evaluate(()=>[remaining(),document.getElementById('info').getBoundingClientRect().top, document.elementFromPoint(120,475).tagName]);
        await swipe([475,435,365,285],40,170);
        await p.waitForTimeout(300);
        const mid = await measure();
        console.log('info', edge, preInfo,mid,await p.evaluate(()=>document.getElementById('info').scrollTop));
        assert.ok(Math.abs(mid-125)<2 && await p.evaluate(()=>document.getElementById('info').scrollTop>50),
            'scroll inside INFO first '+mid);
        await p.evaluate(()=>{const info=document.getElementById('info'); info.scrollTop=info.scrollHeight;});
        await swipe([475,395,325,250,170,75],35);
        await p.waitForTimeout(460);
        assert.ok(await measure()<2,'continue into chat at end of INFO');
        await session.detach();
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// Edge can deliver a cached native bottom jump before a new generate_open,
// or right after a compositor step. Test the line, not just the lock flag.
// A saved native method can bypass the per-element guards. Far up in
// history, don't let its animation replace a finger-selected paragraph.
async function farReading(b, edge) {
    const p = await chat(b,{reverse:true,edge});
    try {
        await p.evaluate(edge => {
            const sc = document.getElementById('sc'), row = document.getElementById('latest');
            const md = row.querySelector('.wrtn-markdown');
            md.innerHTML = Array.from({length:180},(_,i)=>
                '<p style="height:48px;margin:0">단락 '+i+'</p>').join('');
            const native = Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
            const bottom = () => edge==='reverse' ? 0 : sc.scrollHeight-sc.clientHeight;
            window.place = gap => native.call(sc,bottom()-gap);
            window.touchAt = (type,y) => row.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),
                {touches:y==null ? [] : [{clientY:y}]}));
            window.inset = () => Math.round(bottom()-sc.scrollTop);
            window.returnDown = () => Element.prototype.scrollTo.call(sc,{top:sc.scrollHeight,behavior:'smooth'});
            window.observeLine = () => {
                const lines = [...sc.querySelectorAll('.wrtn-markdown p')];
                const line = lines.find(el=>el.getBoundingClientRect().top>=60 && el.getBoundingClientRect().top<175);
                const y = line.getBoundingClientRect().top;
                window.offset = () => Math.round(line.getBoundingClientRect().top-y);
            };
            freeScroll(0);
        },edge);
        await p.waitForTimeout(300);
        const results={};
        const session=await p.context().newCDPSession(p);
        for(const mode of ['swipe','animated','release','top','atLimit','stationary','partial','idle']){
            await p.evaluate(mode=>{
                freeScroll(0);
                place(mode==='swipe'?0:['top','atLimit'].includes(mode)?1e6:3500);
                if(mode==='top')place(inset()-105);
            },mode);
            await p.waitForTimeout(250);
            await p.evaluate(()=>dataLayer.push({event:'generate_open'}));
            if(mode==='swipe'){
                for(const y of [60,140,220,300,380,460,540,620,680]){
                    await session.send('Input.dispatchTouchEvent',{type:y===60?'touchStart':'touchMove',touchPoints:[{x:140,y}]});
                    await p.waitForTimeout(55);
                }
                // The compositor can deliver the last 60px after dispatch resolves.
                await p.waitForFunction(()=>inset()>=600);
            } else {
                await p.evaluate(()=>{
                    touchAt('touchstart',110);
                    touchAt('touchmove',215);
                    place(inset()+105);
                });
                await p.waitForTimeout(85);
            }
            const chosen=await p.evaluate(()=>{observeLine();return inset();});
            assert.ok(chosen>(mode==='swipe'?550:3000),mode+' '+chosen);
            if(mode==='idle'){
                await p.evaluate(()=>{touchAt('touchend'); dataLayer.push({event:'generate_done'});});
                await p.waitForTimeout(3950);
                assert.equal(await p.evaluate(()=>reader.holding()),false);
                results.idlePeak=await p.evaluate(async()=>{
                    returnDown();
                    let worst=0;
                    for(let i=0;i<30;i++){
                        await new Promise(requestAnimationFrame);
                        worst=Math.max(worst,Math.abs(offset()));
                    }
                    return worst;
                });
            }else if(mode==='stationary'||mode==='partial'){
                await p.evaluate(()=>place(inset()-320));
                await p.waitForTimeout(mode==='stationary'?410:45);
                if(mode==='stationary')results.held=await p.evaluate(()=>offset());
                await p.evaluate(()=>{
                    touchAt('touchmove',206);
                    place(inset()-9);
                    touchAt('touchend');
                });
            }else if(mode==='swipe'){
                await p.evaluate(()=>returnDown());
                await p.waitForTimeout(75);
                await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            }else{
                await p.evaluate(async mode=>{
                    for(const step of mode==='release'?[3]:[3,26,54,80]){
                        place(inset()-step);
                        await new Promise(requestAnimationFrame);
                    }
                    touchAt('touchend');
                },mode);
            }
            await p.waitForTimeout(450);
            results[mode]=await p.evaluate(()=>offset())+(['stationary','partial'].includes(mode)?9:0);
        }
        console.log(edge,'far reading',results);
        assert.deepEqual(results,{swipe:0,animated:0,release:0,top:0,atLimit:0,held:0,stationary:0,partial:0,idlePeak:0,idle:0});
        assert.deepEqual(p.errors,[]);
    }finally{await p.close();}
}

async function delayedJump(b, edge) {
    const p = await chat(b, { reverse:true, edge });
    try {
        const session = await p.context().newCDPSession(p);
        const touch = (type,y) => session.send('Input.dispatchTouchEvent',
            { type, touchPoints:y ? [{ x:140, y }] : [] });
        await p.evaluate(() => {
            const md = document.querySelector('#latest .wrtn-markdown');
            md.innerHTML = Array.from({length:45}, (_,i) =>
                '<p style="height:47px;margin:0">단락 '+i+'</p>').join('');
            window.lineTop = () => Math.round(md.children[29].getBoundingClientRect().top);
            freeScroll(0);
        });
        await p.waitForTimeout(360);
        const errors = {};
        for (const kind of ['coast','rewrite','covered','start','reflow','active','reverseTouch','scrollFirst','pauseReverse','smallReverse','smoothNear','smoothFar']) {
            await p.evaluate(kind => {
                freeScroll(0);
                document.getElementById('latest').style.pointerEvents = kind==='covered' ? 'none' : '';
                jump();
            },kind);
            await p.waitForTimeout(280);
            const base = await p.evaluate(kind => {
                if (kind!=='covered') window.dataLayer.push({ event:'generate_open' });
                return lineTop();
            },kind);
            if (['scrollFirst','pauseReverse','smallReverse'].includes(kind)) {
                // Edge can report the last step of a reversal before touchmove.
                const up = await p.evaluate(kind => {
                    const sc = document.getElementById('sc'), row = document.getElementById('latest');
                    const native = Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
                    const move = (type, y) => row.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),
                        { touches:y ? [{clientY:y}] : [] }));
                    const scroll = y => { native.call(sc,y); sc.dispatchEvent(new Event('scroll')); };
                    const end = sc.scrollTop;
                    let now = performance.now();
                    performance.now = () => now;
                    try {
                        move('touchstart',140);
                        move('touchmove',220);
                        scroll(end-65);
                        const top = lineTop();
                        now += kind==='pauseReverse' ? 80 : 30;
                        scroll(end);
                        now += 25;
                        if (kind==='smallReverse') {
                            move('touchmove',210);
                            scroll(sc.scrollTop+10);
                        } else move('touchmove',120);
                        move('touchend');
                        return top;
                    } finally { delete performance.now; }
                },kind);
                assert.equal(up-base,65);
                await p.waitForTimeout(330);
                errors[kind] = await p.evaluate(()=>lineTop())-base-(kind==='smallReverse'?55:0);
                continue;
            }
            const short = kind==='active' || kind==='reverseTouch';
            if (kind==='active') await p.evaluate(() => {
                document.getElementById('sc').addEventListener('scroll', () => {
                    window.dragTop = lineTop();
                    requestAnimationFrame(() => jump());
                },{once:true});
            });
            await touch('touchStart',140);
            for (const y of short || kind==='coast' || kind==='smoothNear' ? [220] : [220,300,380,460]) {
                await touch('touchMove',y);
                await p.waitForTimeout(55);
            }
            if (kind==='smoothNear' || kind==='smoothFar') {
                const chosen = await p.evaluate(() => {
                    const top = lineTop();
                    Element.prototype.scrollTo.call(document.getElementById('sc'),{top:100000,behavior:'smooth'});
                    return top;
                });
                assert.ok(chosen-base>(kind==='smoothNear'?40:280));
                await p.waitForTimeout(75);
                await touch('touchEnd');
                await p.waitForTimeout(420);
                errors[kind] = await p.evaluate(()=>lineTop())-chosen;
                continue;
            }
            if (kind==='reverseTouch') {
                assert.ok(await p.evaluate(()=>lineTop())>base+40);
                await touch('touchMove',120);
            }
            await p.waitForTimeout(170);
            await touch('touchEnd');
            let chosen;
            if (short) {
                chosen = kind==='active' ? await p.evaluate(()=>dragTop) : base;
                if (kind==='active') assert.ok(chosen-base>40);
            } else if (kind==='coast') {
                // A late upward inertia step cannot authorize a jump back down.
                chosen = await p.evaluate(async () => {
                    const sc = document.getElementById('sc');
                    Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set.call(sc,sc.scrollTop-54);
                    await new Promise(requestAnimationFrame);
                    const top = lineTop();
                    jump();
                    return top;
                });
                assert.ok(chosen-base>110);
            } else if (kind==='reflow') {
                await p.waitForTimeout(330);
                chosen = await p.evaluate(() => {
                    const top = lineTop(), md = document.querySelector('#latest .wrtn-markdown');
                    for (const line of md.children) line.textContent = '“'+line.textContent+'”';
                    md.children[4].style.height = '129px';
                    jump();
                    return top;
                });
                assert.ok(chosen-base>280);
            } else {
                await p.waitForTimeout(320);
                chosen = await p.evaluate(kind => {
                    if (kind!=='covered') window.dataLayer.push({ event:'generate_done' });
                    return lineTop();
                },kind);
                assert.ok(chosen-base>280);
                await p.waitForTimeout(kind==='covered'?900:3950);
                assert.equal(await p.evaluate(()=>reader.holding()),false);
                await p.evaluate(kind => {
                    const md = document.querySelector('#latest .wrtn-markdown');
                    if (kind==='rewrite') for (const line of md.children) line.textContent='“'+line.textContent+'”';
                    document.getElementById('latest').style.pointerEvents = '';
                },kind);
                await p.waitForTimeout(180);
                assert.equal(await p.evaluate(()=>lineTop()),chosen);
                await p.evaluate(kind => {
                    jump();
                    if (kind==='start') window.dataLayer.push({ event:'generate_open' });
                },kind);
            }
            await p.waitForTimeout(330);
            errors[kind] = await p.evaluate(()=>lineTop())-chosen;
        }
        console.log(edge, 'late bottom displacement',errors);
        assert.deepEqual(errors,{coast:0,rewrite:0,covered:0,start:0,reflow:0,active:0,reverseTouch:0,scrollFirst:0,pauseReverse:0,smallReverse:0,smoothNear:0,smoothFar:0});
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// Replay the order of scroll and touch events separately. On a continuous
// swipe several painted offsets can arrive before the next touch sample.
async function continuousRead(b, edge) {
    const p = await chat(b, {reverse:true, edge});
    try {
        await p.evaluate(edge => {
            const sc=document.querySelector('#sc'), row=document.querySelector('#latest');
            const md=row.querySelector('.wrtn-markdown');
            md.innerHTML=Array.from({length:80},(_,i)=>'<p style="margin:0;height:50px">본문 '+i+'</p>').join('');
            const native=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set;
            window.place=y=>native.call(sc,y);
            window.resetPlace=(gap=2600)=>{
                freeScroll(0);
                place((edge==='reverse'?0:sc.scrollHeight-sc.clientHeight)-gap);
            };
            window.drag=(type,y)=>row.dispatchEvent(new TouchEvent(type,{bubbles:true,touches:y==null?[]:
                [new Touch({identifier:1,target:row,clientX:210,clientY:y})]}));
        },edge);
        await p.waitForTimeout(320);
        const result={};
        for (const mode of ['short','long','stream','busy','blocked','tab','tabDone','return','doneBurst','doneBefore','doneRecycle','doneAfter','doneRemount','tabBottom','rest','brake','brakeRelease','near','tabEnd','returnEnd','doneEnd','bareEnd','trimEnd']) {
            await p.evaluate(mode=>{
                if(mode==='bareEnd'){
                    const reply=document.createElement('div');
                    reply.innerHTML=Array.from({length:38},(_,i)=>'<p style="height:50px;margin:0">출력 '+i+'</p>').join('');
                    document.querySelector('#latest').before(reply);
                }
                resetPlace(mode.endsWith('End')?0:mode==='near'?120:2600);
            },mode);
            await p.waitForTimeout(220);
            result[mode]=await p.evaluate(async mode=>{
                const sc=document.querySelector('#sc'), latest=document.querySelector('#latest');
                const md=mode==='bareEnd'?latest.previousElementSibling:latest.querySelector('.wrtn-markdown');
                const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
                const show=hidden=>{
                    Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
                    Object.defineProperty(document,'visibilityState',{configurable:true,value:hidden?'hidden':'visible'});
                    document.dispatchEvent(new Event('visibilitychange'));
                };
                const atEnd=mode.endsWith('End');
                const output=mode==='doneEnd'||!atEnd&&!['short','long','tab','return','tabBottom','rest','brake','brakeRelease','near'].includes(mode);
                if(output||mode==='bareEnd') dataLayer.push({event:'generate_open'});
                const from=sc.scrollTop, line=md.children[28], top=line.getBoundingClientRect().top;
                let worst=0, travel=0;
                window.midWrites=[];
                if(!atEnd) drag('touchstart',490);
                const steps=atEnd?[]:mode==='near'?[8,26,32,32,22]:['long','stream','busy','blocked'].includes(mode)?[8,26,32,32,30,25,18,14,11,7,5,4,2]:mode==='short'?[8]:[60,85,69];
                for(const [i,dy] of steps.entries()){
                    travel+=dy;
                    if(!i||steps.length<4||i>=7) drag('touchmove',490-travel);
                    const stall = mode==='blocked' && !i ? new Promise(r=>sc.addEventListener('scroll',r,{once:true})) : null;
                    place(sc.scrollTop+dy);
                    if (stall) {
                        // The compositor can advance before the page has had
                        // one opportunity to observe a stationary finger.
                        await stall;
                        const until=performance.now()+125;
                        while (performance.now()<until) {}
                    } else await wait(mode==='busy'&&i===3?287:33);
                    worst=Math.max(worst,Math.abs(line.getBoundingClientRect().top-top+travel));
                }
                const writes=midWrites.length;
                if(!atEnd) drag('touchend');
                if(!['doneBurst','doneBefore'].includes(mode)) await wait(240);
                const visible=document.elementsFromPoint(205,36).find(el=>el.tagName==='P'&&md.contains(el));
                if(!visible) throw Error('missing visible line '+mode);
                const key=visible.textContent, chosen=visible.getBoundingClientRect().top;
                if(mode==='rest'||mode.startsWith('brake')){
                    drag('touchstart',290);
                    if(mode.startsWith('brake')){
                        drag('touchmove',250); place(sc.scrollTop+45); await wait(1400);
                    } else await wait(155);
                    for(const dy of [12,16,20,24,28,32]){
                        place(sc.scrollTop+dy);
                        // Edge may deliver touchend before the last scroll event.
                        if(mode!=='brakeRelease'||dy!==32) await wait(32);
                    }
                    drag('touchend');
                }
                if(atEnd&&!output) {
                    // Leave on the final card without a prior swipe. The site
                    // can restore a stale position before or after resuming.
                    for(let i=0;i<2;i++){
                        show(true);
                        if(mode==='trimEnd'&&!i) {
                            md.lastElementChild.style.height='0px';
                            dispatchEvent(new Event('resize'));
                        }
                        if(mode!=='returnEnd') {place(from-430);await wait(60);}
                        show(false);
                        if(mode==='returnEnd') {await wait(80);place(from-430);}
                        await wait(150);
                        worst=Math.max(worst,Math.abs(visible.getBoundingClientRect().top-chosen-(mode==='trimEnd'?50:0)));
                    }
                } else if(mode==='tab'||mode==='tabBottom'||mode==='tabDone'||mode==='return') {
                    show(true);
                    if(mode!=='return') {if(mode==='tabBottom') jump(); else place(from);await wait(60);}
                    if(output) dataLayer.push({event:'generate_done'});
                    show(false);
                    if(mode==='return') place(from);
                } else if(output) {
                    if(mode==='doneRecycle') Array.from(md.children).forEach((n,i)=>n.textContent='본문 '+(i-8));
                    if(mode==='doneRemount') md.innerHTML=md.innerHTML;
                    if(mode==='doneBurst'||mode==='doneRemount') place(from);
                    if(mode==='doneBefore'){ place(from); await wait(50); }
                    dataLayer.push({event:'generate_done'});
                    if(mode==='doneAfter'||mode==='doneEnd'){ window.expireWait(); place(atEnd?from-430:from); }
                }
                await wait(300);
                const read=()=>Array.from(md.children).find(n=>n.textContent===key).getBoundingClientRect().top;
                const offset=mode.startsWith('brake')?-45:mode==='trimEnd'?50:0;
                const end=read()-chosen-offset;
                drag('touchstart',300); drag('touchmove',355); place(sc.scrollTop-55);
                await wait(50); drag('touchend'); await wait(210);
                const up=read()-chosen-offset-end-55;
                if(mode==='bareEnd') md.remove();
                if(mode==='doneRecycle') Array.from(md.children).forEach((n,i)=>n.textContent='본문 '+i);
                return [worst,writes,end,up];
            },mode);
        }
        console.log(edge,'continuous scroll and last visible line',JSON.stringify(result));
        for(const [mode,[peak,writes,end,up]] of Object.entries(result)) {
            assert.ok(peak<=1 && writes===0,mode+' must not undo native scrolling');
            assert.ok(Math.abs(end)<=1,mode+' lost the chosen line');
            assert.ok(Math.abs(up)<=1,mode+' must respect the next swipe');
        }
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// A second touch can stop inertia before the browser emits the last scroll.
// Follow the visible text through streaming re-renders, not the recycled slot.
async function streamHandoff(b, edge) {
    const p = await chat(b, {reverse:true, edge});
    try {
        const results = await p.evaluate(async edge => {
            const sc = document.querySelector('#sc'), row = document.querySelector('#latest');
            const md = row.querySelector('.wrtn-markdown');
            const place = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').set.bind(sc);
            const wait = ms => new Promise(r=>setTimeout(r,ms));
            const fire = (type, y) => row.dispatchEvent(new TouchEvent(type, {bubbles:true,
                touches:y==null ? [] : [new Touch({identifier:1,target:row,clientX:210,clientY:y})]}));
            const text = i => '읽던 문단 ('+i+')';
            md.innerHTML = Array.from({length:62}, (_,i)=>'<p style="margin:0;height:58px">'+text(i)+'</p>').join('');
            const errors = {};
            for (const mode of ['down','up','cancel','coalesce','grow','busyGrowth','jump','reverseJump','reuse','remount','speaker','prefix','duplicate','paused']) {
                freeScroll(0);
                Array.from(md.children).forEach((el,i)=>el.textContent=text(i));
                await wait(160);
                place((edge==='reverse'?0:sc.scrollHeight-sc.clientHeight)-1950);
                await wait(170);
                const line = document.elementsFromPoint(205,36).find(n=>n.tagName==='P' && md.contains(n));
                const format = ['speaker','prefix','duplicate'].includes(mode);
                if (format) {
                    md.firstElementChild.textContent=mode==='prefix'?'세강은 돌아갔다.':'세강';
                    line.textContent='세강';
                }
                dataLayer.push({event:'generate_open'});
                const key = line.textContent;
                const y = () => (format ? line : Array.from(md.children).find(el=>el.textContent===key)).getBoundingClientRect().top;
                let expected = y();
                if (format) line.textContent=mode==='speaker'?'🔥 세강':'상우';
                else if (mode==='reuse' || mode==='remount') {
                    Array.from(md.children).forEach((el,i)=>el.textContent=text(i-7));
                    if (mode==='remount') md.innerHTML=md.innerHTML;
                } else {
                    const dir = mode==='up' ? -1 : 1;
                    fire('touchstart',300);
                    fire('touchmove',300-dir*90);
                    const scrolled = new Promise(resolve=>sc.addEventListener('scroll',resolve,{once:true}));
                    place(sc.scrollTop+dir*75);
                    await scrolled;
                    if (mode==='paused') await wait(155);
                    fire('touchend');
                    expected -= dir*75;
                    if (mode==='paused') place(sc.scrollTop+58);
                    else if (mode==='jump') jump();
                    else if (mode==='reverseJump') place(sc.scrollTop-58);
                    else {
                        const step = mode==='coalesce' ? 95 : dir*58;
                        place(sc.scrollTop+step);
                        expected -= step;
                    }
                    if (mode==='busyGrowth') {
                        // Delay both the scroll event and timer until the next token arrives.
                        const until=performance.now()+190;
                        while (performance.now()<until) {}
                        md.lastElementChild.style.height='162px';
                    } else {
                        fire('touchstart',290);
                        if (mode==='grow') md.lastElementChild.style.height='104px';
                        await wait(65);
                        fire(mode==='cancel'?'touchcancel':'touchend');
                    }
                }
                await wait(260);
                const during = y()-expected;
                dataLayer.push({event:'generate_done'});
                await wait(140);
                errors[mode]=[during,y()-expected].map(Math.round);
            }
            return errors;
        },edge);
        console.log(edge,'stream handoff',JSON.stringify(results));
        for (const [mode,drift] of Object.entries(results)) assert.deepEqual(drift,[0,0],mode+' should keep the last read line');
        const late = await p.evaluate(async edge=>{
            const sc = document.querySelector('#sc'), row = document.querySelector('#latest');
            const wait = ms => new Promise(r=>setTimeout(r,ms));
            const place = Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set.bind(sc);
            const errors = {};
            for (const mode of ['End','Home','wheel','back','jump','wheelJump']) {
                freeScroll(0);
                const max = sc.scrollHeight-sc.clientHeight;
                const end = edge==='reverse'?0:max;
                place(end-800);
                await wait(240);
                reader.beginOutput();
                const start=sc.scrollTop;
                const goal=mode==='Home'?end-max:mode==='End'?end:mode==='back'?start-31:mode==='wheel'?start+31:start;
                if (mode==='End'||mode==='Home') row.dispatchEvent(new KeyboardEvent('keydown',{key:mode,bubbles:true}));
                else if(mode!=='jump') row.dispatchEvent(new WheelEvent('wheel',{deltaY:mode==='back'?-31:31,bubbles:true}));
                place(mode==='jump'||mode==='wheelJump'?end:goal);
                const until=performance.now()+200;
                while(performance.now()<until){}
                await wait(300);
                errors[mode]=Math.round(sc.scrollTop-goal);
            }
            return errors;
        },edge);
        console.log(edge,'delayed input',late);
        assert.ok(Object.values(late).every(v=>!v),'delayed navigation');
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

async function streamInfo(b, edge) {
    const p = await chat(b,{reverse:true,edge});
    const cdp = await p.context().newCDPSession(p);
    try {
        await p.evaluate(edge=>{
            const paragraphs = Array.from({length:25},(_,i)=>'<p style="margin:0;height:41px">장면 '+i+'</p>').join('');
            const cls = edge==='reverse' ? 'markdown-body' : 'wrtn-markdown';
            document.querySelector('#latest').insertAdjacentHTML('beforebegin',
                '<div id="pending"><div class="'+cls+'" style="padding-bottom:950px">'+paragraphs+
                '<div id="info"><button>복사</button><pre style="margin:0">INFO\n현재 위치\n정리 중</pre></div></div></div>');
            window.infoGap = () => Math.round(document.querySelector('#igx-live-popup').getBoundingClientRect().top-
                document.querySelector('#info').getBoundingClientRect().bottom);
        },edge);
        await p.waitForTimeout(400);
        await p.evaluate(()=>{
            const sc = document.querySelector('#sc');
            freeScroll(0);
            Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop').set.call(sc,sc.scrollTop-infoGap()-18);
        });
        await p.waitForTimeout(260);
        await p.evaluate(()=>{
            dataLayer.push({event:'generate_open'});
            window.gaps=[infoGap()];
            window.track = () => { gaps.push(infoGap()); window.nextFrame=requestAnimationFrame(track); };
            track();
            window.tokens=setInterval(()=>document.querySelector('#info pre').append('.'),130);
        });
        let k=0;
        const at=Date.now()/1000;
        const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,timestamp:at+(++k)*.012,
            touchPoints:y?[{x:230,y}]:[]});
        await touch('touchStart',496);
        for(let i=1;i<=8;i++) await touch('touchMove',496-i*58);
        await touch('touchEnd');
        await p.waitForTimeout(500);
        const result=await p.evaluate(async()=>{
            clearInterval(tokens);
            cancelAnimationFrame(nextFrame);
            const info=document.querySelector('#info'), stream=document.querySelector('#pending');
            const peak=Math.max(...gaps), end=infoGap(), btn=info.querySelector('button').getBoundingClientRect();
            const reachable=info.contains(document.elementFromPoint(btn.left+5,btn.top+5));
            stream.dataset.messageGroupId='123456789abcdef123456789';
            dataLayer.push({event:'generate_done'});
            await new Promise(r=>setTimeout(r,310));
            return {peak,end,reachable,saved:infoGap(),draft:document.querySelector('#compose textarea').value};
        });
        console.log(edge,'stream INFO',result);
        assert.ok(result.peak<48 && result.end>=0 && Math.abs(result.saved-result.end)<=1 && result.reachable);
        assert.equal(result.draft,'초안 유지');
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// A long reply edit can stay open without focus. After scrolling the gutter,
// swiping the editable text must still reach the site's action bar.
async function editScroll(b, story) {
    const p = await page(b, {width:411,height:759,path:story && '/stories/111111111111111111111111/episodes/222222222222222222222222'});
    try {
        await p.context().setOffline(true);
        await p.evaluate(() => {
            const group = document.querySelector('[data-role=assistant]');
            group.insertAdjacentHTML('beforeend','<button id="edit">수정</button>');
            document.querySelector('[data-role=user] p').style.height = '1300px';
            document.querySelector('#compose textarea').value = '보내기 전';
            document.querySelector('#edit').onclick = () => {
                group.innerHTML = '<div class="ProseMirror tiptap" contenteditable="true" style="background:#403f42;border-radius:14px;line-height:1.6;padding:12px;margin:0 24px">' +
                    Array.from({length:26}, (_,i) => '<p>['+(i+1)+'] 긴 이야기가 시작되었다. 지난 대화 내용을 확인했다.</p>').join('') +
                    '<p id="lastInfo">INFO 마지막 항목</p></div><div style="display:flex;justify-content:center"><button id="done">수정 완료</button><button id="cancelEdit">취소</button></div>';
            };
            sc.scrollTop = sc.scrollHeight;
        });
        await run(p,'m');
        await p.locator('#edit').tap();
        const edit = p.locator('#sc .ProseMirror');
        const original = await edit.textContent();
        await p.waitForTimeout(480);
        await p.evaluate(() => Element.prototype.scrollTo.call(sc, {top:sc.scrollHeight}));
        const session = await p.context().newCDPSession(p);
        const remaining = () => p.evaluate(() => sc.scrollHeight-sc.clientHeight-sc.scrollTop);
        async function swipe(x,from,to) {
            for (let i=0;i<=8;i++) {
                await session.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',
                    touchPoints:[{x,y:from+(to-from)*i/8}]});
                await p.waitForTimeout(20);
            }
            await p.waitForTimeout(150);
            await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await p.waitForTimeout(350);
        }
        for (let i=0;i<(story?5:2);i++) await swipe(12,155,478);
        const start = await remaining();
        assert.ok(start > 500 && await p.evaluate(() => !!document.elementFromPoint(190,465).closest('.ProseMirror')));
        if (story) {
            assert.ok(await edit.locator('p').first().evaluate(el => {
                const r = el.getBoundingClientRect(), v = sc.getBoundingClientRect();
                return r.top >= v.top && r.bottom <= v.bottom;
            }), 'first paragraph in view');
            for (let i=0;i<6;i++) await swipe(190,465,130);
        } else {
            await p.mouse.move(190,330);
            await p.mouse.wheel(0,400);
            await p.waitForTimeout(340);
            await p.mouse.wheel(0,400);
            await p.waitForTimeout(340);
        }
        const end = await remaining();
        console.log('reply edit',story?'touch':'wheel',{start,end});
        if (process.env.EDIT_SCREEN) await p.screenshot({path:process.env.EDIT_SCREEN+(story?'-touch':'-wheel')+'.png'});
        assert.ok(end < 2, 'reply controls still out of reach by '+end+'px');
        for (const id of ['lastInfo','done','cancelEdit']) {
            assert.ok(await p.locator('#'+id).evaluate(el => {
                const box = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
            }), id+' hidden behind composer');
        }
        assert.equal(await edit.textContent(),original);
        assert.equal(await p.locator('#compose textarea').inputValue(),'보내기 전');
        assert.deepEqual(p.errors,[]);
    } finally { await p.close(); }
}

// A native shortcut menu can hide the transcript from assistive technology
// until after the list disappears. Edge can resize during that interval.
async function shortcutBack(b, whole) {
    const p = await chat(b, { reverse: true, edge: whole ? 'reverse' : 'standard' });
    try {
        await p.evaluate(() => { freeScroll(0); jump(); });
        const input = p.locator('#compose textarea');
        await input.tap();
        await p.keyboard.insertText('/');
        const draft = await input.inputValue();
        await p.evaluate(whole => {
            const target = whole ? document.querySelector('main') : document.querySelector('#latest').parentElement;
            const picker = document.createElement('div');
            picker.id = 'commands';
            picker.style.cssText = 'position:fixed;bottom:245px;left:8px;width:390px;z-index:100';
            picker.innerHTML = '<div><button role="tab">제작자 단축어</button><button role="tab">내 단축어</button></div>' +
                '<div style="overflow:auto"><div data-command-id="one">/여행 <button id="more">더보기</button></div></div>' +
                '<div><button>+ 단축어 추가</button></div>';
            document.body.append(picker);
            picker.querySelector('#more').onclick = () => {
                const menu = document.createElement('div');
                menu.setAttribute('role','menu');
                menu.style.cssText = 'position:fixed;top:80px;left:200px;z-index:110';
                menu.innerHTML = '<button role="menuitem">고정 해제</button>';
                document.body.append(menu);
                menu.firstChild.focus();
                target.setAttribute('aria-hidden','true');
                menu.onclick = () => { menu.remove(); target.removeAttribute('aria-hidden'); };
            };
        }, whole);
        await p.getByRole('button',{name:/단축어 편집/}).waitFor({ timeout: 3500 });
        if (whole) await wheel(p, -430);
        const before = await measure(p);
        await p.locator('#more').tap();
        await p.evaluate(() => { visualViewport.height = 747; visualViewport.dispatchEvent(new Event('resize')); });
        await p.waitForTimeout(250);
        await p.evaluate(() => {
            document.querySelector('#commands').remove();
            visualViewport.height = 759;
            visualViewport.dispatchEvent(new Event('resize'));
        });
        await p.waitForTimeout(330);
        await p.getByRole('menuitem').tap();
        const closed = await measure(p, 360);
        const end = await wheel(p, 1100);
        console.log('shortcut back', whole, { before, closed, end });
        assert.ok(Math.abs(closed.y - before.y) < 2 && Math.abs(closed.gap - before.gap) < 2, 'closing the menu must keep the reading position');
        assert.ok(end.gap >= 4 && end.gap < 48 && (whole ? Math.abs(end.y) : end.remaining) < 2, 'no blank scroll range after shortcut menu');
        assert.equal(await input.inputValue(), draft);
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

(async () => {
    const b = await browser();
    try {
        for (const whole of [false,true]) await shortcutBack(b, whole);
        for (const story of [true,false]) await editScroll(b, story);
        for (const edge of ['nested','reverse']) {
            await streamHandoff(b, edge);
            await streamInfo(b, edge);
            await continuousRead(b, edge);
            await farReading(b, edge);
            await delayedJump(b, edge);
            await stayPut(b, edge);
            await realLive(b, edge);
            await wheelLive(b, edge);
            await foldTest(b, edge);
            await streamDrag(b, edge);
            await middleDrag(b, edge);
            await slowReading(b, edge);
            await touchReading(b, edge);
            await liveTurns(b, edge);
            await edgeStatus(b, edge);
        }
        await lateClose(b);
        const waits = await Promise.allSettled(['nested','reverse'].map(edge => edgeWait(b, edge)));
        for (const r of waits) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
        const streams = await Promise.allSettled(['nested','reverse'].map(edge => edgeStream(b, edge)));
        for (const r of streams) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
        const motion = await Promise.allSettled(['nested', 'reverse'].map(edge => edgeFling(b, edge)));
        for (const r of motion) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
        const results = await Promise.allSettled([tail(b, false), tail(b, true), jumps(b), back(b), cycles(b), toolbarBack(b)]);
        for (const r of results) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
        for (const cases of [['nested', 'arrow', 'wrapper', 'hidden'], ['transform', 'reverse', 'sticky', 'solo']]) {
            const checks = await Promise.allSettled(cases.map(edge => edgeTail(b, edge)));
            for (const r of checks) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
        }
    } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
