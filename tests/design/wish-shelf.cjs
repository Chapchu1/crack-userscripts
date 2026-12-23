// Real Wish code, offline GM storage. No server account or real conversations.
'use strict';
const {browser,page,run,read}=require('./fixture.cjs');
const assert=require('node:assert/strict');
assert.ok(read('rp').includes('const LocalShelf ='), 'missing account bookshelf');
async function check(b) {
  const p=await page(b,{width:320,height:759});
  p.setDefaultTimeout(6000);
  await p.context().setOffline(true);
  try {
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);',
      '$& window.books={S:LocalShelf,L:WishLocal,open:()=>openLocalPanel(4)};'));
    await p.waitForFunction(()=>rp.state.routeReady);
    const checked=await p.evaluate(async()=>{
      const {S,L}=books, room=rp.state.currentRoom, sc=await L.scope(room);
      let n=0;
      const verify=(ok,reason)=>{if(!ok)throw Error(reason);n++;};
      const testBook=(text,revision='old')=>({revision,rows:[{id:1,role:'user',text:'기차역'},
        {id:2,role:'assistant',text,star:true,note:'봄날',partial:true}],history:[{id:'past',role:'user',text:'이전 판본 제외'}]});
      const current=sc.key+':book',original=JSON.stringify(testBook('현재 방 본문'));
      GM_setValue(current,original);
      await S.visit(room);
      const own=(await S.list(sc));
      verify(own.length===1&&own[0].key===sc.key,'visit migrates known room');
      verify(GM_getValue(current)===original,'old book was not rewritten');
      const revived=testBook('이전 버전에서 갱신','newer');
      GM_setValue(current,JSON.stringify(revived));S.sync(sc,L.load(sc,'book'));
      verify((await S.list(sc))[0].revision==='newer','older tab metadata repaired without changing the name');
      const saved=await L.write(sc,L.load(sc,'book'),testBook('다시 저장'),'book');
      verify((await S.list(sc))[0].revision===saved.revision,'verified save indexes');
      const other=async(id,part,title,body)=>{
        const path='/stories/'+'d'.repeat(24)+'/episodes/'+id;
        const key=await sc.bookKey(path,part,id);
        const scope={...sc,path,chatId:id,part,key,branched:part!=='[]',storyId:'d'.repeat(24),room:{chatId:id,label:title}};
        const book=testBook(body,crypto.randomUUID());
        GM_setValue(key+':book',JSON.stringify(book));S.track(scope,book);return scope;
      };
      const a=await other('a'.repeat(24),'[]','여름 산책','물결이 인다. <img src="bad">');
      const c=await other(a.chatId,'[["forkId","other"]]','여름 산책','분기의 답변');
      const entries=await S.list(sc);
      verify(entries.length===3&&a.key!==c.key,'two branches kept apart');
      verify(!JSON.stringify(entries).includes('물결이'),'no conversation in index');
      const prefix='wish-local-shelf-v1:', keys=GM_listValues().filter(x=>x.startsWith(prefix));
      const first=keys.find(x=>x.endsWith(a.key.split(':')[1]));
      verify(first&&keys.length===3,'one metadata key per book');
      const raw=GM_getValue(first), bad={...JSON.parse(raw),part:c.part};
      GM_setValue(first,JSON.stringify(bad));
      verify((await S.list(sc)).length===2,'reject wrong branch before listing');
      GM_setValue(first,raw);
      document.cookie='access_token=other-guest; path=/';
      const guest=await L.scope(room);
      verify(!(await S.list(guest)).length,'session isolated');
      GM_setValue(first.replace(sc.rulesKey.split(':')[1],guest.rulesKey.split(':')[1]),raw);
      verify(!(await S.list(guest)).length,'forged foreign entry');
      let failed=false;try{await S.list(sc);}catch{failed=true;}
      verify(failed,'old account guard');
      document.cookie='access_token=offline-test; path=/';
      const gmSet=window.GM_setValue;
      window.GM_setValue=(k,v)=>{if(k.startsWith(prefix))throw Error('quota');return gmSet(k,v);};
      const next=await L.write(sc,saved,testBook('용량 시험'),'book');
      verify(L.load(sc,'book').revision===next.revision,'book survives catalog write error');
      window.GM_setValue=gmSet;
      S.track(sc,next);
      const reads=books.reads=[],read=window.GM_getValue;
      window.GM_getValue=(k,d)=>{if(k.endsWith(':book'))reads.push(k);return read(k,d);};
      window.GM_removeValueChangeListener=undefined;
      const add=window.GM_addValueChangeListener;
      window.GM_addValueChangeListener=(k,...rest)=>{if(k===a.key+':book')books.leak=true;return add(k,...rest);};
      books.other=a;books.sc=sc;books.first=first;books.current=current;
      books.before=JSON.stringify(dbGM);
      return n;
    });
    const dialog=p.locator('#wish-local-rp');
    const click=label=>dialog.getByRole('button',{name:label,exact:true}).tap();
    await p.evaluate(()=>books.open());
    await dialog.getByText('여름 산책',{exact:true}).first().waitFor();
    assert(!await p.evaluate(()=>books.reads.includes(books.other.key+':book')),'other bodies loaded during listing');
    if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/wish-shelf.png',scale:'css'});
    assert.equal(await dialog.locator('.inside').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    await dialog.getByLabel('책 종류').selectOption({label:'분기'});
    assert.equal(await dialog.getByText('여름 산책',{exact:true}).count(),1);
    await dialog.getByLabel('책 종류').selectOption({label:'전체'});
    await dialog.getByPlaceholder('작품·방 이름 검색').fill('다른 제목');
    await click('책 찾기');
    assert.equal(await dialog.getByText('여름 산책',{exact:true}).count(),0);
    await dialog.getByPlaceholder('작품·방 이름 검색').fill('여름');
    await click('책 찾기');
    const other=dialog.locator('[data-shelf-entry="main"]').filter({hasText:'여름 산책'});
    await other.getByRole('button',{name:'읽기'}).tap();
    await dialog.getByText('물결이 인다.',{exact:false}).waitFor();
    assert.equal(await dialog.locator('img').count(),0);
    const body=dialog.locator('.inside');
    assert(!/분기의 답변|이전 판본 제외/.test(await body.innerText()));
    assert.equal(await body.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/wish-shelf-read.png',scale:'css'});
    await dialog.getByPlaceholder('본문·메모 검색').fill('봄날');
    await click('본문 찾기');
    assert(!(await body.innerText()).includes('기차역'));
    const changed=await p.evaluate(()=>{
      const before=JSON.parse(books.before);
      return Object.keys({...before,...dbGM}).filter(k=>k.startsWith('wish-local-')&&before[k]!==dbGM[k]);
    });
    assert.deepEqual(changed,[],'read-only viewer must never write to books');
    assert(!(await p.evaluate(()=>books.leak)),'no listener without matching remove grant');
    await p.evaluate(()=>GM_setValue(books.first,JSON.stringify({...JSON.parse(GM_getValue(books.first)),revision:'changed'})));
    await dialog.getByText(/책장이 바뀌었어요/).waitFor();
    assert(!(await body.innerText()).includes('물결이'));
    await click('목록으로');
    await other.waitFor();
    await p.evaluate(()=>GM_deleteValue(books.other.key+':book'));
    await other.getByRole('button',{name:'읽기'}).tap();
    assert(!(await body.innerText()).includes('물결이'));
    await p.evaluate(()=>{GM_deleteValue(books.current);books.S.forget(books.sc);});
    assert(await p.evaluate(async()=>!(await books.S.list(books.sc)).some(x=>x.key===books.sc.key||x.key===books.other.key)));
    assert.deepEqual(p.errors,[]);
    console.log('Shelf checks OK',checked,'storage, branch, account + mobile search and read-only UI');
  }finally {await p.close();}
}
(async()=>{const b=await browser();try{await check(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
