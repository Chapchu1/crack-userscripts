// Exercise the real manager buttons and overlay handlers. Trigger network failure
// prompts locally so no real chat, model or saved response is needed.
const assert = require('node:assert/strict');
const { browser, page, run, C, R } = require('./fixture.cjs');

async function check(b, story) {
    const p = await page(b, { width: story ? 320 : 390, height: 660,
        ...(story ? { path:'/stories/' + C + '/episodes/' + R } : {}) });
    await p.context().setOffline(true);
    // Position Send at the right edge, as on Crack, so the real monitor mounts.
    if (!story) await p.addStyleTag({content:'#compose > div:has([aria-label="전송"]){display:flex;justify-content:flex-end}'});
    p.setDefaultTimeout(6500);
    await run(p,'rp',undefined,src=>src.replace('WSUITE.coreRefiner=',
        'window.layerTest={showRefinerRefreshPrompt,showReviewFailure}; $&'));
    await p.waitForFunction(()=>rp.state.routeReady && rp.state.modal);
    const manager = p.locator('#wish-rp-root .m3-shell');
    const settings = p.locator('#wish-rpcore-refiner-modal');
    const refresh = p.locator('#wish-rpcore-refiner-refresh');
    const failure = p.locator('#wish-rpcore-refiner-confirm');
    const lore = p.locator('.lore-inj-modal').first();
    const focus = el=>el.evaluate(node=>node.contains(document.activeElement));
    const shot = async name=>{
        if (!process.env.AD_SCREENSHOTS || !story) return;
        await p.waitForTimeout(350);
        await p.screenshot({
            path:process.env.AD_SCREENSHOTS + '/wish-' + name + '.png',scale:'css'
        });
    };
    const dismiss = async (top, below)=>{
        await p.keyboard.press('Escape');
        await top.waitFor({ state: 'hidden' });
        assert.ok(await below.isVisible());
        assert.ok(await focus(below),'dismiss restores focus to caller');
    };
    const home = manager.locator('[data-act="localRP"][data-arg="0"]').first();
    await home.tap();
    const native = p.locator('#wish-local-rp');
    await native.waitFor();
    await p.evaluate(()=>layerTest.showRefinerRefreshPrompt('검증 응답 대기'));
    await refresh.waitFor();
    assert.ok(await focus(native));
    await p.keyboard.press('Escape');
    await native.waitFor({state:'detached'});
    assert.ok(await refresh.isVisible());
    await p.keyboard.press('Escape');
    await refresh.waitFor({state:'hidden'});
    const preview = p.locator('#wish-rp-root .m3-dialog').last();
    await manager.locator('[data-act=preview]').first().tap();
    await preview.waitFor();
    await p.evaluate(()=>layerTest.showReviewFailure({id:'123'},new Error('검토 실패')));
    await failure.waitFor();
    await dismiss(failure,preview);
    await p.keyboard.press('Escape');
    await preview.waitFor({state:'hidden'});
    await manager.locator('.m3-bottomnav [data-arg=ai]').tap();
    await manager.locator('[data-key=pg-ai] .m3-unified-tabs [data-arg=refiner]').first().tap();
    const opener = manager.locator('[data-act=suiteRefiner]');
    await opener.tap();
    await settings.waitFor();
    await shot('review-settings');
    const layout = await settings.evaluate(el=>{
        const rect = s=>el.querySelector(s).getBoundingClientRect();
        return {
            badgesFit:rect('.rr-settings-badges').bottom <= rect('.rr-settings-body').top,
            topicsFit:rect('.rr-review-topic-actions').bottom <= rect('.rr-review-topic-grid').top,
            choices:[...el.querySelectorAll('.rr-review-topic-actions button')].map(b=>b.innerText)
        };
    });
    assert.deepEqual(layout,{badgesFit:true,topicsFit:true,choices:['전체 선택','전체 해제']});
    assert.ok(await focus(settings),'settings opens with focus inside');
    const close = settings.locator('header [data-close]');
    await close.focus();
    await p.keyboard.press('Shift+Tab');
    assert.ok(await focus(settings.locator('footer button')));
    await p.keyboard.press('Tab');
    assert.ok(await focus(close));
    const history = settings.locator('.rr-settings-actions button').last();
    await history.tap();
    const before = await settings.locator('main').evaluate(el=>el.scrollTop);
    await p.evaluate(()=>layerTest.showReviewFailure({id:'123'},new Error('검토 실패')));
    await failure.waitFor();
    assert.ok(await focus(failure));
    await dismiss(failure,settings);
    await p.evaluate(()=>layerTest.showRefinerRefreshPrompt('검증 응답 대기'));
    await refresh.waitFor();
    assert.ok(await focus(refresh));
    await p.keyboard.press('Shift+Tab');
    assert.ok(await focus(refresh));
    await dismiss(refresh,settings);
    assert.equal(await settings.locator('main').evaluate(el=>el.scrollTop),before);
    assert.ok(await settings.locator('[data-process-history-panel]').isVisible());
    const topics = settings.locator('[data-refiner-topic]');
    const topicActions = settings.locator('.rr-review-topic-actions');
    assert.ok(await topics.count());
    for (const [name,on] of [['전체 해제',false],['전체 선택',true]]) {
        await topicActions.getByRole('button',{name,exact:true}).tap();
        assert.ok(await topics.evaluateAll((nodes,on)=>nodes.every(node=>node.checked===on),on));
    }
    await dismiss(settings,opener);
    await opener.tap();
    await settings.locator('footer button').tap();
    assert.ok(await focus(opener));
    const loreOpen = manager.locator('[data-act=suiteLore]').last();
    const disclosure = loreOpen.locator('xpath=ancestor::details[1]');
    if (await disclosure.count() && !(await disclosure.evaluate(el=>el.open)))
        await disclosure.locator('summary').first().tap();
    await loreOpen.tap();
    await lore.waitFor();
    await lore.locator('[aria-label="닫기"]').first().waitFor();
    await shot('lore');
    assert.ok(await focus(lore));
    for (const key of ['Shift+Tab','Tab']) {
        await p.keyboard.press(key);
        assert.ok(await focus(lore));
    }
    await lore.locator('.decentral-mobile-menu-button').tap();
    const menu = lore.locator('.decentral-mobile-menu-container');
    await menu.waitFor();
    await p.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
    assert.ok(await focus(lore));
    await dismiss(lore,loreOpen);
    await loreOpen.tap();
    await lore.locator('[aria-label="닫기"]').first().tap();
    await lore.waitFor({state:'hidden'});
    assert.ok(await focus(loreOpen));
    await manager.locator('.m3-bottomnav [data-arg=cognition]').tap();
    await manager.locator('[data-key=pg-cognition] .m3-unified-tabs [data-arg=cards]').first().tap();
    const add = manager.locator('.ws-toolbar [data-ws-action=add-card]').first();
    await add.tap();
    const editor = p.locator('#wish-suite-editor');
    const field = editor.locator('input[type=text]').first();
    await field.fill('상자 속 편지');
    await field.dispatchEvent('keydown',{key:'Escape',isComposing:true});
    assert.ok(await focus(editor));
    await p.evaluate(()=>layerTest.showRefinerRefreshPrompt('검증 응답 대기'));
    await refresh.waitFor();
    await dismiss(refresh,editor);
    assert.equal(await field.inputValue(),'상자 속 편지');
    await dismiss(editor,add);
    if (story) {
        await manager.locator('.m3-bottomnav [data-arg=ai]').tap();
        await manager.locator('[data-key=pg-ai] .m3-unified-tabs [data-arg=manual]').first().tap();
        for (const [action,id] of [['wish-summary','rpcm-ai-backdrop'],['timeline','rpcm-story-view-backdrop']]) {
            const trigger=manager.locator('[data-ws-action='+action+']').first(), layer=p.locator('#'+id);
            await trigger.tap();
            await layer.waitFor();
            assert.ok(await focus(layer));
            const original=await layer.elementHandle();
            await p.keyboard.press('Enter');
            assert.ok(await original.evaluate(el=>el.isConnected),'Enter must not replace the opened panel');
            if (action==='wish-summary') {
                await layer.locator('#rpcm-ai-help-open').tap();
                const help=layer.locator('#rpcm-ai-help-panel');
                await p.keyboard.press('Tab');
                assert.ok(await focus(help));
                await dismiss(help,layer.locator('#rpcm-ai-help-open'));
            }
            await p.keyboard.press('Escape');
            await layer.waitFor({state:'hidden'});
            await p.waitForFunction(el=>document.activeElement===el,await trigger.elementHandle(),{timeout:2500});
        }
        await manager.locator('[data-ws-action=native-summary]').first().tap();
        const summary = p.locator('.crack-ext-ai-overlay:visible').first();
        const edit = p.locator('#ce-ai-memory-edit-btn');
        assert.ok(await focus(summary));
        await edit.tap();
        const bulk = p.locator('#ce-editor-x-close');
        await bulk.waitFor();
        assert.ok(await focus(summary));
        await dismiss(bulk,edit);
        await dismiss(summary,manager);
    } else {
        await manager.locator('[data-act=closePanel]').first().tap();
        await manager.waitFor({state:'hidden'});
        const composer = p.locator('#compose textarea');
        await composer.fill('전송하지 않은 글');
        const monitor = p.locator('#wish-rp-monitor .wish-mon-core');
        const quick = p.locator('#wish-rp-quick');
        await monitor.tap();
        await quick.waitFor();
        await p.keyboard.press('Tab');
        assert.ok(await focus(quick),'Tab enters the open injection panel');
        await p.evaluate(()=>layerTest.showRefinerRefreshPrompt('검증 응답 대기'));
        await refresh.locator('[data-close]').tap();
        await p.waitForTimeout(270);
        assert.ok(await quick.isVisible(),'closing a review notice must not dismiss the injection panel');
        assert.ok(await focus(quick));
        await dismiss(quick,monitor);
        assert.equal(await composer.inputValue(),'전송하지 않은 글');
    }
    assert.deepEqual(p.errors,[]);
    await p.close();
}

(async()=>{
    const b = await browser();
    try {
        for (const story of [true,false]) await check(b,story);
        console.log('PASS Wish RP overlay keyboard, nested dismissal, focus and scroll (story, character)');
    } finally { await b.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
