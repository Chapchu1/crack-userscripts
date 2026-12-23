// Verify the manager's selected theme even when the host and OS disagree.
'use strict';
const {browser,page,run}=require('./fixture.cjs');
const assert=require('node:assert/strict');
async function verify(b,width){
  const p=await page(b,{width,height:759});
  p.setDefaultTimeout(6500);
  try{
    await p.context().setOffline(true);
    await p.evaluate(()=>localStorage.setItem('wish-rp-display-mode-v1','light'));
    await run(p,'rp',undefined,s=>s.replace('WUI=createWishUI(WUI_ADAPTER);','$& window.themeTest={WUI,appearance:WSUITE.appearance};'));
    await p.waitForFunction(()=>rp.state.routeReady&&rp.state.modal);
    const home=p.locator('.m3-local-hub'),dialog=p.locator('#wish-local-rp');
    const tap=label=>dialog.getByRole('button',{name:label,exact:true}).tap();
    const screen=async n=>{
      if(process.env.AD_SCREENSHOTS)await p.screenshot({path:process.env.AD_SCREENSHOTS+'/wish-'+width+'-'+n+'.png',scale:'css'});
    };
    const mode=async (m,site,os)=>{
      await p.emulateMedia({colorScheme:os});
      await p.evaluate(({m,site})=>{
        if(site)document.body.dataset.theme=site;else delete document.body.dataset.theme;
        themeTest.appearance.set(m);
      },{m,site});
    };
    async function palette(expected,graph=false){
      const colors=await p.evaluate(graph=>{
        const root=document.querySelector('#wish-rp-root'),host=document.querySelector(graph?'#rpcm-hybrid-relation-map':'#wish-local-rp');
        const sr=graph?host.shadowRoot:host.firstElementChild.shadowRoot;
        const measure=(el,k)=>getComputedStyle(el).getPropertyValue(k).trim();
        function token(k){
          const sample=document.createElement('span');
          sample.style.cssText='display:none;color:var(--m3-'+k+')!important';root.append(sample);
          const c=measure(sample,'color');sample.remove();return c;
        }
        const shell=sr.querySelector(graph?'.shell':'.wrap');
        return {bg:measure(shell,'background-color'),fg:measure(shell,'color'),scheme:measure(shell,'color-scheme'),
          accent:measure(sr.querySelector(graph?'[data-map-filter="all"]':'.tabs [aria-pressed=true]'),'color'),
          wanted:[token(graph?'sheet':'bg'),token('fg'),token('accent')],
          overflow:[...sr.querySelectorAll('.wrap,.tabs,.inside,.lr-reader,.shell,.bar')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)};
      },graph);
      assert.equal(colors.scheme,expected,JSON.stringify(colors));
      assert.deepEqual([colors.bg,colors.fg,colors.accent],colors.wanted);
      assert.deepEqual(colors.overflow,[]);
      return colors.bg;
    }
    await home.locator('[data-arg="0"]').tap();await dialog.locator('.wrap').waitFor();
    const light=await palette('light');await screen('light');
    await tap('선별 확인');await dialog.locator('textarea').fill('안심하고 한글 입력');
    await mode('dark','light','light');
    const dark=await palette('dark');assert.notEqual(light,dark);
    assert.equal(await dialog.locator('textarea').inputValue(),'안심하고 한글 입력');
    await tap('이 방 기억');await screen('dark');
    await mode('auto','light','dark');assert.equal(await palette('light'),light);
    await mode('auto','dark','light');assert.equal(await palette('dark'),dark);
    await mode('auto',null,'light');assert.equal(await palette('light'),light);
    await mode('auto',null,'dark');assert.equal(await palette('dark'),dark);
    for(const tab of ['가져오기','서재','책장']){
      await tap(tab);await palette('dark');await screen('dark-'+tab);
      await mode('light','dark','dark');await palette('light');await screen('light-'+tab);
      await mode('dark','light','light');
    }
    await p.evaluate(()=>{
      const h=document.documentElement;
      const css=getComputedStyle(document.querySelector('#wish-rp-root'));
      for(const k of ['sheet','card','card2','fg','fg2','line','line2','muted'])
        h.style.setProperty('--wish-user-'+k+'-dark',css.getPropertyValue('--m3-'+k));
      h.style.setProperty('--wish-user-accent-ink','#2c2022');
      h.classList.add('rpcm-custom-surface','rpcm-custom-accent');
      h.style.setProperty('--wish-user-bg-dark','#203345');
      h.style.setProperty('--wish-user-accent','#e7bcbc');
    });
    assert.equal(await palette('dark'),'rgb(32, 51, 69)');
    await p.evaluate(()=>document.documentElement.classList.remove('rpcm-custom-surface','rpcm-custom-accent'));
    await tap('닫기');
    await dialog.waitFor({state:'detached'});
    await home.locator('[data-act="relationMap"]').tap();
    await p.locator('#rpcm-hybrid-relation-map .shell').waitFor();
    await palette('dark',true);await mode('light','dark','dark');await palette('light',true);
    assert.deepEqual(p.errors,[]);
    console.log('Themes, tabs, live override, reader, graph OK',width);
  }finally{await p.close();}
}
(async()=>{const b=await browser();try{await verify(b,411);await verify(b,320);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
