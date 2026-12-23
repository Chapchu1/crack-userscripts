'use strict';
// Synthetic names, addresses and room data only. Exercise both real selectors
// plus the proposal and confirmation path without an API key or server writes.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {browser,page,run} = require('./fixture.cjs');

test('independent status panel and residence review', async t => {
    const b = await browser();
    try {
        const p = await page(b);
        await p.context().setOffline(true);
        await run(p,'rp',undefined,s=>s.replace('WSUITE.coreRefiner=',
            'window.checkHomes={settings,selectHybridReview,normalizeReviewResult,protectReviewPresentation,reviewExceptionKey,reviewPresentationRules,correctionIssueGroups,applyReplacements,mergeResidenceReview:typeof mergeResidenceReview==="function"?mergeResidenceReview:null};$&'));
        await p.waitForFunction(()=>rp.state.routeReady && window.checkHomes);
        const results = await p.evaluate(async()=>{
            const r=checkHomes,checks=[];
            const check=(label,value)=>checks.push([label,!!value]);
            const pc={group:'character',isUser:true,title:'USER',content:'거주지 한빛마을'};
            const npc={group:'character',title:'서린',content:'거주지 오피스텔'};
            const line='🔥 서린 | ( - ᴗ - ) 한빛마을 자기 집, 통창 닫고 음악을 껐다.';
            const text='*문을 닫았다.*\n~~~INFO\n📍 지하철역\n'+line+'\n🎬 민호 | 자기 집, 낮잠\n~~~';
            const pick=async (content=text,slots=[pc,npc],extra={},mode='fast',history='다녀올게.')=>{
                const snapshot={room:{slots,loreConfig:{semanticEnabled:false},...extra},activePacks:[],cognition:{actors:[],facts:[]}};
                const target={id:'t',content,role:'assistant',raw:{branchId:'main'}};
                const messages=[{id:'u',role:'user',content:history},target];
                return await r.selectHybridReview(snapshot,messages,target,'',mode);
            };
            const fast=await pick(),basic=await pick(text,[pc,npc],{},'basic');
            for(const [mode,result] of [['fast',fast],['basic',basic]])
                check(mode+' retrieves both profiles',JSON.stringify(result.candidates).includes('오피스텔')&&JSON.stringify(result.candidates).includes('한빛마을'));
            if(!r.mergeResidenceReview)return checks;
            const merge=(src,selection,result={verdict:'PASS',replacements:[]})=>r.mergeResidenceReview(src,result,selection.homeChecks);
            const apply=(src,selection)=>r.applyReplacements(src,merge(src,selection));
            const proposal=merge(text,fast);
            const corrected=text.replace('한빛마을 자기 집','자기 집(오피스텔)');
            check('local proposal after PASS preserves unrelated rows, prose and fences',apply(text,fast)===corrected);
            check('local proposal requires human approval',proposal.issues?.[0]?.autoApplyEligible===false&&proposal.replacements[0]?.autoApplyEligible===false);
            const other=r.normalizeReviewResult({verdict:'RESPONSE_ERROR',issues:[{category:'facts',verdict:'RESPONSE_ERROR',severity:'confirmed',reason:'다른 오류',replacements:[{from:'문을 닫았다',to:'문을 열었다'}]}]});
            const mixed=merge(text,fast,other);
            check('prose and panel corrections stay independent',r.correctionIssueGroups(text,mixed).length===2&&r.applyReplacements(text,mixed)===corrected.replace('닫았다','열었다'));
            check('no overlap with model corrections',merge(text,fast,proposal).replacements.length===1);
            const exempt=[{room:'room',match:r.reviewExceptionKey(proposal.issues[0])}];
            check('room exceptions respected',r.protectReviewPresentation(text,proposal,'',exempt,'room').verdict==='PASS');
            for(const verdict of ['AMBIGUOUS','MEMORY_STALE'])check(verdict+' preserved',merge(text,fast,{verdict}).verdict===verdict);
            for(const [label,content,slots,extra,history] of [
                ['visiting',text.replace('자기 집','친구 집 방문')],['guest',text.replace('음악을 껐다','친구를 방문했다')],
                ['joint household',text.replace('음악을 껐다','동거 중')],['new move',text,undefined,{},'서린이 한빛마을로 이사했다.'],
                ['quote','“'+line+'”'],['unrelated code','~~~js\n'+line+'\n~~~'],['different actor',text.replace('서린','서린이모')],
                ['missing profile',text,[pc]],['not a residence',text,[pc,{...npc,content:'현재 위치 오피스텔'}]],
                ['conflict',text,[pc,npc,{...npc,content:'거주지 해솔빌라'}]],['inactive',text,[pc,{...npc,enabled:false}]],
                ['wrong timeline',text,[pc,{...npc,timeline:'외전'}]],['future source',text,[pc,{...npc,sourceMessageId:'t'}]],
                ['other branch',text,[pc,{...npc,branchId:'branch2'}]],['disabled memo',text,[pc],{userCanonMemos:[{enabled:false,text:'서린은 오피스텔에 산다.'}]}]
            ])check(label+' unchanged',apply(content,await pick(content,slots,extra,'fast',history))===content);
            const plain='[INFO]\n'+line;
            const memos={userCanonMemos:[{text:'한빛마을은 우리 집이다. 서린은 오피스텔에 산다.'}]};
            check('explicit USER correction and bracketed INFO',apply(plain,await pick(plain,[],memos))!==plain);
            const tagged=text.replaceAll('~~~','```').replaceAll('INFO','HUD');
            check('alias and fenced HUD',apply(tagged,await pick(tagged,[pc,{...npc,title:'김서린',aliases:['서린']}]))!==tagged);
            check('unique given name',apply(text,await pick(text,[pc,{...npc,title:'김서린'}]))===corrected);
            check('ambiguous name unchanged',apply(text,await pick(text,[pc,{...npc,title:'김서린'},{...npc,title:'박서린'}]))===text);
            for(const [label,content] of [
                ['door is not a visit',text.replace('문을 닫았다','방문을 닫았다')],
                ['other guest row',text.replace('자기 집, 낮잠','친구 집 방문 중')],
                ['other actor quoted in later activity',text.replace('음악을 껐다.',"공지에서 '모임' 삭제")],
                ['unlabelled fence with panel header',text.replace('~~~INFO','~~~\n[INFO]')]
            ])check(label,apply(content,await pick(content))===content.replace('한빛마을 자기 집','자기 집(오피스텔)'));
            for(const field of ['거주지는 오피스텔이다.','주거지: 오피스텔','오피스텔에 거주 중','오피스텔 거주'])
                check('profile field '+field,apply(text,await pick(text,[pc,{...npc,content:field}]))===corrected);
            for(const [label,content,history] of [
                ['visiting in prose',text.replace('문을 닫았다','서린은 친구 집을 방문했다')],
                ['recent stay',text,'서린은 한빛마을에 머물고 있다.'],
                ['unrelated code with INFO label',text.replace('~~~INFO','~~~js\n[INFO]')],
                ['uncertain claim',text.replace('자기 집,','자기 집인가?,')],
                ['reported home',text.replace('자기 집,','자기 집, 착각한 것 같았다,')]
            ])check(label+' unchanged',apply(content,await pick(content,undefined,{},'fast',history))===content);
            const direct=await pick(text,[],{},'fast','[OOC: 한빛마을은 우리집이야. 서린은 오피스텔에 산다.]');
            check('explicit recent OOC correction',apply(text,direct)===corrected);
            const subject={subject:'김서린',kind:'knowledge',text:'거주지: 오피스텔',visibility:'public',knowers:['김서린']};
            const profile={wishSuite:{cards:[subject]},speechRelations:[{speaker:'서린',target:'민호'}]};
            const decorated=text.replace('~~~INFO','~~~text\n🍀 INFO');
            check('subject card, decorated header, short name and speech entry',apply(decorated,await pick(decorated,[pc],profile))===
                decorated.replace('한빛마을 자기 집','자기 집(오피스텔)'));
            const parenthetical=text.replace('한빛마을 자기 집','자기 집(한빛마을)');
            check('alternate home label uses the same correction',apply(parenthetical,await pick(parenthetical,[pc],profile))===corrected);
            const secret={wishSuite:{cards:[{...subject, visibility:'restricted'}]}};
            check('restricted card is not a public correction',apply(text,await pick(text,[pc],secret))===text);
            const pin={wishSuite:{residences:[{name:'서린',place:'오피스텔',timeline:'기본 시간선'}]}};
            check('pinned residence corrects an obsolete profile',apply(text,await pick(text,[pc,{...npc,content:'거주지 한빛마을'}],pin))===corrected);
            const card={person:'민호',status:'knows',fact:'서린은 오피스텔에 산다.'};
            check('person in fact, not person holding knowledge',apply(text,await pick(text,[pc],{knowledgeCards:[card]}))===corrected);
            check('unconfirmed belief',apply(text,await pick(text,[pc],{knowledgeCards:[{...card,status:'suspects'}]}))===text);
            const otherPanel=text.replace('🎬 민호 | 자기 집','🎬 민호 | 한빛마을 자기 집');
            const multi=merge(otherPanel,await pick(otherPanel,[pc,npc,{...npc,title:'민호',content:'거주지 단독주택'}]));
            check('two actors in one status block stay separate',r.correctionIssueGroups(otherPanel,multi).length===2);
            check('location checks covered in active contract',r.reviewPresentationRules().includes('residence'));
            r.settings.reviewTopics.presence=false;
            check('disabled presence topic',apply(text,await pick())===text);
            return checks;
        });
        for(const [label,ok] of results)await t.test(label,()=>assert.ok(ok,label));
        assert.ok(results.length>20,'local guard missing');
        assert.deepEqual(p.errors,[]);
    } finally { await b.close(); }
});
