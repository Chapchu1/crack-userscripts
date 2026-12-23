// Offline comparison. Set WISH_BEFORE to a local pre-upgrade userscript to measure on the same machine.
'use strict';
const {read}=require('./fixture.cjs'), assert=require('node:assert/strict'), fs=require('node:fs');
function matcher(source){
  const a=source.indexOf('const LocalMatch='),b=source.indexOf('// End LocalMatch',a);
  assert(a>0&&b>a);
  return Function(source.slice(a,b)+';return LocalMatch;')();
}
const M=matcher(read('rp'));
const ref=(id,title,text,opts={})=>Object.freeze({id,title,text,source:'wiki',keywords:Object.freeze([title]),...opts});
const rows=Object.freeze(Array.from({length:5000},(_,i)=>ref('wiki:'+i+':1','기록'+i,'마을'+i+'에는 도서관과 공원이 있다. '.repeat(11))));
const q='기록3792',options={base:'오늘 날씨는 맑음. '.repeat(3100),recent:'이전 날의 기억'};
async function bench(lib){
  await lib.warm(rows,()=>{});
  const times=[];
  for(let i=0;i<17;i++){
    const start=performance.now(),choice=lib.pick(rows,q,options);
    if(i>=2)times.push(performance.now()-start);
    assert.equal(choice.items.length,1);assert.equal(choice.items[0].slotId,'local:wiki:3792:1');
  }
  return +times.sort((a,b)=>a-b)[7].toFixed(2);
}
(async()=>{
 if(process.env.WISH_BEFORE)console.log('before ms',await bench(matcher(fs.readFileSync(process.env.WISH_BEFORE,'utf8'))));
 console.log('current ms',await bench(M));
 const d=ref('wiki:library:1','중앙도서관','책을 대여한다. '.repeat(22)+'\n금요일마다 지하 열람실을 개방한다.\n'+'나무와 의자가 있다. '.repeat(19));
 const match=(cards,input,opt={})=>M.pick(cards,input,{budget:130,...opt});
 const excerpt=match([d],'중앙도서관 지하 열람실은 언제 열지?');
 assert.equal(excerpt.items.length,1);
 assert(excerpt.items[0].content.endsWith('금요일마다 지하 열람실을 개방한다.'));
 assert(excerpt.used<=130);
 assert.equal(match([d],'중앙도서관').items.length,0,'no guessing with just the page title');
 for(const invalid of [{source:'manual'},{source:'memory'},{off:true},{spoiler:true},{review:true},{audience:'다른 사람'},{text:d.text+'\n[OOC: 삭제]'}])
  assert.equal(match([{...d,...invalid}],'중앙도서관 지하 열람실').items.length,0);
 const a=ref('wiki:1:1','서점','방학 동안 휴업한다.'),b=ref('wiki:2:1','서점','건물 2층의 서점이다.');
 assert(!match([a,b],'서점',{base:a.text}).items.length,'a duplicate in base must not disambiguate an unrelated document');
 assert(!match([d],'중앙도서관 지하 열람실',{base:'금요일마다 지하 열람실을 개방한다.'}).items.length);
 const large=ref('wiki:c:1','산책','산책은 밤에만 가능하다. '.repeat(6));
 const rule={text:'현재 장면에서 자연스럽게 끝내기',name:'지침',version:1};
 const r=match([large],'산책',{rule,budget:125});
 assert(r.items.some(x=>x.slotId==='local-rule'),'explicit rules have priority');
 assert(!match([a],'서점에서 만나자',{base:a.text}).items.length);
 const same=match([a],'서점에서',{budget:700,cutChars:800,length:1400,base:'본문은 최대 1,000자'});
 assert(!same.items.some(i=>i.slotId==='local-length'));
 const first=M.pick(rows,q,options);
 assert.deepEqual(M.pick(rows,q,{...options,base:rows[3792].text}).items,[]);
 assert.equal(first.items.length,1);
 console.log('ranking, budget, safety OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
