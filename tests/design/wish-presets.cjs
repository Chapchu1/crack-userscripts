'use strict';
const assert = require('node:assert/strict');
const {browser,page,run,C,R} = require('./fixture.cjs');

async function test(b,story) {
    const kind=story?'extra':'character', item=story?'지침':'캐릭터';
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
        const apply=sheet.locator('.m3-toggle').filter({hasText:'이 방에도 적용'});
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
        assert.deepEqual(await sheet.locator('footer button').allTextContents(),['취소','저장']);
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
        await tap('저장');await none();
        const only=await raw();
        assert.equal(JSON.parse(only).items[0].content,'공용 변경');
        assert.deepEqual(await room(),orig);
        // A named copy starts empty. Import, then explicitly replace this room only after confirmation.
        await open();await tap('새로 만들기');
        assert(await button(sheet,'저장').isDisabled());
        await name.fill('이 방 복사본');
        await tap('이 방에서 가져오기');
        assert.equal(await content.inputValue(),'현재 방의 내용');
        await content.fill('이 방에도 변경');
        await apply.tap();
        await tap('저장');await button(sheet,'적용').waitFor();
        await shot('confirm');
        await p.keyboard.press('Escape');await content.waitFor();
        assert.equal(await content.inputValue(),'이 방에도 변경');
        assert.equal(await raw(),only);assert.deepEqual(await room(),orig);
        await tap('저장');await tap('적용');await none();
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
        await apply.tap();await tap('저장');await button(sheet,'적용').waitFor();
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
            await tap('저장');await none();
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
(async()=>{const b=await browser();try{for(const story of [true,false])await test(b,story);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
