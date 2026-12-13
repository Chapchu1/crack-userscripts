const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),readme=fs.readFileSync(path.join(root,'README.md'),'utf8');
const paths=['crack-mobile-utility','crack-theme-background','crack-custom-room-background','wish-rp-suite'];
const header=s=>s.slice(0,s.indexOf('// ==/UserScript==')+'// ==/UserScript=='.length);
const value=(h,k)=>h.match(new RegExp('^// @'+k+'\\s+(.+)$','m'))[1].trim();
for(const name of paths){
 const file=name+'.user.js',script=fs.readFileSync(path.join(root,file),'utf8');
 const h=header(script),version=value(h,'version');
 new vm.Script(script,{filename:file});
 assert.equal(h,fs.readFileSync(path.join(root,name+'.meta.js'),'utf8').trimEnd());
 assert.ok(readme.split('\n').some(line=>line.includes(file)&&line.includes('| '+version+' |')));
 assert.equal(value(h,'updateURL'),'https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/'+name+'.meta.js');
 assert.equal(value(h,'downloadURL'),'https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/'+file);
 assert.ok(script.slice(h.length).includes(version));
 if(process.env.AD_BASE){
   const old=header(fs.readFileSync(path.resolve(process.env.AD_BASE,file),'utf8'));
   const prior=value(old,'version');
   assert.equal(h,old.replace('@version      '+prior,'@version      '+version));
   assert.ok(version.localeCompare(prior,'en',{numeric:true})>0);
 }
 console.log(name,version,process.env.AD_BASE?'identity unchanged':'metadata OK');
}
