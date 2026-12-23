'use strict';
// Exercise the shipped index alone, without booting the browser, storage or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(process.env.AD_SOURCE || path.resolve(__dirname, '../..'), 'wish-rp-suite.user.js'), 'utf8');
const start = script.indexOf('WSUITE.homes=(()=>{');
const end = script.indexOf('})();', start);
assert.ok(start >= 0 && end > start, 'residence index module boundary');
const WSUITE = {};
vm.runInNewContext(script.slice(start, end + 5), {WSUITE});
const {index, table} = WSUITE.homes;
const timeline = '기본 시간선';
const npc = '김서린';
const home = '한빛 오피스텔';
const memo = text => ({text, enabled: true});
const card = overrides => ({
    kind: 'knowledge', subject: npc, text: '거주지: ' + home, visibility: 'public',
    mode: 'auto', status: 'current', ...overrides
});
const row = (data, name = npc) => data.items.find(item => item.name === name);

test('a memo alone connects a Korean full name to the abbreviated panel label', () => {
    const data = index({userCanonMemos: [memo('김서린은 한빛 오피스텔에 산다.')]});
    assert.equal(data.resolve('서린'), npc);
    assert.equal(row(data).place, home);
    assert.match(table(data, '서린이 웃었다.'), /김서린 → 한빛 오피스텔/);
});

test('two residents with the same given name keep their separate homes in either order', () => {
    const memos = [memo('김서린은 한빛 오피스텔에 산다.'), memo('박서린은 새봄빌라에 산다.')];
    for (const userCanonMemos of [memos, [...memos].reverse()]) {
        const data = index({userCanonMemos});
        assert.equal(data.resolve('서린'), '');
        assert.equal(row(data).place, home);
        assert.equal(row(data, '박서린').place, '새봄빌라');
    }
});

test('Korean residence fields and direct statements', () => {
    for (const text of [
        '김서린의 거주지: 한빛 오피스텔', '김서린의 집은 한빛 오피스텔이다.',
        '김서린은 한빛 오피스텔에 살아.', '김서린은 한빛 오피스텔에서 살고 있다.',
        '김서린은 한빛 오피스텔에 거주 중이다.'
    ]) {
        assert.equal(row(index({userCanonMemos: [memo(text)]}))?.place, home, text);
    }
    const data = index({personPlayerName: '윤지우', userCanonMemos: [memo('푸른마을은 우리 집이다.')]});
    assert.equal(row(data, '윤지우')?.place, '푸른마을');
    assert.equal(data.resolve('{user}'), '윤지우');
});

test('waiting outside, visiting, whereabouts and an old INFO panel are not residences', () => {
    for (const content of [
        '집 앞에서 기다렸다.', '친구 집에 방문했다.', '현재 위치: 한빛 오피스텔',
        '거주지 미상', '~~~INFO\n김서린의 거주지: 새봄빌라\n~~~'
    ]) {
        const data = index({slots: [{group: 'character', title: npc, enabled: true, content}]});
        assert.ok(!row(data)?.place, content);
        assert.equal(table(data, '김서린은 집으로 돌아갔다.'), '', content);
    }
});

test('only active records on this timeline and story day count', () => {
    const room = {activeLogTimeline: timeline, wishSuite: {
        scenes: {[timeline]: {day: 3}},
        cards: [
            card({timeline, storyDay: 3}),
            ...[{timeline: '외전'}, {timelineLabel: '외전'}, {storyDay: 4}, {mode: 'off'},
                {stale: true}, {enabled: false}, {status: 'retired'}, {inject: false}]
                .map(flags => card({...flags, text: '거주지: 새봄빌라'}))
        ],
        residences: [{timeline: '외전', name: npc, place: '별빛마을'}]
    }};
    assert.equal(row(index(room))?.place, home);
    assert.equal(row(index({...room, activeLogTimeline: '외전'}))?.place, '별빛마을');
});

test('UI and injection exclude another branch even without a review callback', () => {
    const room = {apiChatId: 'chat', chatId: 'chat::branchId=current', wishSuite: {cards: [
        card({branchId: 'current'}), card({branchId: 'previous', subject: '박도운', text: '거주지: 타분기빌라'})
    ]}};
    const data = index(room);
    assert.equal(row(data)?.place, home);
    assert.ok(!row(data, '박도운')?.place);
    assert.doesNotMatch(table(data, '박도운의 집'), /타분기빌라/);
});

test('restricted subject card is visible locally and cannot enter the residence table', () => {
    const data = index({wishSuite: {cards: [card({visibility: 'restricted', knowers: []})]}});
    assert.equal(row(data)?.place, home);
    assert.equal(row(data).restricted, true);
    assert.equal(table(data, '김서린의 집 한빛 오피스텔', {allowed: () => true}), '');
});

test('cognition secrets, concealed facts and discarded revisions cannot leak into the table', () => {
    const cog = {
        id: 'chat', enabled: true, state: {catalog: {facts: ['active']}, concealments: [{active: true, factId: 'hidden'}]},
        facts: [
            {id: 'active', automatic: true, content: '김서린은 한빛 오피스텔에 산다.'},
            {id: 'discarded', automatic: true, content: '박도운은 옛마을에 산다.'},
            {id: 'secret', type: 'secret', content: '이민호는 비밀빌라에 산다.'},
            {id: 'hidden', content: '최유나는 은빛마을에 산다.'},
            {id: 'excluded', injectionMode: 'exclude', content: '강영호는 별빛마을에 산다.'}
        ]
    };
    const data = index({apiChatId: 'chat'}, cog);
    const text = table(data, '각자 집에 돌아갔다.');
    assert.match(text, /김서린 → 한빛 오피스텔/);
    assert.doesNotMatch(text, /옛마을|비밀빌라|은빛마을|별빛마을/);
    assert.equal(table(index({apiChatId: 'other'}, cog), '집'), '');
});

test('equal-rank conflict is withheld, a manual pin wins and release re-evaluates the sources', () => {
    const room = {activeLogTimeline: timeline, wishSuite: {
        cards: [card({}), card({text: '거주지: 새봄빌라'})], residences: []
    }};
    const initial = index(room);
    assert.equal(row(initial).conflict, true);
    assert.equal(table(initial, '김서린의 집'), '');
    room.wishSuite.residences.push({name: npc, timeline, place: '고정마을'});
    const pinned = index(room);
    assert.equal(row(pinned).fixed, true);
    assert.equal(row(pinned).place, '고정마을');
    assert.match(table(pinned, '집'), /김서린 → 고정마을/);
    room.wishSuite.residences = [];
    assert.equal(row(index(room)).conflict, true);
    room.wishSuite.cards.pop();
    const released = index(room);
    assert.equal(row(released).fixed, false);
    assert.equal(row(released).place, home);
    assert.doesNotMatch(table(released, '집'), /고정마을/);
});

test('short speech names, topic relevance and removal of the active source', () => {
    const room = {slots:[{group:'character',id:'s',title:npc,content:'거주지: '+home}],
        speechRelations:[{speaker:'서린',target:'지우'}]};
    assert.equal(index(room).resolve('서린'),npc);
    assert.equal(table(index(room),'다 같이 수업에 집중했다.'),'');
    assert.equal(table(index({...room,pending:{quickRemovedItems:[{slotId:'s'}]}}),'서린의 집'),'');
    assert.equal(row(index({wishSuite:{cards:[card({subject:'',title:'김서린의 거주지',text:home})]}})).place,home);
});
