// Exercise the deployed review prompt and filter without a model or a network.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(process.env.AD_SOURCE||path.resolve(__dirname,'../..'),'wish-rp-suite.user.js'),'utf8');
function part(start,end){
  const a=source.indexOf(start),b=source.indexOf(end,a+1);
  assert.ok(a>=0&&b>a,start);return source.slice(a,b);
}
const review=vm.runInNewContext([
  part('  const REVIEW_TOPICS =','  const TEMPLATES ='),
  part('  function normalizeEvidenceRefs(','  function reviewAutoEvidenceSafe('),
  part('  function reviewPresentationRules(','  function reviewSpeakerLabelAt('),
  part('  function fillPrompt(','  function parseGeminiText('),
  part('  function reviewAuthorshipOnly(','  function validateReviewUnits('),
  'let settings={reviewTopics:normalizeReviewTopics({userProtection:false})};',
  '({parse:normalizeReviewResult,settings,prompt:()=>fillPrompt(settings.template==="custom"?"{message}":currentBasicPrompt(),{message:"test"})})'
].join('\n'));
const primary='입력에 없는 손의 위치와 신체 반응을 확정하므로 수정합니다.';
function issue(reason,category='facts',from='손가락이 하얘졌다.',to='주먹을 쥐었다.'){
  return {reason,category,autoApplyEligible:true,severity:'confirmed',replacements:[{from,to}]};
}
function parse(...issues){return review.parse({verdict:'RESPONSE_ERROR',issues});}
test('authorship OFF is explicit for both templates including facts and reference overrides',()=>{
  for(const template of ['basic','custom']){
    review.settings.template=template;
    assert.match(review.prompt(),/USER authorship check is OFF/);
    assert.doesNotMatch(review.prompt(),/Never assign USER dialogue/);
  }
});
test('unsupported authorship stays off even if relabeled as continuity',()=>{
  for(const reason of [primary,'사용자가 입력하지 않은 손의 위치와 반응만 삭제합니다.',
    'USER의 주차와 시동 종료를 대신 확정하므로 반영하지 않습니다.',
    '사용자 입력은 이동까지만 명시했으며 이후의 행동은 제시하지 않았다.',
    '사용자 입력에 손을 드는 행동이 없다.', '유저 미입력 행동을 대필함','The user did not specify this reaction.',
    'Unsupported USER actions were added.']){
    assert.equal(parse(issue(reason)).verdict,'PASS',reason);
  }
  assert.equal(parse(issue(primary,'presence')).verdict,'PASS');
  assert.equal(parse(issue(primary,'userProtection')).verdict,'PASS');
  assert.equal(parse({...issue('인물의 행동을 삭제'),evidence:'USER가 입력하지 않은 반응'}).verdict,'PASS');
  assert.equal(review.parse({reason:primary,refined_text:'교정본'}).verdict,'PASS');
  assert.equal(review.parse({reason:primary,replacements:[{from:'손',to:'팔'}]}).verdict,'PASS');
  assert.equal(review.parse({verdict:'CONTINUITY_DRIFT',issues:[issue(primary,'character')]}).verdict,'PASS');
});
test('keep independent contradictions, reindex and keep a linked group atomic',()=>{
  const a=issue(primary);a.replacements.push({from:'시동을 끈다.',to:''});
  const b=issue('방금 손목의 끈을 풀었는데 여전히 묶인 것으로 묘사함','facts','묶인 손','풀린 손');
  const c=issue('확정한 거주지와 충돌','presence','아파트','주택');
  const result=review.parse({verdict:'RESPONSE_ERROR',reason:primary,issues:[a,b,c]});
  assert.equal(result.issues.length,2);
  assert.equal(result.replacements[0]._issueIndex,0);
  assert.equal(result.replacements[1].from,'아파트');
  assert.ok(!result.reason.includes(primary));
  for(const sample of [issue('사용자가 입력하지 않은 손 위치가 아니라 왼손 골절과 직접 모순된다.'),
    issue('사용자가 손님의 위치를 언급하지 않았지만 정해진 집은 부산이고 서울로 표기됨','presence'),
    {...issue('부산을 서울로 표기한 오류','presence'),evidence:'사용자가 입력하지 않은 손 위치'},
    issue('사용자가 명시한 부정과 정반대다.'),issue('현장에 없는 인물을 등장시켰다.','presence'),
    issue('입력에 없는 필수 상태창 복구','statusBlock'),issue('문장 중간에서 잘림','truncation')]){
    assert.equal(parse(sample).verdict,'RESPONSE_ERROR');
  }
});
test('authorship ON continues to work',()=>{
  review.settings.reviewTopics.userProtection=true;
  assert.match(review.prompt(),/Never assign USER dialogue/);
  assert.equal(parse(issue(primary,'userProtection')).verdict,'RESPONSE_ERROR');
  assert.equal(parse(issue(primary)).verdict,'RESPONSE_ERROR');
  review.settings.reviewTopics.userProtection=false;
});
