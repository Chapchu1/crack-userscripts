// Verify the model settings against an open length/thinking accordion.
const assert = require('node:assert/strict');
const {browser, page, run} = require('./fixture.cjs');

(async () => {
  const b = await browser();
  try {
    const p = await page(b, {path:'/stories/111111111111111111111111/episodes/222222222222222222222222'});
    p.setDefaultTimeout(4000);
    await run(p, 'm');
    const models = [['페이블챗 1.0','fablechat_1_0'], ['프로챗 2.5','prochat_2_5'], ['프로챗 1.0','prochat_1_0']];
    await p.evaluate(models => {
      cmu.cmuObserveModelCatalogResponse({}, {data:{models:models.map(([name,crackerModel]) => ({name,crackerModel}))}});
      const cards = models.map(([name,token]) => `<div data-model="${token}"><h3>
        <button aria-controls="${token}" aria-expanded="false" data-orientation="vertical" data-radix-collection-item>
          <img alt=""><span class="flex-1">${name}</span>
        </button></h3></div>`).join('');
      document.body.insertAdjacentHTML('beforeend', `<div id="depth" role="dialog" data-state="open">
        <h2>답변 길이 및 생각 조절</h2><div data-orientation="vertical">${cards}</div></div>`);
      cmu.omfSaveHidden([models[0][0]]);
      cmu.nmfSaveVis({prochat_1_0:false});
      cmu.toggleSettingsPanel();
    }, models);
    await p.locator('#cmu-settings-panel [data-tab=nativemodel]').tap();
    const settings = p.locator('[data-page=nativemodel]');
    const sync = settings.locator('[data-key=outputModelSync]');
    const separate = settings.locator('[data-key=outputModelFilter]');
    const chips = settings.locator('[data-action=q-omf-chip]');
    const visible = () => p.locator('#depth [data-model]:visible').evaluateAll(cards => cards.map(c => c.dataset.model));
    const [fable,pro25,pro10] = models.map(([,token]) => token);
    assert.equal(await settings.locator('[data-action=q-nmf-chip]').count(), 3);
    assert(await settings.locator('[data-action=q-character-model]').count() >= 2);
    assert.equal(await separate.count(), 0);
    assert.equal(await chips.count(), 0);
    assert.deepEqual(await visible(), [fable,pro25]);
    await settings.locator('[data-action=q-nmf-chip][data-key=prochat_2_5]').tap();
    assert.deepEqual(await visible(), [fable]);
    await sync.tap();
    assert.equal(await chips.count(), 3);
    assert.deepEqual(await visible(), [pro25,pro10]);
    await separate.tap();
    assert.deepEqual(await visible(), [fable,pro25,pro10]);
    await sync.tap();
    assert.equal(await chips.count(), 0);
    assert.deepEqual(await visible(), [fable]);
    await settings.locator('[data-key=nativeModelFilter]').tap();
    assert.deepEqual(await visible(), [fable,pro25,pro10]);
    await sync.tap();
    assert.equal(await separate.getAttribute('aria-checked'), 'false');
    await separate.tap();
    assert.deepEqual(await visible(), [pro25,pro10]);
    assert.deepEqual(await p.evaluate(() => cmu.omfLoadHidden()), [models[0][0]]);
    assert.deepEqual(await p.evaluate(() => cmu.nmfLoadVis()), {prochat_1_0:false,prochat_2_5:false});
    assert.deepEqual(p.errors, []);
    console.log('Linked and independent model lists passed');
  } finally {
    await b.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
