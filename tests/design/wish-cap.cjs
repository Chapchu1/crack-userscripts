'use strict';
// Run the real final message builder and scope checks against isolated, offline fixtures.
const assert = require('node:assert/strict');
const {browser, page, run, route, C, R} = require('./fixture.cjs');

async function exercise(b, path) {
  const p = await page(b, {path});
  try {
    await p.context().setOffline(true);
    await run(p, 'rp', undefined, s => s.replace('WUI=createWishUI(WUI_ADAPTER);',
      '$& window.capTest={L:WishLocal,stableFrame,buildContextBlockFromItems,buildInjectedMessage};'));
    await p.waitForFunction(() => rp.state.routeReady);
    const result = await p.evaluate(async () => {
      const {L, stableFrame, buildContextBlockFromItems, buildInjectedMessage} = capTest;
      const room = rp.state.currentRoom, sc = await L.scope(room), old = L.load(sc);
      const card = {source:'manual', id:'manual', title:'등대', text:'금요일 저녁', keywords:[]};
      const rule = {version:1, name:'규칙', text:'반드시 마지막 단락에서 여섯 명의 상태 변화를 모두 기록해 주세요.'};
      const cfg = await L.write(sc, old, {...old, cards:[card], rule, autoMemory:false, autoWiki:false, autoQuotes:false});
      const pending = room.pending, maxChars = room.maxChars;
      try {
        room.pending = {awaitingItems:true, items:[]};
        const msg = {_id:'hi', role:'assistant', content:'환영해요.'};
        const prepare = (fields = {}) => L.prepare({
          room, frame:stableFrame([{...msg, ...fields}]), query:'등대로 가자.', reason:'before-send',
          base:[], block:'', original:msg.content, raw:msg.content
        });
        const ids = turn => (turn?.items || []).map(i => i.slotId).sort();
        const first = await prepare();
        const output = {full:ids(first), branched:sc.branched};
        if (sc.branched) {
          output.matched = ids(await prepare({chatId:sc.chatId, storyId:sc.storyId, forkId:'east'}));
          output.wrong = ids(await prepare({raw:{forkId:'west'}}));
          output.auto = L.automaticCards(sc, cfg).length;
          return output;
        }
        const size = items => buildInjectedMessage(msg.content, buildContextBlockFromItems(items, room)).length;
        // A real wire envelope fits either single item, but cannot carry both.
        output.fullSize = size(first.items);
        room.maxChars = output.cap = Math.max(...first.items.map(i => size([i])));
        const trimmed = await prepare();
        output.trimmed = ids(trimmed);
        output.trimmedSize = trimmed?.injected?.length;
        room.maxChars = maxChars;
        output.foreign = {};
        for (const field of ['chatId','chatRoomId','episodeId','storyId']) {
          const mismatch = {[field]:'f'.repeat(24)};
          output.foreign[field] = ids(await prepare(mismatch));
          output.foreign['raw.'+field] = ids(await prepare({raw:mismatch}));
        }
        return output;
      } finally {
        room.pending = pending;
        room.maxChars = maxChars;
      }
    });
    assert.deepEqual(p.errors, []);
    return result;
  } finally { await p.close(); }
}

(async () => {
  const b = await browser();
  try {
    const main = await exercise(b, route);
    const branch = await exercise(b, '/stories/'+C+'/episodes/'+R+'?forkId=east');
    const both = ['local-rule', 'local:manual'];
    assert.deepEqual(branch, {branched:true, full:both, matched:both, wrong:[], auto:0}, 'branch-local manual choices still work');
    assert.equal(main.branched, false);
    assert.deepEqual(main.full, both);
    assert(main.fullSize > main.cap, 'fixture must exceed the final message cap');
    const foreign = Object.keys(main.foreign).filter(field => main.foreign[field].length);
    assert.deepEqual({trimmed:main.trimmed, foreign}, {trimmed:['local-rule'], foreign:[]},
      'keep the selected rule when only one item fits, reject foreign message scopes');
    assert(main.trimmedSize <= main.cap);
    console.log('Final message cap, foreign scope rejection and branch-local manual cards OK');
  } finally { await b.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
