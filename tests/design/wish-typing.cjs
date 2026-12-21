// Observe production callbacks only inside the offline Chromium fixture.
const assert=require('node:assert/strict');
const {browser,page,run}=require('./fixture.cjs');

async function check(b){
  const p=await page(b);
  await run(p,'rp',undefined,js=>js
    .replace('if (WSUITE.integrated && WSUITE.managesAutomation?.(getChatId())) {',
      'if(window.wakes)wakes.summary++; $&')
    .replace('function scheduleAutoCheck(delay=1200) {','$& if(window.wakes)wakes.review++;')
    .replace('function scheduleMessageInjectionMagnifier(delay=80){','$& if(window.wakes)wakes.magnifier++;')
    .replace('WUI=createWishUI(WUI_ADAPTER);',`$&
      window.drafts={
        close:()=>WUI.close(),restore:restoreComposerDraft,retry:restorePendingDraft,
        queue(text){
          const rid=String(apiChatIdOf(state.currentRoom));
          failedDraftEntry={rid,until:Date.now()+15000};
          keepFailedDraft(rid,{text,auto:true});
          return failedSendDrafts.get(rid);
        }
      };`));
  await p.waitForFunction(()=>rp.state.routeReady&&rp.state.messageInspectorObserver,null,{timeout:10000});
  await p.evaluate(()=>drafts.close());
  await p.waitForSelector('#wish-rp-root > .m3-overlay',{state:'detached',timeout:10000});
  const result=await p.evaluate(async()=>{
    const input=document.querySelector('#compose textarea');
    const editor=document.createElement('div');
    editor.className='ProseMirror __chat_input_textarea';
    editor.contentEditable='true';
    editor.style.minHeight='42px';
    editor.innerHTML='<p>ㅎ</p>';
    const shell=input.parentElement;
    shell.removeAttribute('data-wish-rp-heart-host');
    input.replaceWith(editor);
    editor.focus();
    await Promise.resolve();
    const message=document.querySelector('.wrtn-markdown p');
    const {state}=rp;
    const measure=async change=>{
      clearTimeout(state.messageInspectorTimer);
      state.messageInspectorTimer=null;
      window.wakes={summary:0,review:0,magnifier:0};
      change();
      await Promise.resolve();
      const counts=wakes;
      window.wakes=null;
      return counts;
    };
    state.currentRoom.pending={messageId:'abcdefabcdefabcdefabcdef'};
    const character=await measure(()=>{editor.firstChild.firstChild.data='하';});
    const line=await measure(()=>{editor.firstChild.textContent='한';});
    shell.setAttribute('data-cmu-heart-host','top');
    const counter=await measure(()=>{shell.append(document.createTextNode('2 / 1000'));});
    const mixed=await measure(()=>{
      editor.firstChild.textContent='한글';
      message.textContent='새 답변';
    });
    clearTimeout(state.messageInspectorTimer);
    state.messageInspectorTimer=null;
    state.currentRoom.pending=null;

    const composition=(node,type)=>node.dispatchEvent(new CompositionEvent(type,{bubbles:true}));
    const restore=node=>drafts.restore(node,'보내지 못한 글');
    const wrapper=document.createElement('div');
    wrapper.setAttribute('role','textbox');
    wrapper.append(document.createElement('textarea'));
    shell.append(wrapper);
    const wrapperWrite=restore(wrapper);
    const wrapperIntact=!!wrapper.querySelector('textarea');
    wrapper.remove();
    editor.textContent=' ';
    const spaceWrite=restore(editor);
    const space=editor.textContent;
    editor.innerHTML='<p><br></p>';
    composition(editor,'compositionstart');
    const imeWrite=restore(editor);
    const pending=drafts.queue('이전 입력');
    const pendingWrite=drafts.retry();
    const preserved=pending.length===1&&!pending[0].offered;
    const composing=editor.innerHTML;
    composition(editor,'compositionend');
    const recovered=drafts.retry();
    const content=editor.textContent;
    editor.replaceWith(input);
    input.focus();
    input.value='\n';
    const newlineWrite=restore(input);
    input.value='작성 중';
    const existingWrite=restore(input);
    input.value='';
    input.readOnly=true;
    const readonlyWrite=restore(input);
    input.readOnly=false;
    composition(input,'compositionstart');
    const nativeImeWrite=restore(input);
    composition(input,'compositionend');
    let events=0;
    input.addEventListener('input',()=>events++);
    const nativeRecovery=restore(input);
    return {character,line,counter,mixed,wrapperWrite,wrapperIntact,spaceWrite,space,imeWrite,pendingWrite,
      preserved,composing,recovered,content,newlineWrite,existingWrite,readonlyWrite,nativeImeWrite,nativeRecovery,events,value:input.value};
  });
  const quiet={summary:0,review:0,magnifier:0};
  assert.deepEqual(result,{
    character:quiet,line:quiet,counter:quiet,mixed:{summary:1,review:1,magnifier:1},
    wrapperWrite:false,wrapperIntact:true,spaceWrite:false,space:' ',imeWrite:false,pendingWrite:false,
    preserved:true,composing:'<p><br></p>',recovered:true,content:'이전 입력',
    newlineWrite:false,existingWrite:false,readonlyWrite:false,nativeImeWrite:false,nativeRecovery:true,events:1,value:'보내지 못한 글'
  });
  assert.deepEqual(p.errors,[]);
  console.log('Wish RP typing, mixed response updates, IME protection and failed draft recovery passed');
}

(async()=>{
  const b=await browser();
  try{await check(b);}finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
