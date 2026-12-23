// Mobile UI smoke test. All chat data lives in the offline fixture.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {browser, page, run, C, R} = require('./fixture.cjs');

const draft = '보내지 않은 초안입니다.';
const first = '방파제 너머로 불빛이 보였다.';
const partial = '다음 날 아침 문을 열자';
const edited = '금요일 저녁 여섯 시에 만난다.';
const note = '여기서 다시 읽기';

async function offline(p) {
  await p.context().setOffline(true);
  await p.evaluate(({C,R,first,partial})=>{
    // Leave another branch in the browser's history for an actual Back navigation.
    const url = location.href;
    history.replaceState(null,'',url+'?forkId=previous');
    history.pushState(null,'',url);
    const mock = window.mock = {unexpected:[], reads:0, writes:0};
    const chat = (location.pathname.startsWith('/stories/')?'/v3/chats/':'/character-chats/') + R;
    const row = (id,role,content)=>({_id:id.repeat(24),role,content,chatId:R});
    const messages = [
      {...row('a','assistant',partial),isContinuallyGeneratable:true},
      row('b','user','길을 따라 걸었다.'),
      row('c','assistant',first)
    ];
    function serve(url,method='GET') {
      const u = new URL(url,location.href);
      let data = {messages:[],items:[],chats:[],hasNext:false};
      // Existing Wish exchange-rate lookup and first-party startup reads.
      if(method==='GET' && u.hostname==='api.frankfurter.app' && u.pathname==='/latest')
        return {rates:{KRW:1300}};
      const main='f'.repeat(24), wiki='/crack-api/stories/'+C, memories='/crack-gen/v3/chats/'+R+'/summaries';
      // A valid room response allows the existing room-title resolver to reuse its cached result.
      if(u.pathname==='/crack-gen'+chat)data={_id:R,title:'겨울 여행'};
      if(u.pathname===wiki)data={_id:C,wiki:{available:true,mainDocumentId:main,hasContent:true}};
      if(u.pathname===wiki+'/wiki')data={story:{storyId:C},mainDocument:{documentId:main},document:{isMain:true,documentId:main,title:'분수대',content:'봄에 물이 나오는 분수대<spoiler>비밀</spoiler>'}};
      if(u.pathname===memories)data={summaries:[{_id:'a',type:'longTerm',title:'산장',text:'산장 문을 잠갔다.'},{_id:'b',type:'shortTerm',text:'가리기'}],hasNext:false};
      const allowed = [wiki,wiki+'/wiki',memories,
        '/crack-cash/attendance','/crack-cash/crackers','/crack-api/alarm/check','/crack-gen/v3/chat-models',
        '/crack-gen'+chat,'/crack-gen'+chat+'/messages','/character-chat'+chat+'/messages',
        '/character-chat/v3/chats/'+R+'/messages'
      ];
      if(method!=='GET' || !['crack-api.wrtn.ai','contents-api.wrtn.ai'].includes(u.hostname) || !allowed.includes(u.pathname))
        mock.unexpected.push([method,u.hostname,u.pathname]);
      if(u.pathname==='/crack-gen'+chat+'/messages' && u.searchParams.get('limit')==='50') {
        mock.reads++;
        data = {messages,nextCursor:null,hasNext:false};
      }
      return {result:'SUCCESS',data};
    }
    window.fetch = async (url,opts={})=>Response.json(serve(url,opts.method));
    window.GM_xmlhttpRequest = GM.xmlHttpRequest = opts=>{
      const body = serve(opts.url,opts.method);
      queueMicrotask(()=>opts.onload({status:200,responseText:JSON.stringify(body)}));
      return {abort(){}};
    };
  },{C,R,first,partial});
}

async function check(b,width,cmu) {
  const p = await page(b,{width,height:759,dpr:2.625,path:cmu?'/stories/'+C+'/episodes/'+R:undefined});
  p.setDefaultTimeout(5000);
  const requests = [];
  p.on('request',r=>{if(r.resourceType()!=='font')requests.push(r.url());});
  p.on('websocket',s=>requests.push(s.url()));
  const modal = p.locator('#wish-local-rp');
  const tap = (name,parent=modal)=>parent.getByRole('button',{name,exact:true}).tap();
  const open = async ()=>{
    await p.locator('[data-act="localRP"]').first().tap();
    await modal.locator('.wrap').waitFor();
    assert.equal(await modal.evaluate(d=>d.matches(':modal')),true);
  };
  const inspect = async name=>{
    const overflow = await modal.locator('.wrap, .tabs, .inside').evaluateAll(nodes=>
      nodes.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
    assert.deepEqual(overflow,[],name+' horizontal overflow at '+width);
    if(process.env.AD_SCREENSHOTS) {
      await p.waitForTimeout(350); // Let the browser's tap highlight fade.
      await p.screenshot({path:path.join(process.env.AD_SCREENSHOTS,'wish-local-'+width+'-'+name+'.png'),scale:'css'});
    }
  };
  try {
    await offline(p);
    if(cmu)await run(p,'m');
    await run(p,'rp');
    await p.waitForFunction(()=>rp.state.routeReady);
    await p.locator('#compose textarea').evaluate((el,draft)=>{
      el.value = draft;
      const {get,set} = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');
      Object.defineProperty(el,'value',{get,set(value){mock.writes++;set.call(this,value);}});
      el.addEventListener('input',()=>mock.writes++);
    },draft);
    await open();
    await inspect('home');
    assert.equal(await modal.getByLabel('이 방에서만 보충 자료 전달').isChecked(),true);
    assert.equal(await modal.getByLabel('장기기억 자동 조회').isChecked(),true);
    assert.equal(await modal.getByLabel('공개 위키 자동 조회').count(),cmu?1:0);
    assert.equal(await modal.getByLabel('위시가 확인한 최근 대화 자동 보관').isChecked(),false);
    await modal.getByLabel('이 방에서만 보충 자료 전달').uncheck();
    await tap('전달 설정 저장');await tap('닫기');await modal.waitFor({state:'detached'});await open();
    assert.equal(await modal.getByLabel('이 방에서만 보충 자료 전달').isChecked(),false);
    await modal.getByLabel('이 방에서만 보충 자료 전달').check();
    await tap('전달 설정 저장');
    await tap('＋ 기억 추가');
    const title = modal.getByLabel('이름',{exact:true});
    const content = modal.getByLabel('내용',{exact:true});
    await title.fill('등대');
    await content.fill('금요일에 만난다.');
    await modal.getByLabel('검색 단서').fill('항구, 바닷가');
    await inspect('card');
    await tap('카드 저장');
    await tap('편집');
    assert.equal(await title.inputValue(),'등대');
    assert.equal(await content.inputValue(),'금요일에 만난다.');
    await content.fill(edited);
    await tap('카드 저장');
    const search = modal.getByRole('searchbox');
    await search.fill('기차역');
    assert.equal(await modal.locator('.snippet').count(),0);
    await search.fill('항구');
    assert.deepEqual(await modal.locator('.snippet').allTextContents(),[edited]);
    await search.fill('기차역');
    await search.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      el.value='항구';
      el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
    });
    assert.equal(await modal.locator('.snippet').count(),0,'wait for Hangul composition to finish');
    await search.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'항구'})));
    assert.deepEqual(await modal.locator('.snippet').allTextContents(),[edited],'Hangul compositionend refreshes search results');
    await tap('직접 선택');
    await modal.getByRole('checkbox',{name:'등대'}).check();
    assert((await modal.locator('textarea').inputValue()).includes(edited));
    await tap('빈 입력창에 넣기');
    await modal.getByText(/입력창에 초안이 있/).waitFor();
    await tap('가져오기');
    await modal.getByText('크랙에서 불러오기',{exact:true}).waitFor();
    if(cmu){
      await tap('공개 위키 읽기');
      await modal.getByText('내용 확인',{exact:true}).waitFor();
      assert.deepEqual(await modal.locator('.snippet').allTextContents(),['봄에 물이 나오는 분수대']);
      await tap('가져오기');
    }else assert.equal(await modal.getByText('공개 위키 읽기').count(),0);
    await tap('이 방 장기기억 읽기');
    await modal.getByText('내용 확인',{exact:true}).waitFor();
    assert.deepEqual(await modal.locator('.snippet').allTextContents(),['산장 문을 잠갔다.']);
    await tap('전체 선택');await tap('선택한 카드 저장');
    await modal.getByText('산장 문을 잠갔다.',{exact:true}).waitFor();
    assert.equal(await modal.getByLabel('장기기억 자동 조회').isChecked(),false);
    await tap('선별 확인');
    const preview = modal.locator('textarea');
    await preview.fill('기차역으로 가자.');
    await tap('관련 기억 찾기');
    await modal.getByText(/^0건 · 약/).waitFor();
    await preview.tap();
    await preview.fill('항구에서 기다릴게.');
    await tap('관련 기억 찾기');
    await modal.getByText(/^1건 · 약/).waitFor();
    assert((await modal.locator('.snippet').innerText()).includes(edited));
    await inspect('preview');

    await tap('서재');
    const rows = modal.locator('article');
    const scan = async ()=>{
      const reads = await p.evaluate(()=>mock.reads);
      await tap('전체 수집');
      await modal.getByText(/^수집 완료 · 현재 3건/).waitFor();
      assert((await p.evaluate(()=>mock.reads))>reads);
      assert.deepEqual(await rows.locator('.lr-body').allTextContents(),[first,'길을 따라 걸었다.',partial]);
      assert.match(await rows.last().innerText(),/미완성/);
    };
    await scan();
    await tap('북마크',rows.first());
    await tap('메모',rows.first());
    await rows.first().getByLabel('메모 내용').fill(note);
    await tap('메모 저장',rows.first());
    await rows.first().getByText(note,{exact:true}).waitFor();
    await scan();
    await inspect('reader');
    assert.equal(await rows.getByRole('button',{name:'기억 후보 보기'}).count(),1);
    await tap('기억 후보 보기',rows.first());
    assert.deepEqual(await modal.locator('.snippet').allTextContents(),[first]);
    await tap('돌아가기');
    assert.deepEqual(await rows.locator('.lr-body').allTextContents(),[first,'길을 따라 걸었다.',partial]);
    await tap('가져오기');
    await tap('발췌문 선택');
    await modal.getByText('내용 확인',{exact:true}).waitFor();
    assert.deepEqual(await modal.locator('.snippet').allTextContents(),[first],'only confirmed replies can become cards');
    await tap('닫기');
    await modal.waitFor({state:'detached'});
    await open();
    await modal.getByText(edited,{exact:true}).waitFor();
    await tap('서재');
    await modal.getByLabel('본문과 메모 검색').fill(note);
    await tap('검색');
    assert.deepEqual(await rows.locator('.lr-body').allTextContents(),[first]);
    await rows.getByRole('button',{name:'북마크 해제'}).waitFor();
    await tap('기억 후보 보기',rows.first());
    await tap('전체 선택');await tap('선택한 카드 저장');
    const saved=modal.locator('section').filter({has:p.locator('.snippet').filter({hasText:first})}).last();
    await saved.getByText(/발췌 · 사용 안 함/).waitFor();
    await p.goBack();
    await modal.waitFor({state:'detached'});
    assert.equal(await p.locator('#compose textarea').inputValue(),draft);
    assert.equal(await p.evaluate(()=>mock.writes),0);
    assert.deepEqual(await p.evaluate(()=>mock.unexpected),[]);
    assert.deepEqual(requests,[]);
    assert.deepEqual(p.errors,[]);
    console.log('Wish local UI OK',width,cmu?'story + CMU':'character');
  } catch(error) {
    if(await modal.locator('.wrap').count())console.error(await modal.locator('.wrap').innerText());
    throw error;
  } finally {await p.close();}
}

(async()=>{
  const b = await browser();
  try {await check(b,411,false);await check(b,320,true);}
  finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
