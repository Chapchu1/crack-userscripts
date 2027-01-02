'use strict';
const assert = require('node:assert/strict');
const {browser,page,run,C,R} = require('./fixture.cjs');

async function ruleDrafts(b,story) {
    const key='WISH_RP_default_extra_preset_v1';
    const p=await page(b,{width:story?390:320,height:740,path:story?'/stories/'+C+'/episodes/'+R:undefined});
    try {
        await p.context().setOffline(true);
        await p.emulateMedia({reducedMotion:story?'no-preference':'reduce',colorScheme:'light'});
        p.setDefaultTimeout(12000);
        const preset=JSON.stringify({items:Array.from({length:8},(_,i)=>({
            id:'preset-1234567'+i,title:i===7?'지침3':'진행 '+i,enabled:i<2||i===7,content:'원래 내용 '+i
        }))});
        await p.evaluate(([key,preset])=>{
            localStorage[key]=preset;
            document.body.dataset.theme='light';document.documentElement.classList.remove('dark');
        },[key,preset]);
        await run(p,'rp',undefined,src=>src.replace('WUI=createWishUI(WUI_ADAPTER);',
            '$& window.ruleTest={APP,saveRoom};'));
        await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
        await p.evaluate(async()=>{
            const r=rp.state.currentRoom;
            const slots=r.slots.filter(x=>x.group==='extra');
            slots[1].enabled=false;slots[2].enabled=true;
            Object.assign(slots[7],{title:'지침4',content:'새 원문'+'나'.repeat(11006)});
            await ruleTest.saveRoom(r);
        });
        const snapshot=()=>p.evaluate(async key=>{
            const r=rp.state.currentRoom;
            const stored=await new Promise((ok,err)=>{
                const q=rp.state.db.transaction(ruleTest.APP.storeName).objectStore(ruleTest.APP.storeName).get(r.chatId);
                q.onsuccess=()=>ok(q.result);q.onerror=()=>err(q.error);
            });
            const view=x=>x.slots.filter(s=>s.group==='extra');
            return {room:view(r),stored:view(stored),raw:localStorage[key]};
        },key);
        const tap=act=>p.locator('[data-act="'+act+'"]').last().tap();
        const dlg=p.locator('.m3-dialog:not(.m3-leaving)').last();
        const none=()=>p.locator('.m3-dialog').first().waitFor({state:'hidden'});
        const title=dlg.locator('input[data-bind$=".title"]').first();
        const body=dlg.locator('[data-rule-editor-content]');
        const shot=async label=>{
            if(!process.env.AD_SCREENSHOTS)return;
            await p.waitForTimeout(360);
            await p.screenshot({path:process.env.AD_SCREENSHOTS+'/rules-'+(story?'story':'character')+'-'+label+'.png',scale:'css'});
        };
        await p.locator('.m3-bottomnav [data-arg=memory]').tap();
        await p.locator('[data-act=memoryGroup][data-arg=rules]').tap();
        let before=await snapshot();
        // Replay an activation queued after commit, while the closing sheet is still mounted.
        const saveOnce=async act=>{
            const button=dlg.locator('[data-act="'+act+'"]:enabled');
            await button.evaluate((b,{key,story})=>{
                const set=Storage.prototype.setItem;
                ruleTest.writes=0;ruleTest.replayed=false;
                Storage.prototype.setItem=function(k,v){
                    if(k===key)ruleTest.writes++;
                    return set.call(this,k,v);
                };
                ruleTest.restore=()=>{Storage.prototype.setItem=set;};
                if(!story){b.click();b.click();return;}
                const dialog=b.closest('.m3-dialog');
                const observer=new MutationObserver(()=>{
                    if(dialog.classList.contains('m3-leaving')){
                        observer.disconnect();ruleTest.replayed=true;b.click();
                    }
                });
                observer.observe(dialog,{attributes:true,attributeFilter:['class']});
                b.click();
            },{key,story});
            await none();
            const result=await p.evaluate(()=>{ruleTest.restore();return [ruleTest.replayed,ruleTest.writes];});
            // A room may save its delivery state too. Check the added slot below.
            assert.deepEqual(result,[story,act==='psSave'?1:0],act+' shared preset writes');
        };
        // Two eight-item lists. The last rule kept its ID but its title and text changed.
        await tap('presets');await dlg.locator('[data-act=psOpenGroup]').waitFor();
        const comparison=dlg.locator('.m3-rule-compare');
        await shot('list');
        assert.match(await dlg.locator('.m3-rule-line').first().innerText(),/이 방.*지침4/);
        assert.match(await dlg.locator('.m3-preset-choice .m3-rule-line').innerText(),/프리셋.*지침3/);
        await tap('psOpenGroup');await title.waitFor();
        await shot('edit');
        assert.match(await comparison.innerText(),/이 방.*지침4/);
        assert.match(await comparison.innerText(),/프리셋.*지침3/);
        assert.equal(await dlg.locator('[data-act=psSave]').innerText(),'프리셋 저장');
        await tap('psLoad');await tap('cfOk');
        await dlg.locator('.m3-preset input[aria-label="지침 8 제목"]').waitFor();
        assert.equal(await dlg.locator('.m3-preset textarea').last().inputValue(),before.room[7].content);
        assert.match(await comparison.innerText(),/프리셋.*지침4/);
        assert.deepEqual(await snapshot(),before);
        await p.keyboard.press('Escape');await none();
        assert.deepEqual(await snapshot(),before,'import is only a draft');
        await tap('presets');await tap('psOpenGroup');await tap('psLoad');await tap('cfOk');
        await saveOnce('psSave');
        const imported=await snapshot();
        assert.deepEqual(imported.stored,before.stored);
        assert.deepEqual(JSON.parse(imported.raw).items.map(x=>x.enabled),before.room.map(x=>x.enabled));
        assert.equal(JSON.parse(imported.raw).items[7].content,before.room[7].content);
        await tap('presets');await tap('psOpenGroup');await title.waitFor();
        assert.equal(await dlg.locator('.m3-preset textarea').last().inputValue(),before.room[7].content);
        await dlg.locator('.m3-preset input[type=text]').last().fill('긴제목'.repeat(32));
        await dlg.locator('.m3-preset .m3-toggle').nth(3).tap();
        await p.waitForFunction(()=>document.querySelector('.m3-rule-compare')?.textContent.includes('진행 3'));
        assert(await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll('.m3-rule-compare,.m3-dialog-body,footer')].every(x=>x.scrollWidth<=x.clientWidth+1)));
        await p.keyboard.press('Escape');await none();
        assert.deepEqual(await snapshot(),imported);
        before=imported;
        await tap('xNew');await body.waitFor();
        await shot('empty');
        assert.deepEqual(await snapshot(),before,'opening a new rule must not write a slot');
        await title.fill('취소할 지침');await body.fill('미저장');
        await p.keyboard.press('Escape');await none();
        assert.deepEqual(await snapshot(),before);
        await tap('xNew');await body.waitFor();
        const enabled=dlg.locator('.m3-toggle input[data-bind$=".enabled"]');
        assert.equal(await body.inputValue(),'');
        assert(await enabled.isChecked());
        assert(await dlg.locator('[data-act=eSave]').isDisabled());
        await title.fill('직접 끈 지침');await body.fill('이번 방의 별도 지침');
        await dlg.locator('.m3-toggle').tap();
        await shot('new');
        assert(!await enabled.isChecked());
        assert.match(await dlg.locator('.m3-toggle').innerText(),/주입하지 않/);
        // Abort the room write itself and retry the same draft.
        await p.evaluate(()=>{
            const put=IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put=function(v,...args){
                if(this.name===ruleTest.APP.storeName&&v.slots?.some(x=>x.title==='직접 끈 지침')){
                    IDBObjectStore.prototype.put=put;
                    this.transaction.abort();ruleTest.aborted=true;return;
                }
                return put.call(this,v,...args);
            };
        });
        await tap('eSave');await p.waitForFunction(()=>ruleTest.aborted);
        await p.locator('.m3-toast').first().waitFor();
        assert.deepEqual(await snapshot(),before);
        assert.equal(await body.inputValue(),'이번 방의 별도 지침');
        assert(!await enabled.isChecked());
        await saveOnce('eSave');
        const saved=await snapshot();
        assert.deepEqual(saved.room,saved.stored);
        assert.deepEqual(saved.room.slice(0,-1),before.room);
        assert.equal(saved.room.at(-1).title,'직접 끈 지침');
        assert.equal(saved.room.at(-1).enabled,false);
        assert.equal(saved.raw,imported.raw);
        await tap('xEdit');await body.fill('직접 수정');await tap('eSave');await none();
        assert.equal((await snapshot()).stored.at(-1).enabled,false);
        await tap('xNew');await body.fill('방 이동 후 저장 금지');
        await dlg.locator('[data-act=eSave]:enabled').waitFor();
        await p.evaluate(()=>{
            const url=location.href,save=rp.WUI_ADAPTER.save;
            rp.WUI_ADAPTER.save=async function(...args){
                try{return await save.apply(this,args);}finally{history.replaceState({},'',url);}
            };
            history.pushState({},'',location.pathname+'?branchId=other');
            document.querySelector('.m3-sheet [data-act=eSave]').click();
        });
        await p.locator('.m3-toast').filter({hasText:/방 또는 복원/}).first().waitFor();
        assert.equal((await snapshot()).stored.length,9);
        assert.equal(await body.inputValue(),'방 이동 후 저장 금지');
        assert.deepEqual(p.errors,[]);
        console.log(story?'story':'character','new rule draft, cancellation, transaction rollback, retry, double save and branch guard OK');
    } finally {await p.close();}
}

async function test(b,story) {
    const kind=story?'extra':'character', item=story?'지침':'캐릭터';
    const save=story?'프리셋 저장':'저장',saveApply=story?'저장 후 적용':'저장';
    const key='WISH_RP_default_'+kind+'_preset_v1';
    const p=await page(b,{width:story?390:320,height:720,path:story?'/stories/'+C+'/episodes/'+R:undefined});
    try {
        p.setDefaultTimeout(5500);
        await p.context().setOffline(true);
        const stored=JSON.stringify({items:Array.from({length:8},(_,i)=>({
            id:'preset-1234567'+i,title:'공용 '+(i+1),enabled:!!(i%2),content:'원래 내용 '+i,retentionTurns:0,aliases:['별칭'+i]
        }))});
        await p.evaluate(([k,v])=>{localStorage[k]=v;document.body.dataset.theme='light';document.documentElement.classList.remove('dark');},[key,stored]);
        await p.emulateMedia({colorScheme:'light'});
        await run(p,'rp');
        await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
        await p.evaluate(k=>{
            const slots=rp.state.currentRoom.slots.filter(x=>x.group===k);
            slots[0].content='현재 방의 내용';
        },kind);
        const raw=()=>p.evaluate(k=>localStorage.getItem(k),key);
        const room=()=>p.evaluate(k=>rp.state.currentRoom.slots.filter(x=>x.group===k),kind);
        const orig=await room();
        const shot=async tag=>{
            if(!process.env.AD_SCREENSHOTS)return;
            await p.waitForTimeout(450);
            await p.screenshot({path:process.env.AD_SCREENSHOTS+'/preset-'+kind+'-'+tag+'.png',scale:'css'});
        };
        const sheet=p.locator('#wish-rp-root .m3-dialog:not(.m3-leaving)').last();
        const button=(host,name)=>host.getByRole('button',{name,exact:true});
        const tap=name=>button(sheet,name).tap();
        const none=()=>p.locator('.m3-dialog').first().waitFor({state:'hidden'});
        const entry=button(p.locator('.m3-main'),item+' 프리셋');
        const open=async()=>{
            await entry.tap();
            await p.locator('.m3-preset-choice').first().waitFor();
        };
        const name=sheet.locator('input[data-bind$=".name"]');
        const content=sheet.locator('.m3-preset textarea').first();
        const apply=sheet.locator('.m3-toggle').filter({hasText:story?'이 방에 적용':'이 방에도 적용'});
        const noWrites=async()=>{assert.equal(await raw(),stored);assert.deepEqual(await room(),orig);};
        const aligned=async loc=>assert(await loc.evaluate(e=>{
            const buttons=[...e.querySelectorAll('button')];
            return buttons.length===2&&buttons[0].offsetTop===buttons[1].offsetTop&&e.scrollWidth<=e.clientWidth+1;
        }));
        await p.locator('.m3-bottomnav [data-arg="'+(story?'memory':'cognition')+'"]').tap();
        await p.locator('[data-act="'+(story?'memoryGroup':'cogSub')+'"][data-arg="'+(story?'rules':'char')+'"]').tap();
        await p.locator(story?'[data-act=xNew]':'[data-act=charNew]').waitFor();
        await shot('toolbar');
        assert.deepEqual(await p.locator('.m3-main .m3-toolbar button').filter({hasText:/프리셋|이 방 .*저장/}).allTextContents(),[item+' 프리셋']);
        await open();
        await shot('list');
        await aligned(sheet.locator('footer'));
        await tap('편집');
        await name.waitFor();
        await shot('edit');
        assert.deepEqual(await sheet.locator('footer button').allTextContents(),['취소',save]);
        await aligned(sheet.locator('footer'));
        await aligned(sheet.locator('.m3-preset-tools'));
        assert(!(await name.evaluate(e=>e===document.activeElement)),'opening the preset should not open the keyboard');
        assert.equal(await content.inputValue(),'원래 내용 0');
        assert.equal(await apply.locator('input').isChecked(),false);
        assert.equal(await sheet.locator('.m3-preset').count(),8);
        assert(await sheet.locator('.m3-preset>.m3-row').evaluateAll(rows=>rows.every(e=>
            e.scrollWidth<=e.clientWidth+1&&new Set([...e.children].map(c=>Math.round(c.getBoundingClientRect().top+c.offsetHeight/2))).size<=2)));
        await noWrites();
        await tap('이 방에서 가져오기');
        await button(sheet,'가져오기').waitFor();
        await p.keyboard.press('Escape');
        await content.waitFor();
        await p.waitForFunction(()=>document.activeElement?.dataset.act==='psLoad');
        assert.equal(await content.inputValue(),'원래 내용 0');
        await tap('이 방에서 가져오기');await tap('가져오기');
        assert.equal(await content.inputValue(),'현재 방의 내용');
        await tap('프리셋 삭제');await p.getByRole('dialog',{name:'프리셋을 삭제할까요?'}).waitFor();
        await tap('취소');
        await content.waitFor();
        await noWrites();
        await tap('취소');await none();
        await noWrites();
        // A save alone updates only the shared group, including its default projection.
        await open();await tap('편집');
        await content.fill('공용 변경');
        await tap(save);await none();
        const only=await raw();
        assert.equal(JSON.parse(only).items[0].content,'공용 변경');
        assert.deepEqual(await room(),orig);
        // A named copy starts empty. Import, then explicitly replace this room only after confirmation.
        await open();await tap('새로 만들기');
        assert(await button(sheet,save).isDisabled());
        await name.fill('이 방 복사본');
        await tap('이 방에서 가져오기');
        assert.equal(await content.inputValue(),'현재 방의 내용');
        await content.fill('이 방에도 변경');
        await apply.tap();
        await tap(saveApply);await button(sheet,'적용').waitFor();
        await shot('confirm');
        await p.keyboard.press('Escape');
        // A queued activation of the exiting confirmation must not undo cancellation.
        await p.locator('.m3-leaving [data-act=cfOk]').evaluate(el=>el.click());
        await p.locator('[data-act=cfOk]').waitFor({state:'detached'});
        await content.waitFor();
        assert.equal(await content.inputValue(),'이 방에도 변경');
        assert.equal(await raw(),only);assert.deepEqual(await room(),orig);
        await tap(saveApply);await tap('적용');await none();
        const both=await raw(), result=JSON.parse(both);
        assert.equal(result.groups.length,2);
        assert.equal(result.items[0].content,'공용 변경');
        assert.equal(result.groups[1].items[0].content,'이 방에도 변경');
        const applied=await room();
        assert.equal(applied[0].content,'이 방에도 변경');
        assert.deepEqual(applied.map(x=>x.enabled),orig.map(x=>x.enabled));
        if(!story)assert.deepEqual(applied[0].aliases,['별칭0']);
        // An open editor must never write a preset after a room switch.
        await open();await tap('편집');
        assert.equal(await name.inputValue(),'이 방 복사본');
        assert.equal(await apply.locator('input').isChecked(),false);
        await content.fill('전환 후 쓰면 안 됨');
        await apply.tap();await tap(saveApply);await button(sheet,'적용').waitFor();
        if(story){
            // Simulate an immediate click before the manager's route poll sees the new URL.
            await p.evaluate(()=>{
                history.pushState({},'',location.pathname.replace(/[^/]+$/,'9'.repeat(24)));
                document.querySelector('.m3-dialog:not(.m3-leaving) [data-act=cfOk]').click();
            });
        }else{
            await p.evaluate(()=>{rp.state.routeEpoch++;});
            await tap('적용');
        }
        await p.locator('.m3-toast').filter({hasText:'방이 바뀌었습니다'}).first().waitFor();
        assert.equal(await raw(),both);if(!story)assert.deepEqual(await room(),applied);
        if(story){
            const ready=id=>p.waitForFunction(id=>rp.state.routeReady&&rp.state.currentRoom?.apiChatId===id&&!rp.state.modal,id);
            await ready('9'.repeat(24));
            await p.evaluate(id=>history.pushState({},'',location.pathname.replace(/[^/]+$/,id)),R);
            await ready(R);
            await p.evaluate(()=>document.dispatchEvent(new Event('wish-rp-manager:open')));
            await p.locator('.m3-bottomnav [data-arg=memory]').tap();
            await p.locator('[data-act=memoryGroup][data-arg=rules]').tap();
            await open();await tap('편집');
            assert.equal(await content.inputValue(),'전환 후 쓰면 안 됨');
            assert.equal(await apply.locator('input').isChecked(),false);
            assert.equal(await raw(),both);
            await content.fill('원래 방에서 다시 저장');
            await tap(save);await none();
            assert.equal(JSON.parse(await raw()).groups[1].items[0].content,'원래 방에서 다시 저장');
            assert.equal((await room())[0].content,'이 방에도 변경');
        }
        if(!story){
            await p.evaluate(()=>history.pushState({},'',location.pathname+'?branch=alt'));
            await p.waitForFunction(id=>rp.state.currentRoom?.chatId===id+'::branch=alt'&&!rp.state.modal,R);
            await none();
            assert.equal(await raw(),both);
        }
        assert.deepEqual(p.errors,[]);
        console.log(item,'preset legacy, import, cancel, save, apply and route change OK');
    }finally{await p.close();}
}
(async()=>{const b=await browser();try{for(const story of [true,false]){await ruleDrafts(b,story);await test(b,story);}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
