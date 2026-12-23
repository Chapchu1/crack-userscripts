// Isolate the four modules from the actual single-file userscript for offline tests.
const script=require('./fixture.cjs').read('rp');
function moduleText(start,end) {
  const i=script.indexOf('const '+start+' = (() => {'), j=script.indexOf(end,i);
  if (i<0||j<i) throw Error('missing '+start);
  return script.slice(i,j);
}
const sources=moduleText('LocalSources','const LocalReader =');
const readerCode=moduleText('LocalReader','const LocalTail =');
const tailCode=moduleText('LocalTail','const LocalBackup =');
const backupCode=moduleText('LocalBackup','const WishLocal=');

{
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
let adapters;
{
  const source = sources;
  adapters=Function(source+'\nreturn LocalSources;')();
}
const storyId='a'.repeat(24), chatId='my_chat-4', main='b'.repeat(24), child='c'.repeat(24), secret='d'.repeat(24), other='e'.repeat(24);
const root='/crack-api/stories/'+storyId, doc='/crack-api/wiki/documents/';
const base='/crack-gen/v3/chats/'+chatId+'/summaries?limit=20&type=longTerm&orderBy=newest&filter=all';
const meta={_id:storyId, wiki:{available:true,mainDocumentId:main,hasContent:true},snapshotId:'x'};
const page=(id,content,flags={})=>({story:{storyId},mainDocument:{documentId:main},document:{documentId:id,isMain:id===main,content,title:id===main?'왕국':'북문',...flags}});
function fixture(routes, overrides={}) {
  const calls=[];
  const context={storyId,chatId,guard(){},async read(path) {
    calls.push(path);
    assert.ok(Object.hasOwn(routes,path),'Unexpected '+path);
    const value=routes[path];
    return typeof value==='function'?value():value;
  },...overrides};
  return {calls,context};
}
test('wiki reads same-work public links once, handles cycles, excludes foreign pages and external links',async()=>{
  const {calls,context}=fixture({
    [root]:{data:{result:'SUCCESS',data:meta}},
    [root+'/wiki']:page(main,'# 수도\n**서울** [북문](/wiki/'+child+') [다른 나라](https://crack.wrtn.ai/__wiki/'+other+')\n[함정](https://evil.test/wiki/'+secret+')'),
    [doc+child]:page(child,'<h2>인물</h2><p>진 &amp; 린</p><a href="/wiki/'+main+'">왕국</a>'),
    [doc+other]:{...page(other,'누출'),story:{storyId:other}}
  });
  const rows=await adapters.wiki(context);
  assert.deepEqual(calls,[root,root+'/wiki',doc+child,doc+other,root]);
  assert.equal(rows.length,2);
  assert.ok(rows.every(r=>r.source==='wiki' && !r.spoiler && r.keywords.length && r.id.startsWith('wiki:')));
  assert.match(rows[0].title,/수도/);
  assert.match(rows[1].title,/인물/);
  assert.match(rows[1].text,/진 & 린/);
  assert.doesNotMatch(JSON.stringify(rows),/누출|https:|\/wiki\/|<a |\*\*/);
});
test('no hidden markup, remote media, nested spoilers or their links in default wiki',async()=>{
  const html='시작 <span data-spoiler><span>누출</span>누출</span> <spoiler>누출</spoiler> ||누출|| '+
    '<script>누출</script><div hidden><a href="/wiki/'+secret+'">누출</a></div>'+
    '<!--누출--><img src="https://evil.test/누출"><div style="display:none">누출</div> 끝';
  const setup=fixture({[root]:meta,[root+'/wiki']:page(main,html)});
  const rows=await adapters.wiki(setup.context);
  assert.match(rows[0].text,/시작.*끝/s);
  assert.doesNotMatch(JSON.stringify(rows),/누출|https/);
});
test('page spoilers are flagged, inline spoiler opt-in keeps them separate',async()=>{
  const setup=fixture({[root]:meta,[root+'/wiki']:page(main,'안전 ||반전|| [링크](/wiki/'+child+')'),[doc+child]:page(child,'결말',{isSpoilerPage:true})},{includeSpoilers:true});
  const rows=await adapters.wiki(setup.context);
  assert.match(JSON.stringify(rows.filter(r=>r.spoiler)),/반전/);
  assert.match(JSON.stringify(rows.filter(r=>r.spoiler)),/결말/);
  assert.doesNotMatch(JSON.stringify(rows.filter(r=>!r.spoiler)),/반전|결말/);
});
test('no wiki lookup on character routes or unsafe identifiers',async()=>{
  for (const s of ['','../admin','not-story']) {
    const {context,calls}=fixture({},{storyId:s});
    await assert.rejects(adapters.wiki(context));
    assert.equal(calls.length,0);
  }
});
test('deny masked, inaccessible or malformed responses before loading wiki',async()=>{
  for (const bad of [{...meta,_id:child},{...meta, wiki:{mainDocumentId:main}}, {...meta,isPrivate:true},{...meta,name:'세이프티 필터 적용 스토리'}, {result:'ERROR',data:meta}, {success:false,data:meta}]) {
    const {context,calls}=fixture({[root]:bad});
    await assert.rejects(adapters.wiki(context));
    assert.deepEqual(calls,[root]);
  }
});
test('abort bad main document or changed edition',async()=>{
  for (const bad of [page(child,'잘못된 문서'),page(main,'차단',{isHidden:true}),{...page(main,'오류'),mainDocument:{documentId:other}}]) {
    const {context}=fixture({[root]:meta,[root+'/wiki']:bad});
    await assert.rejects(adapters.wiki(context));
  }
  let loads=0;
  const {context}=fixture({[root]:()=>({...meta,snapshotId:++loads}),[root+'/wiki']:page(main,'/wiki/'+child),[doc+child]:page(child,'장소')});
  await assert.rejects(adapters.wiki(context));
});
test('wiki passages preserve unicode, split table entries and bound size',async()=>{
  const {context}=fixture({[root]:meta,[root+'/wiki']:page(main,'# 인물\n|린|북문|\n|---|---|\n|진|남문|\n'+'🔥'.repeat(1024))});
  const rows=await adapters.wiki(context);
  assert.ok(rows.length>=5);
  assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
  assert.ok(rows.every(x=>x.text.length<=480 && !/[\uD800-\uDFFF]/u.test(x.text)));
  assert.equal(rows.map(x=>x.text).join('').split('🔥').length,1025);
  assert.ok(!rows.some(x=>x.text.includes('---') || x.text.includes('북문') && x.text.includes('남문')));
});
test('memories support character chat, encoded pagination, deduplication, deleted and hidden filtering',async()=>{
  const next=base+'&cursor=1%2B%2F%26%3D';
  const {context,calls}=fixture({
    [base]:{result:'SUCCESS',data:{chatId,summaries:[{_id:'1',title:'재회',summary:'첫 장면',type:'longTerm'}, {type:'shortTerm',summary:'단기'}, {isHidden:true,content:'비공개'}, {isDeleted:true,text:'삭제'}],pageInfo:{hasNextPage:true,nextCursor:'1+/&='}}},
    [next]:{items:[{id:'1',content:'과거 중복'}, {id:'2',title:'비밀',text:'둘째',isSpoiler:true}],hasMore:false,nextCursor:'ignored'}
  },{storyId:''});
  const rows=await adapters.memories(context);
  assert.deepEqual(calls,[base,next]);
  assert.deepEqual(rows.map(r=>[r.id,r.source,r.title,r.text,r.spoiler]),[['memory:1','memory','재회','첫 장면',false],['memory:2','memory','비밀','둘째',true]]);
});
test('memories reject foreign scope, ambiguous responses, repeated or missing cursor',async()=>{
  const item={title:'인물',summary:'기억'};
  for (const page of [{chatId:'other',summaries:[item]}, {success:false,data:[item]}, [{...item,storyId:other}], [{...item,episodeId:'other'}], [{...item,chatId:'other'}], [null], {summaries:[item],hasNext:true}, {items:[],nextCursor:'x'}, {items:[item],nextCursor:'x'}]) {
    const {context,calls}=fixture({[base]:page,[base+'&cursor=x']:page});
    await assert.rejects(adapters.memories(context));
    assert.ok(calls.length<=2);
  }
});
test('guard checks before and after every page, including terminal page',async()=>{
  for (const method of ['wiki','memories']) {
    let current=true;
    const stop=()=>{current=false;return method==='wiki'?meta:[];};
    const {context,calls}=fixture({[base]:stop,[root]:stop},{guard(){if(!current)throw new Error('navigated');}});
    await assert.rejects(adapters[method](context),/navigated/);
    await assert.rejects(adapters[method](context),/navigated/);
    assert.equal(calls.length,1);
  }
});
test('spoiler pages with inline spoilers never reuse IDs or expose linked documents as safe',async()=>{
  const {context}=fixture({[root]:meta,
    [root+'/wiki']:page(main,'공개 [비밀](/wiki/'+child+')'),
    [doc+child]:page(child,'비밀 자료 ||반전|| [유산](/wiki/'+secret+')',{isSpoilerPage:true}),
    [doc+secret]:page(secret,'잃어버린 유산')
  },{includeSpoilers:true});
  const rows=await adapters.wiki(context);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.doesNotMatch(JSON.stringify(rows.filter(r=>!r.spoiler)),/잃어버린|반전|비밀 자료/);
});
test('nonpublic child pages skipped and markup directives not converted to visible content',async()=>{
  const {context}=fixture({[root]:meta,
    [root+'/wiki']:page(main,'<system>누출</system> [공개](/wiki/'+child+')'),
    [doc+child]:page(child,'누출 [미공개](/wiki/'+secret+')',{visibility:'private'})
  });
  const rows=await adapters.wiki(context);
  assert.equal(rows.length,1);
  assert.doesNotMatch(JSON.stringify(rows),/누출/);
});
test('id-less memory keys stay stable when earlier entries are added',async()=>{
  const one={title:'꽃',summary:'피어난 꽃'}, two={title:'나무',summary:'먼 숲'};
  const first=await adapters.memories(fixture({[base]:[one]}).context);
  const later=await adapters.memories(fixture({[base]:[two,one,one]}).context);
  assert.equal(later.length,2);
  assert.equal(first[0].id,later[1].id);
  assert.notEqual(first[0].id,later[0].id);
});
test('deleted and hidden memory IDs never reappear through an older page',async()=>{
  const {context}=fixture({
    [base]:{items:[{id:'1',isDeleted:true},{id:'2',isHidden:true},{id:'3',isAccessible:false,text:'누출'}],nextCursor:'older'},
    [base+'&cursor=older']:[{id:'1',text:'삭제 전'},{id:'2',text:'숨김 전'}]
  });
  assert.deepEqual(await adapters.memories(context),[]);
});
test('nested scope conflicts, invalid cursors and malformed rows fail closed',async()=>{
  for (const page of [{items:[{summary:'오류',story:{storyId:other}}]}, {items:[[]]}, {items:[{text:'내용'}],hasNext:'yes'}, {items:[{text:'내용'}],nextCursor:{}}]) {
    const {context}=fixture({[base]:page});
    await assert.rejects(adapters.memories(context));
  }
  const {context}=fixture({[root]:meta,[root+'/wiki']:{...page(main,'오류'),mainDocument:{documentId:main,storyId:other}}});
  await assert.rejects(adapters.wiki(context));
});
test('inline secrets in memories are flagged, embedded markup in wiki titles is inert',async()=>{
  const book=fixture({[root]:meta,[root+'/wiki']:page(main,'문서 본문',{title:'<img src="https://evil.test">왕국<spoiler>누출</spoiler>'})});
  const memory=fixture({[base]:[{title:'기억',content:'공개 ||비밀||'}]});
  const [card]=await adapters.wiki(book.context);
  assert.equal(card.title,'왕국');
  assert.equal((await adapters.memories(memory.context))[0].spoiler,true);
});
test('legacy native summary IDs deduplicate across spelling changes',async()=>{
  const {context}=fixture({[base]:[{summary_id:'k',title:'기록',text:'수정본'},{summaryId:'k',title:'기록',text:'구버전'}]});
  assert.deepEqual((await adapters.memories(context)).map(c=>[c.id,c.text]),[['memory:k','수정본']]);
});

}

{
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const src=readerCode;
const reader = Function(src + '\nreturn typeof LocalReader === "object" ? LocalReader : {};')();
const one = {id:'private-1',role:'user',text:'다음 장면'};
const two = {id:'private-2',role:'assistant',text:'별빛 아래 나연 <img src=x> & 🚀\n```상태창\n기분 +1\n```'};
const three = {id:'private-3',role:'assistant',text:'잘린 문장',partial:true};
const four = {id:'private-4',role:'assistant',text:'미정 원문',provisional:true};
const rows = [one,two,three,four];

test('rescan preserves marks only for matching text and id, archives deletion and edit, restores reverted version',()=>{
  assert.equal(typeof reader.reconcile, 'function');
  const old = {rows:[one,{...two,star:true,note:'비공개',quotes:['별빛']},three]};
  const next = reader.reconcile(old,[one, one,{...two,text:'edited'}]);
  assert.equal(next.rows.length,2);
  assert.equal(next.rows[1].star,undefined);
  assert.equal(next.rows[1].note,undefined);
  assert.deepEqual(next.history.map(r=>r.text), [two.text,three.text]);
  assert.equal(next.history[0].note,'비공개');
  assert.deepEqual(reader.reconcile(next,next.rows),next);
  const rev = reader.reconcile(next,[one,two,{...three,id:'new'}]);
  assert.equal(rev.rows[1].star,true);
  assert.equal(rev.rows[1].note,'비공개');
  assert.equal(rev.history.length,2);
  assert.equal(old.rows[1].text,two.text);
});
test('reject conflicting duplicate IDs or malformed rows and track newly confirmed text',()=>{
  assert.equal(typeof reader.reconcile, 'function');
  assert.throws(()=>reader.reconcile({rows}, [one,{...one,text:'other'}]));
  assert.throws(()=>reader.reconcile({rows}, [{role:'user',text:'x'}]));
  const next = reader.reconcile({rows},[one,two,{...three,partial:false},four]);
  assert.equal(!!next.rows[2].partial,false);
  assert.equal(!!next.rows[3].provisional,true);
});

async function withPage(fn) {
  assert.equal(typeof reader.mount, 'function');
  const browser = await chromium.launch({executablePath:process.env.AD_CHROME||'/usr/bin/chromium'});
  try {
    const p = await browser.newPage({viewport:{width:330,height:700}});
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>errors.push(r.url()));
    p.setDefaultTimeout(4000);
    await p.setContent('<div id="host" style="--ink:#141414;--bg:#fff;--muted:#555;--line:#bbb;--card:#eee;--accent:#086"></div>');
    await p.addScriptTag({content:src+'\nwindow.reader=LocalReader;'});
    await p.evaluate(rows=>{
      window.rows=rows;
      window.book={rows:[]};
      window.root=document.querySelector('#host').attachShadow({mode:'open'}).appendChild(document.createElement('div'));
      window.mount=()=>reader.mount(root,book,async b=>{
        if(window.fail) throw Error('private-99');
        window.book=structuredClone(b);
      },async ({signal,onProgress})=>{
        onProgress({count:117});
        if(window.stall) await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
        return window.rows;
      },()=>{ if(window.dead) throw Error('private-route'); });
      mount();
    },rows);
    const click=name=>p.getByRole('button',{name,exact:true}).first().click();
    const fits=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=330),true);
    await fn(p,click,fits);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
test('cancelling scan is atomic even if callback resolves, stale navigation blocks changes',()=>withPage(async(p,b)=>{
  await p.evaluate(()=>window.stall=true);
  await b('전체 수집');
  assert.match(await p.getByRole('status').innerText(),/117/);
  await b('수집 취소');
  assert.deepEqual(await p.evaluate(()=>book.rows),[]);
  await p.evaluate(()=>window.stall=false);
  await b('이어서 수집');
  assert.equal(await p.evaluate(()=>book.rows.length),4);
  await p.evaluate(()=>window.dead=true);
  await b('북마크');
  assert.ok(!(await p.evaluate(()=>book.rows[0].star)));
}));
test('reader keeps source inert, supports search, status folding, marks, notes and typography after reload',()=>withPage(async(p,b,fits)=>{
  await b('전체 수집');
  await fits();
  assert.equal(await p.locator('.lr-body img').count(),0);
  assert.ok(await p.getByText('기분 +1').isHidden());
  await p.getByLabel('본문과 메모 검색').fill('별빛');
  await b('검색');
  assert.equal(await p.locator('.lr-body').count(),1);
  assert.ok((await p.locator('.lr-body').innerText()).includes('<img src=x>'));
  await b('북마크');
  await p.locator('.lr-body').evaluate(el=>{
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let start;
    while((start=walker.nextNode())) if(start.data.startsWith('별빛')) break;
    const range=document.createRange(); range.setStart(start,0); range.setEnd(start,2);
    getSelection().removeAllRanges();getSelection().addRange(range);
  });
  await b('발췌');
  await b('메모');
  await p.getByLabel('메모 내용').fill('단서 ☕');
  await p.evaluate(()=>window.fail=true);
  await b('메모 저장');
  assert.equal(await p.getByLabel('메모 내용').inputValue(),'단서 ☕');
  assert.doesNotMatch(await p.getByRole('status').innerText(),/private/);
  await p.evaluate(()=>window.fail=false);
  await b('메모 저장');
  await p.locator('summary').filter({hasText:'읽기 설정'}).click();
  await p.getByLabel('글자 크기').selectOption('20');
  await b('설정 저장');
  await p.evaluate(()=>mount());
  const saved = await p.evaluate(()=>book.rows[1]);
  assert.equal(saved.star,true);
  assert.equal(saved.note,'단서 ☕');
  assert.deepEqual(saved.quotes,['별빛']);
  assert.equal(saved.text,two.text);
  assert.equal(await p.locator('.lr-body').first().evaluate(el=>getComputedStyle(el).fontSize),'20px');
  await fits();
}));
test('exports omit uncertain, unselected and private data, redact names and produce a readable EPUB',()=>withPage(async(p,b,fits)=>{
  await b('전체 수집');
  await p.getByLabel('본문과 메모 검색').fill('별빛');
  await b('검색');
  await p.locator('summary').filter({hasText:'내보내기'}).click();
  await p.getByLabel('저장 범위').selectOption('results');
  await p.getByLabel('익명화할 단어').fill('나연');
  await fits();
  for (const type of ['json','txt','epub']) {
    await p.getByLabel('파일 형식').selectOption(type);
    const [down] = await Promise.all([p.waitForEvent('download'), b('파일 저장')]).catch(async e=>{throw Error(type+' '+await p.getByRole('status').innerText()+' uuid '+await p.evaluate(()=>typeof crypto.randomUUID),{cause:e});});
    const file=await down.path();
    let content=fs.readFileSync(file,'utf8');
    if (type==='epub') {
      const script = 'import sys,zipfile,xml.etree.ElementTree as e; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None and z.namelist()[0]=="mimetype" and z.read("mimetype")==b"application/epub+zip"; [e.fromstring(z.read(n)) for n in z.namelist()[1:]]; print(" ".join(z.read(n).decode() for n in z.namelist()))';
      content=execFileSync('python3',['-c',script,file],{encoding:'utf8'});
      assert.match(content,/&lt;img/);
    }
    if(type==='json') assert.equal(JSON.parse(content).rows.length,1);
    assert.match(content,/별빛/);
    assert.doesNotMatch(content,/나연|private|다음 장면|잘린 문장|미정 원문/);
  }
}));

test('reader resumes page after reopening and recovers from deleted or edited selected versions',()=>withPage(async(p,b)=>{
  await p.evaluate(()=>window.rows=Array.from({length:36},(_,i)=>({id:'r'+i,text:'내용'+i,role:'assistant'})));
  await b('전체 수집');
  await b('다음');
  await p.evaluate(()=>mount());
  assert.equal(await p.locator('.lr-body').first().innerText(),'내용6');
  await b('북마크');
  await p.evaluate(()=>{window.rows[6].text='내용 교체';window.rows.splice(3,1);});
  await b('전체 수집');
  assert.equal(await p.locator('.lr-body').first().innerText(),'내용 교체');
  await p.getByLabel('표시 범위').selectOption('star');
  assert.equal(await p.locator('.lr-body').count(),0);
  await p.getByLabel('표시 범위').selectOption('history');
  assert.deepEqual(await p.locator('.lr-body').allInnerTexts(),['내용3','내용6']);
  await b('전체 수집');
  assert.equal(await p.evaluate(()=>book.history.length),2);
}));
test('unfinished drafts block a scan before it starts and expose where to recover the edit',()=>withPage(async(p,b)=>{
  await b('전체 수집');
  await b('메모');
  await p.getByLabel('메모 내용').first().fill('저장 전');
  await p.getByLabel('본문과 메모 검색').fill('없음');
  await b('검색');
  await p.evaluate(()=>window.stall=true);
  await b('전체 수집');
  assert.match(await p.getByRole('status').innerText(),/메모/);
  assert.equal(await p.getByLabel('메모 내용').first().inputValue(),'저장 전');
}));
test('default export excludes private annotations, partial and provisional versions, exact selection can opt in',()=>withPage(async(p,b)=>{
  await b('전체 수집');
  await b('메모');
  await p.getByLabel('메모 내용').first().fill('감춰야 할 내용');
  await b('메모 저장');
  await p.locator('summary').filter({hasText:'내보내기'}).click();
  await p.getByLabel('파일 형식').selectOption('json');
  const exported=async()=>{
    const [down] = await Promise.all([p.waitForEvent('download'),b('파일 저장')]);
    return JSON.parse(fs.readFileSync(await down.path(),'utf8')).rows;
  };
  const basic=await exported();
  assert.equal(basic.length,2);
  assert.deepEqual(basic.map(r=>r.text),[one.text,two.text]);
  assert.doesNotMatch(JSON.stringify(basic),/private|감춰야/);
  await p.getByLabel('저장 범위').selectOption('selected');
  await p.locator('article input[type=checkbox]').nth(3).check();
  await p.getByLabel('미완성·미확정도 포함').check();
  const selected=await exported();
  assert.equal(selected.length,1);
  assert.equal(selected[0].text,four.text);
  assert.equal(selected[0].provisional,true);
}));
test('old editions compare only with a matching current ID and never a neighboring reply',()=>withPage(async(p,b)=>{
  await b('전체 수집');
  await p.evaluate(()=>window.rows=[{...rows[1],text:'새로운 답변'},rows[2],rows[3]]);
  await b('전체 수집');
  await p.getByLabel('표시 범위').selectOption('history');
  const previous = p.locator('article');
  assert.equal(await previous.first().locator('summary').count(),0);
  const compare=previous.nth(1).locator('summary').filter({hasText:'현재 판본'});
  assert.equal(await compare.count(),1);
  await compare.click();
  assert.match(await previous.nth(1).innerText(),/새로운 답변/);
  await p.getByLabel('표시 범위').selectOption('confirmed');
  assert.equal(await p.locator('article').count(),1);
}));
test('HTML status remains inert and collapsed even when narrative is visible',()=>withPage(async(p,b)=>{
  await p.evaluate(()=>window.rows=[{id:'7',role:'assistant',text:'길을 걷는다.\n<details open><summary>상태</summary>숨겨진 정보<script>alert(9)</script></details>\n문 앞이다.'}]);
  await b('전체 수집');
  const body=p.locator('.lr-body');
  assert.match(await body.innerText(),/길을 걷는다/);
  assert.match(await body.innerText(),/문 앞이다/);
  assert.doesNotMatch(await body.innerText(),/숨겨진 정보/);
  await body.locator('summary').click();
  assert.match(await body.innerText(),/숨겨진 정보/);
  assert.equal(await body.locator('script').count(),0);
}));

}

{
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const source=readerCode+'\n'+tailCode;
const {merge}=Function(source+'\nreturn typeof LocalTail === "object" ? LocalTail : {};')();
const u = n=>({id:'u'+n,role:'user',text:'질문 '+n});
const a = n=>({id:'a'+n,role:'assistant',text:'답변 '+n});
const ids=b=>b.rows.map(r=>r.id);
const book={rows:[u(1),{...a(1),note:'메모'},u(2),{...a(2),provisional:true,star:true,quotes:['답변']}],
  history:[a(0)],position:'a1',preferences:{theme:'paper'},revision:'rev'};

test('first tail marks coverage incomplete and does not grant completion to pending or partial text',()=>{
  assert.equal(typeof merge,'function');
  const rows=[u(1),{...a(1),partial:true},u(2),{...a(2),provisional:true}];
  const result=merge({rows:[]},rows);
  assert.equal(result.partialHistory,true);
  assert.equal(result.rows[1].partial,true);
  assert.equal(result.rows[3].provisional,true);
  assert.equal(merge(result,rows),null);
  const more=merge(result,[a(2),u(3),a(3)]);
  assert.equal(more.partialHistory,true);
  assert.equal(more.rows[3].provisional,false);
});
test('advancing window preserves the complete prefix, bookmarks, position, lifetime history and input immutability',()=>{
  const before=structuredClone(book);
  const next=merge(book,[u(2),a(2),u(3),{...a(3),provisional:true}]);
  assert.deepEqual(book,before);
  assert.notEqual(book,next);
  assert.deepEqual(ids(next),['u1','a1','u2','a2','u3','a3']);
  assert.equal(next.rows[1].note,'메모');
  assert.equal(next.rows[3].star,true);
  assert.deepEqual(next.rows[3].quotes,['답변']);
  assert.equal(next.rows[3].provisional,false);
  assert.deepEqual(next.history,[a(0)]);
  assert.equal(next.position,'a1');
  assert.deepEqual(next.preferences,book.preferences);
  assert.equal(!!next.partialHistory,false);
  assert.equal(merge(next,next.rows.slice(-3)),null);
});
test('edit or reroll archives the exact old annotated edition without attaching it to the replacement',()=>{
  for(const replacement of [{...a(2),text:'바뀐 내용'},a('new')]){
    const result=merge(book,[u(2),replacement,u(3),a(3)]);
    assert.equal(result.rows[3].text,replacement.text);
    assert.equal(result.rows[3].star,undefined);
    assert.deepEqual(result.history,[a(0),book.rows[3]]);
    const reverted=merge(result,[u(2),a(2),u(3),a(3)]);
    assert.equal(reverted.rows[3].star,true);
    assert.equal(reverted.history.length,2);
    assert.equal(reverted.history[1].text,replacement.text);
  }
});
test('removed answer between shared rows leaves the active list and remains archived',()=>{
  const result=merge(book,[u(1),u(2),a(2),u(3),a(3)]);
  assert.deepEqual(ids(result),['u1','u2','a2','u3','a3']);
  assert.deepEqual(result.history,[a(0),book.rows[1]]);
});
test('first shared ID may be edited when a subsequent exact match fixes the order',()=>{
  const result=merge(book,[{...a(1),text:'수정됨'},u(2),a(2)]);
  assert.deepEqual(ids(result),['u1','a1','u2','a2']);
  assert.equal(result.rows[1].text,'수정됨');
  assert.equal(result.history[1].note,'메모');
});
test('a wider window can safely extend the beginning of a known partial history',()=>{
  const result=merge({rows:[u(2),a(2)],partialHistory:true},[u(1),a(1),u(2),a(2),u(3),a(3)]);
  assert.deepEqual(ids(result),['u1','a1','u2','a2','u3','a3']);
  assert.equal(result.partialHistory,true);
});
test('an unsafe, stale or ambiguous window cannot replace current history',()=>{
  const before=structuredClone(book);
  for(const rows of [
    [],null, [u(8),a(8)], [a(0),u(5)], [{...a(2),text:'모든 본문 변경됨'},u(4),a(4)],
    [u(2),a(2),u(2)], [a(1),u(1),u(2),a(2)], [u(1),a(1)], [a(1),u(9),a(9)],
    [u(2),{...a(2),role:'user'}], [u(2),{...a(2),text:''}], [a(2),{}], [null],
    [a('unknown'),u(2),a(2)]
  ]) assert.equal(merge(book,rows),null,JSON.stringify(rows));
  assert.deepEqual(book,before);
});
test('repeat observation and status-only transitions do not duplicate old editions',()=>{
  assert.equal(merge(book,[u(2),{...a(2),provisional:true}]),null);
  const next=merge(book,[u(2),a(2)]);
  assert.equal(next.rows[3].provisional,false);
  assert.deepEqual(next.history,[a(0)]);
  assert.equal(merge(next,[u(2),a(2)]),null);
});
test('a fresh turn after a removed final reply archives it, a truncated window alone cannot',()=>{
  assert.equal(merge(book,[u(1),a(1),u(2)]),null);
  const result=merge(book,[u(1),a(1),u(2),u(3),a(3)]);
  assert.ok(result);
  assert.deepEqual(ids(result),['u1','a1','u2','u3','a3']);
  assert.equal(result.history[1].star,true);
});

}

{
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {test} = require('node:test');
let vault;
{
  const source=backupCode;
  vault=Function(source+'\nreturn LocalBackup;')();
}
const data={version:1,scope:'private-room',cards:[{title:'야경',text:'유성우 ☄️🌌\n속삭임'}],versions:[]};
const password='  봄날의 밤과 바다 🏞️  ';
const format='wish-cards-aes-gcm-v1';
let sample;
test('encrypted object round trips after disk serialization, no cleartext metadata',async()=>{
  sample=await vault.seal(data,password);
  assert.deepEqual(Object.keys(sample).sort(),['ciphertext','format','iv','salt']);
  assert.equal(sample.format,format);
  assert.equal(Buffer.from(sample.iv,'base64').length,12);
  assert.equal(Buffer.from(sample.salt,'base64').length,16);
  const file=JSON.stringify(sample);
  assert.doesNotMatch(file,/private-room|봄날|유성우/);
  assert.deepEqual(await vault.open(JSON.parse(file),password),data);
});
test('each seal produces a fresh salt and nonce',async()=>{
  const other=await vault.seal(data,password);
  assert.notEqual(sample.iv,other.iv);
  assert.notEqual(sample.salt,other.salt);
  assert.notEqual(sample.ciphertext,other.ciphertext);
});
test('incorrect password and modified authenticated data fail with the same safe message',async()=>{
  const changed={...sample,ciphertext:(sample.ciphertext.startsWith('A')?'B':'A')+sample.ciphertext.slice(1)};
  const a=await vault.open(sample,password.trim()).catch(err=>err);
  const b=await vault.open(changed,password).catch(err=>err);
  assert.ok(a instanceof Error && b instanceof Error);
  assert.equal(a.message,b.message);
  assert.doesNotMatch(a.message,/private-room|봄날|유성우/);
});
test('reject unexpected envelope, extra fields and malformed encoding',async()=>{
  for(const item of [null,[],{},data,{...sample,format:'unknown'},{...sample,rounds:1},{...sample,salt:''},
    {...sample,iv:'x'.repeat(20)},{...sample,salt:'='.repeat(24)},{...sample,ciphertext:'QQ=='},
    {...sample,ciphertext:'A'.repeat(24_010_000)},{...sample,ciphertext:'\n'+sample.ciphertext.slice(1)}])
    await assert.rejects(vault.open(item,password));
});
test('reject empty, oversized and malformed passwords and nonobject or oversized payloads',async()=>{
  for(const p of [null,33,'','1234567','         ','x'.repeat(1025),'abcdefghi\ud800'])
    await assert.rejects(vault.seal(data,p));
  for(const item of [null,[],'text',{text:'a'.repeat(6_010_000)}])await assert.rejects(vault.seal(item,password));
});
test('full six million Korean UTF-16 units fit in the UI file budget',async()=>{
  const book={text:'한'.repeat(6_000_000)};
  const file=JSON.stringify(await vault.seal(book,password));
  assert.ok(file.length<=24_010_000);
  const result=await vault.open(JSON.parse(file),password);
  assert.ok(result.text===book.text);
});
if (process.env.AD_CHROME) test('Node and Chromium Web Crypto can open each other’s backups offline',async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.AD_CHROME,headless:true});
  try {
    const page=await browser.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Local fixture</title>'}));
    await page.goto('https://localhost/');
    await page.addScriptTag({content:backupCode});
    const other=await page.evaluate(async({file,pass})=>{
      const backup=await LocalBackup.open(file,pass);
      return LocalBackup.seal(backup,pass);
    },{file:sample,pass:password});
    assert.deepEqual(await vault.open(other,password),data);
  } finally { await browser.close(); }
});

}
