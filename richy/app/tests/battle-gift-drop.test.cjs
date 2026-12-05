const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),nodeVm=require('node:vm');
const plain=v=>JSON.parse(JSON.stringify(v));
function setup(username='alice') {
 let Controller,hooks,resolveClaim,rejectClaim,resolveAnswer,cleanup,privateRoom; const calls=[],throwCalls=[],redistributionCalls=[],answerCalls=[],finishCalls=[],extendCalls=[],events={},bodyClasses=new Set();
 const angular={module(){return {controller(name,fn){Controller=fn;}};},forEach(items,fn){(items||[]).forEach(fn);},copy:plain,fromJson:JSON.parse,isFunction:value=>typeof value==='function',noop(){},element(){return {on(name,fn){events[name]=fn;},off(){}};}};
 const source=fs.readFileSync(path.join(__dirname,'../question/controllers/BattleQuizOnlineController.js'),'utf8');
 nodeVm.runInNewContext(source.replace(/loadBattleViewMusicConfig\(\);\s*getPageTopicCategory\(\);/,'expose({applyRoom,buildSettingsDto});'),{angular,expose(v){hooks=v;}});
 const timers=new Map(); let nextTimer=0;
 const timer=(fn,delay)=>{timers.set(++nextTimer,{fn,delay});return nextTimer;}; timer.cancel=id=>timers.delete(id);
 const window={Promise,APP_VERSION:'qa',location:{origin:'http://localhost'},navigator:{},document:{body:{classList:{add(name){bodyClasses.add(name);},remove(name){bodyClasses.delete(name);}}},getElementById(){return null;}},localStorage:{getItem(){return null;},setItem(){}}};
 const service={claimGift(...args){calls.push(args);return new Promise((resolve,reject)=>{resolveClaim=resolve;rejectClaim=reject;});},
  useSkill(...args) {
   if(args[2] === 'REDISTRIBUTE_SCORE') {
    redistributionCalls.push(args);
    const finished = plain(vm.room);
    finished.status = 'FINISHED'; finished.giftOpening = false;
    finished.pendingSkillType = null; delete finished.redistributionChoice;
    return Promise.resolve(finished);
   }
   throwCalls.push(args);
   const next = plain(vm.room);
   next.giftDrop.version++;
   next.players.find(player => player.username === username).rottenEggCount -= 3;
   next.players.find(player => player.username === args[1]).rottenEggSplat = {id:'hit-1',correctAnswersRemaining:3};
   return Promise.resolve(next);
  },
  finishGiftOpening(...args){finishCalls.push(args);const done=plain(vm.room);done.status='FINISHED';done.giftOpening=false;return Promise.resolve(done);},
  extendGiftOpening(...args){extendCalls.push(args);const next=plain(vm.room);next.giftOpeningEndsAt+=60000;next.matchEndsAt=next.giftOpeningEndsAt;return Promise.resolve(next);},
  answer(...args){answerCalls.push(args);return new Promise(resolve=>{resolveAnswer=resolve;});},getRoom(){return Promise.resolve(plain(privateRoom||vm.room));},disconnectRealtime(){}};
 const vm=new Controller({},{$on(name,fn){if(name==='$destroy')cleanup=fn;},$evalAsync(fn){fn();}},{go(){}},{},timer,timer,{get(){return JSON.stringify({id:1,username});}},window,{warning(){},error(){}},{},{},service);
 function room(credits=1,version=1,gameId='match1') {
  const now=Date.now(); return {code:'GIFTS1',hostUsername:'host',status:'PLAYING',serverTime:now,matchEndsAt:now+180000,videoSynchronized:false,giftOpening:true,giftOpeningEndsAt:now+180000,questionEndsAt:0,
   settings:{mode:'LUM_NGAY',teamCount:0,skillsEnabled:false,giftSpawnSeconds:3,giftBasePoints:10},players:[{username:'host',spectator:true},{username:'alice',connected:true,spectator:false}],recentEvents:[],
   currentQuestion:null,rottenEggTargetUsernames:[],giftDrop:{gameId,version,poolVersion:version,capacity:credits+3,gifts:[{id:'gift1'},{id:'gift2'},{id:'gift3'}]},giftCredits:credits,giftCreditVersion:version};
 }
 hooks.applyRoom(room(),false);
 return {vm,hooks,calls,throwCalls,redistributionCalls,answerCalls,finishCalls,extendCalls,events,bodyClasses,room,setPrivateRoom(room){privateRoom=room;},resolve(result){resolveClaim(result);},reject(error){rejectClaim(error);},resolveAnswer(result){resolveAnswer(result);},expireNotices(){
  for(const [id,task] of [...timers]) if(task.delay===3000){timers.delete(id);task.fn();}
 },destroy(){cleanup();}};
}
test('Lụm ngay can be selected and its score settings are clamped',()=>{
 const h=setup('host'); h.vm.hostSettings.mode='LUM_NGAY';h.vm.hostSettings.giftSpawnSeconds=0;h.vm.hostSettings.giftBasePoints=25000;
 const dto=h.hooks.buildSettingsDto(); assert.equal(dto.mode,'LUM_NGAY');assert.equal(dto.giftSpawnSeconds,1);assert.equal(dto.giftBasePoints,10000);
 assert.equal(h.vm.isCountdownMode(),true);
});

test('Perry protection uses the server clock, survives public and old private updates, and resets for a new match',()=>{
 const h=setup(),snapshot=h.room(3,4);snapshot.giftDrop.perryHatProtectionEndsAt=snapshot.serverTime+15000;
 h.hooks.applyRoom(snapshot,false);assert.equal(h.vm.giftPerryProtectionSeconds(),15);
 const publicRoom=h.room(3,5);delete publicRoom.giftDrop.gifts;delete publicRoom.giftDrop.poolVersion;
 publicRoom.giftDrop.perryHatProtectionEndsAt=0;h.hooks.applyRoom(publicRoom,true);
 assert.equal(h.vm.room.giftDrop.perryHatProtectionEndsAt,snapshot.giftDrop.perryHatProtectionEndsAt);
 const old=h.room(3,2);old.giftDrop.perryHatProtectionEndsAt=0;h.hooks.applyRoom(old,false);
 assert.equal(h.vm.room.giftDrop.perryHatProtectionEndsAt,snapshot.giftDrop.perryHatProtectionEndsAt);
 const later=h.room(3,6);later.serverTime=snapshot.serverTime+12000;later.giftDrop.perryHatProtectionEndsAt=snapshot.giftDrop.perryHatProtectionEndsAt;
 h.hooks.applyRoom(later,false);assert.equal(h.vm.giftPerryProtectionSeconds(),3);
 later.serverTime=snapshot.serverTime+15000;h.hooks.applyRoom(later,false);assert.equal(h.vm.giftPerryProtectionSeconds(),0);
 h.hooks.applyRoom(h.room(3,1,'new-match'),false);assert.equal(h.vm.giftPerryProtectionSeconds(),0);
 const host=setup('host');host.hooks.applyRoom(snapshot,false);assert.equal(host.vm.giftPerryProtectionSeconds(),0,'spectator never inherits player protection');
});
test('the third rotten egg opens one target picker immediately and only the selected player sees the splash', async () => {
    const shooter = setup('alice');
    const victim = setup('bob');
    const other = setup('host');
    const before = shooter.room(1, 5);
    before.giftOpening = false;
    before.settings.skillsEnabled = true;
    before.players.find(player => player.username === 'alice').rottenEggCount = 2;
    before.players.push({username:'bob', connected:true, spectator:false, rottenEggCount:0});
    shooter.hooks.applyRoom(plain(before), false);
    assert.equal(shooter.vm.rottenEggModalOpen, false);
    shooter.vm.openGiftModal();
    const claim = shooter.vm.claimGift({id:'gift1'});
    const ready = plain(before);
    ready.players.find(player => player.username === 'alice').rottenEggCount = 3;
    ready.rottenEggTargetUsernames = ['bob'];
    ready.giftDrop.version++;
    ready.giftCredits = 0;
    ready.giftCreditVersion++;
    shooter.hooks.applyRoom(plain(ready), true);
    assert.equal(shooter.vm.rottenEggModalOpen, false, 'the active gift dialog never stacks with targeting');
    shooter.resolve({room:plain(ready), rewardLevel:-1, points:.5});
    await claim;
    assert.equal(shooter.vm.giftModalOpen, false);
    assert.equal(shooter.vm.rottenEggModalOpen, true);
    assert.deepEqual(Array.from(shooter.vm.rottenEggTargets, target => target.username), ['bob']);
    assert.equal(shooter.throwCalls.length, 0, 'collecting three never picks a target automatically');
    assert.equal(shooter.vm.throwRottenEgg({username:'alice'}), undefined);
    const target = shooter.vm.rottenEggTargets[0];
    const request = shooter.vm.throwRottenEgg(target);
    assert.equal(shooter.vm.throwRottenEgg(target), undefined, 'a pending throw prevents a double click');
    await request;
    assert.deepEqual(shooter.throwCalls, [['GIFTS1', 'bob', 'ROTTEN_EGG_THROW']]);
    assert.equal(shooter.vm.me().rottenEggCount, 0);
    assert.equal(shooter.vm.rottenEggModalOpen, false);
    assert.equal(shooter.vm.activeRottenEggSplats().length, 0);

    const incoming = plain(shooter.vm.room);
    victim.hooks.applyRoom(plain(incoming), true);
    other.hooks.applyRoom(plain(incoming), true);
    assert.equal(victim.vm.activeRottenEggSplats()[0].correctAnswersRemaining, 3);
    assert.equal(other.vm.activeRottenEggSplats().length, 0);
    victim.hooks.applyRoom(plain(ready), false);
    assert.equal(victim.vm.activeRottenEggSplats().length, 1, 'an older snapshot cannot erase the effect');
    const later = plain(incoming);
    later.serverTime += 70000;
    victim.hooks.applyRoom(plain(later), false);
    assert.equal(victim.vm.activeRottenEggSplats()[0].correctAnswersRemaining, 3, "time alone cannot clear the splat");
    later.giftDrop.version++;
    const affected = later.players.find(player => player.username === 'bob');
    affected.rottenEggSplat.correctAnswersRemaining = 1;
    victim.hooks.applyRoom(plain(later), true);
    assert.equal(victim.vm.activeRottenEggSplats()[0].correctAnswersRemaining, 1);
    later.giftDrop.version++; affected.rottenEggSplat = null;
    victim.hooks.applyRoom(later, false);
    victim.hooks.applyRoom(plain(incoming), true);
    assert.equal(victim.vm.activeRottenEggSplats().length, 0, "an older snapshot cannot bring the splat back");
});

test('rotten eggs stay available when no eligible target is online', async () => {
    const h = setup();
    const playing = h.room(0, 5);
    playing.giftOpening = false;
    playing.settings.skillsEnabled = true;
    playing.players.find(player => player.username === 'alice').rottenEggCount = 3;
    h.hooks.applyRoom(plain(playing), false);
    assert.equal(h.vm.rottenEggModalOpen, false);
    assert.equal(h.vm.me().rottenEggCount, 3);
    await new Promise(setImmediate);
    playing.players.push({username:'bob', connected:true, spectator:false});
    const privateRoom = plain(playing); privateRoom.rottenEggTargetUsernames = ['bob']; h.setPrivateRoom(privateRoom);
    h.hooks.applyRoom(plain(playing), true);
    await new Promise(setImmediate);
    assert.equal(h.vm.rottenEggModalOpen, true);
    playing.players.at(-1).connected = false;
    h.hooks.applyRoom(plain(playing), true);
    assert.equal(h.vm.rottenEggModalOpen, false);
    assert.equal(h.vm.me().rottenEggCount, 3);
});

test('the egg modal displays only the server shortlist and keeps it through public updates', async () => {
    const h=setup(), ready=h.room(0,5);
    ready.giftOpening=false; ready.settings.skillsEnabled=true;
    ready.players.find(player=>player.username==='alice').rottenEggCount=3;
    for(let i=0;i<8;i++) ready.players.push({username:'opponent'+i,connected:true,spectator:false});
    ready.rottenEggTargetUsernames=['opponent6','opponent2','opponent4','opponent0'];
    h.hooks.applyRoom(plain(ready),false);
    assert.equal(h.vm.rottenEggModalOpen,true);
    assert.deepEqual(Array.from(h.vm.rottenEggTargets,p=>p.username),ready.rottenEggTargetUsernames);
    assert.equal(h.vm.throwRottenEgg({username:'opponent1'}),undefined);
    assert.equal(h.throwCalls.length,0);
    const publicRoom=plain(ready); publicRoom.rottenEggTargetUsernames=[];
    h.hooks.applyRoom(publicRoom,true);
    assert.deepEqual(Array.from(h.vm.rottenEggTargets,p=>p.username),ready.rottenEggTargetUsernames);
    await h.vm.throwRottenEgg(h.vm.rottenEggTargets[0]);
    assert.deepEqual(h.throwCalls,[['GIFTS1','opponent6','ROTTEN_EGG_THROW']]);
    assert.equal(h.vm.rottenEggModalOpen,false);
});

test('each level uses an existing distinct egg/cracked egg/pet artwork',()=>{
 const h=setup(),seen=new Set();
 const names=['Mầm Học','Capybara','Cute Dog','Mèo Tom','Chuột Jerry','Chuột Tuffy','Pikachu'];
 for(let level=0;level<=20;level++) {
  const src=h.vm.getGiftRewardImage(level).split('?')[0];assert.ok(fs.existsSync(path.join(__dirname,'..',src)),src);seen.add(src);
  assert.equal(h.vm.getGiftRewardLabel(level),(level%3===0?'Trứng ':level%3===1?'Trứng vỡ ':'')+names[Math.floor(level/3)]);
 }
 assert.equal(seen.size,21);
});

test('new pet stages retain server artwork and labels through claim reveal and host history',async()=>{
 for(const [level,file,label] of [[21,'egg-level-21.png','Trứng Pet mới'],[22,'egg-level-22.png?format=png','Trứng vỡ Pet mới'],[23,'pet-level-23.png','Pet mới']]) {
  const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
  const reward={rewardImage:'assets/images/learning-pets/future-pet/'+file,rewardLabel:label};
  const next=h.room(0,2);next.giftDrop.claims=[{id:'gift1',username:'alice',rewardLevel:level,points:240,...reward}];
  h.resolve({room:next,rewardLevel:level,points:240,...reward});await pending;
  assert.deepEqual(plain(h.vm.lastGiftReward),{level,points:240,...reward});
  const image=reward.rewardImage+(file.includes('?')?'&':'?')+'v=qa';
  assert.equal(h.vm.getGiftRewardImage(level,null,h.vm.lastGiftReward),image);
  assert.equal(h.vm.getGiftRewardLabel(level,null,h.vm.lastGiftReward),label);
  const host=setup('host');host.hooks.applyRoom(next,true);
  const claim=host.vm.room.giftDrop.claims[0];
  assert.equal(host.vm.getGiftRewardImage(claim.rewardLevel,claim.skillType,claim),image);
  assert.equal(host.vm.getGiftRewardLabel(claim.rewardLevel,claim.skillType,claim),label);
 }
 const reveal=fs.readFileSync(path.join(__dirname,'../question/views/battle_quiz_online.html'),'utf8');
 const host=fs.readFileSync(path.join(__dirname,'../question/views/battle_online_egg_host.html'),'utf8');
 for(const helper of ['getGiftRewardImage','getGiftRewardLabel']) {
  assert.ok(reveal.includes('vm.'+helper+'(vm.lastGiftReward.level, vm.lastGiftReward.skillType, vm.lastGiftReward)'));
  assert.ok(host.includes('vm.'+helper+'(claim.rewardLevel, claim.skillType, claim)'));
 }
});

test('legacy and special egg rewards keep safe fallback artwork and labels',()=>{
 const h=setup(),metadata={rewardImage:'assets/images/learning-pets/future-pet/pet-level-23.png',rewardLabel:'Pet mới'};
 assert.equal(h.vm.getGiftRewardImage(-1,null,metadata),h.vm.getGiftRewardImage(-1));
 assert.equal(h.vm.getGiftRewardLabel(-1,null,metadata),'Trứng thối');
 assert.equal(h.vm.getGiftRewardImage(-2,'INVERT',metadata),h.vm.getGiftRewardImage(0));
 assert.equal(h.vm.getGiftRewardLabel(-2,'INVERT',metadata),h.vm.getGiftRewardLabel(-2,'INVERT'));
 for(const level of [22,undefined,NaN,-2]) {
  assert.equal(h.vm.getGiftRewardImage(level),h.vm.getGiftRewardImage(0));
  assert.equal(h.vm.getGiftRewardLabel(level),'Trứng Mầm Học');
 }
 assert.equal(h.vm.getGiftRewardImage(20,null,{rewardImage:' '}),h.vm.getGiftRewardImage(20));
 assert.equal(h.vm.getGiftRewardLabel(20,null,{rewardLabel:' '}),'Pikachu');
});

test('every new catalog pet keeps its actual artwork and label in the reward reveal and host history',async()=>{
 const rewards=[];
 for(const folder of ['sparkling-lightning','goku-kid','halloween-pumpkin']) {
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/images/learning-pets',folder,'pet.json'),'utf8'));
  for(const stage of manifest.evolution) {
   const name=stage.name||manifest.name;
   rewards.push({level:stage.battleRewardLevel,rewardImage:'assets/images/learning-pets/'+folder+'/'+stage.file,
    rewardLabel:(stage.form==='egg-intact'?'Trứng ':stage.form==='egg-cracked'?'Trứng vỡ ':'')+name});
  }
 }
 assert.equal(rewards.length,7);
 assert.equal(new Set(rewards.map(reward=>reward.level)).size,7,'new reward IDs are unique');
 assert.ok(rewards.some(reward=>reward.rewardImage.endsWith('/pet-level-24.svg')),'Super Saiyan 2 keeps its animated artwork');
 for(const reward of rewards) {
  assert.ok(fs.existsSync(path.join(__dirname,'..',reward.rewardImage)),reward.rewardImage);
  const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
  const next=h.room(0,2);next.giftDrop.claims=[{id:'gift1',username:'alice',rewardLevel:reward.level,points:280,...reward}];
  h.resolve({room:next,rewardLevel:reward.level,points:280,rewardImage:reward.rewardImage,rewardLabel:reward.rewardLabel});await pending;
  assert.equal(h.vm.getGiftRewardImage(reward.level,null,h.vm.lastGiftReward),reward.rewardImage+'?v=qa');
  assert.equal(h.vm.getGiftRewardLabel(reward.level,null,h.vm.lastGiftReward),reward.rewardLabel);
  assert.notEqual(h.vm.getGiftRewardImage(reward.level,null,h.vm.lastGiftReward),h.vm.getGiftRewardImage(0),'metadata prevents legacy fallback');
  const host=setup('host');host.hooks.applyRoom(next,true);const history=host.vm.room.giftDrop.claims[0];
  assert.equal(host.vm.getGiftRewardImage(history.rewardLevel,history.skillType,history),reward.rewardImage+'?v=qa');
  assert.equal(host.vm.getGiftRewardLabel(history.rewardLevel,history.skillType,history),reward.rewardLabel);
 }
});
test('Perry reveals immediately as the full pet and keeps its artwork in host history',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 const reward={rewardImage:'assets/images/learning-pets/perry/pet-level-4.png',rewardLabel:'Perry'};
 const next=h.room(0,2);next.giftDrop.claims=[{id:'gift1',username:'alice',rewardLevel:21,points:30,...reward}];
 h.resolve({room:next,rewardLevel:21,points:30,...reward});await pending;
 assert.equal(h.vm.getGiftRewardImage(21),reward.rewardImage+'?v=qa');
 assert.equal(h.vm.getGiftRewardLabel(21),'Perry');
 assert.equal(h.vm.getGiftRewardImage(21,null,h.vm.lastGiftReward),reward.rewardImage+'?v=qa');
 assert.equal(h.vm.getGiftRewardLabel(21,null,h.vm.lastGiftReward),'Perry');
 assert.equal(h.vm.lastGiftReward.points,30);
 assert.ok(fs.existsSync(path.join(__dirname,'..',reward.rewardImage)));
 const host=setup('host');host.hooks.applyRoom(next,true);
 const claim=host.vm.room.giftDrop.claims[0];
 assert.equal(host.vm.getGiftRewardImage(claim.rewardLevel,claim.skillType,claim),reward.rewardImage+'?v=qa');
 assert.equal(host.vm.getGiftRewardLabel(claim.rewardLevel,claim.skillType,claim),'Perry');
});

test('Perry hat reveals as a one-point prize and stays identifiable in host history',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 const reward={rewardImage:'assets/images/learning-pets/perry/perry-hat.png',rewardLabel:'Mũ Perry'};
 const next=h.room(0,2);next.players[1].score=1;
 next.giftDrop.claims=[{id:'gift1',username:'alice',rewardLevel:-3,points:1,...reward}];
 h.resolve({room:next,rewardLevel:-3,points:1,...reward});await pending;
 assert.deepEqual(plain(h.vm.lastGiftReward),{level:-3,points:1,...reward});
 assert.equal(h.vm.room.players[1].score,1);
 assert.equal(h.vm.getGiftRewardImage(-3),reward.rewardImage+'?v=qa');
 assert.equal(h.vm.getGiftRewardLabel(-3),'Mũ Perry');
 assert.equal(h.vm.getGiftRewardImage(-3,null,h.vm.lastGiftReward),reward.rewardImage+'?v=qa');
 assert.equal(h.vm.getGiftRewardLabel(-3,null,h.vm.lastGiftReward),'Mũ Perry');
 assert.ok(fs.existsSync(path.join(__dirname,'..',reward.rewardImage)));
 const host=setup('host');host.hooks.applyRoom(next,true);
 const claim=host.vm.room.giftDrop.claims[0];
 assert.equal(host.vm.getGiftRewardImage(claim.rewardLevel,claim.skillType,claim),reward.rewardImage+'?v=qa');
 assert.equal(host.vm.getGiftRewardLabel(claim.rewardLevel,claim.skillType,claim),'Mũ Perry');
 assert.equal(claim.points,1);
 assert.equal(h.vm.getGiftRewardImage(-3,'INVERT',reward),h.vm.getGiftRewardImage(0));
 assert.notEqual(h.vm.getGiftRewardLabel(-3,'INVERT',reward),'Mũ Perry');
 assert.equal(h.vm.getGiftRewardImage(-9,null,reward),h.vm.getGiftRewardImage(0));
});

test('only an active player with credit can pick during the final egg phase',()=>{
 for(const state of ['no-credit','spectator','claiming','finished','pending-skill','before-phase']) {
  const h=setup(),room=h.room();
  if(state==='no-credit')room.giftCredits=0;
  if(state==='spectator')room.players[1].spectator=true;
  if(state==='finished')room.status='FINISHED';
  if(state==='pending-skill')room.pendingSkillType='FREEZE';
  if(state==='before-phase'){room.videoSynchronized=true;room.giftOpening=false;}
  h.hooks.applyRoom(room,false);
  if(state==='claiming')h.vm.claimingGift=true;
  h.vm.openGiftModal();
  h.vm.claimGift({id:'gift1'});assert.equal(h.calls.length,0,state);
 }
});
test('egg mode offers its supported skills and a claimed skill appears without adding prize points',async()=>{
 const h=setup('host');h.vm.hostSettings.mode='LUM_NGAY';
 assert.deepEqual(plain(h.vm.getHostSkillOptions().map(skill=>skill.type)),['FREEZE','STEAL_SCORE','INVERT','REDISTRIBUTE_SCORE']);
 const player=setup();const enabled=player.room();enabled.settings.skillsEnabled=true;
 enabled.settings.disabledSkillTypes=['REDISTRIBUTE_SCORE'];player.hooks.applyRoom(enabled,false);
 assert.equal(player.vm.isGameSkillEnabled('FREEZE'),true);assert.equal(player.vm.isGameSkillEnabled('REDISTRIBUTE_SCORE'),false);
 const withoutFreeze=player.room(1,2);withoutFreeze.settings.skillsEnabled=true;
 withoutFreeze.settings.disabledSkillTypes=['FREEZE'];player.hooks.applyRoom(withoutFreeze,false);
 assert.equal(player.vm.isGameSkillEnabled('FREEZE'),false);assert.equal(player.vm.isGameSkillEnabled('REDISTRIBUTE_SCORE'),true);
 assert.equal(player.vm.isGameSkillEnabled('FIRE_UP'),false);assert.equal(player.vm.isGameSkillEnabled('INVERT'),true);
 player.vm.openGiftModal();const pending=player.vm.claimGift({id:'gift1'});
 const next=player.room(1,3);next.settings.skillsEnabled=true;next.settings.disabledSkillTypes=['FREEZE'];next.pendingSkillType='INVERT';next.pendingSkillTargetUsernames=[];
 player.resolve({rewardLevel:-2,skillType:'INVERT',points:0,room:next});await pending;
 assert.equal(player.vm.lastGiftReward.skillType,'INVERT');assert.equal(player.vm.lastGiftReward.points,0);
 assert.match(player.vm.getGiftRewardLabel(-2,'INVERT'),/^Trứng ĐẢO LỘN/);
 assert.equal(player.vm.getGiftRewardImage(-2,'INVERT'),player.vm.getGiftRewardImage(0));
 assert.equal(player.vm.skillTargetModalOpen,true);player.vm.dismissGiftReward();
 assert.equal(player.vm.giftClaimDisabled(),true);assert.equal(player.vm.giftModalOpen,true);
});
test('a redistribution egg reveals the transfer and skips target selection',async()=>{
 const h=setup();const enabled=h.room();enabled.settings.skillsEnabled=true;h.hooks.applyRoom(enabled,false);
 h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 const next=h.room(1,2);next.settings.skillsEnabled=true;
 h.resolve({rewardLevel:-2,skillType:'REDISTRIBUTE_SCORE',redistributedPoints:6,points:0,room:next});await pending;
 assert.equal(h.vm.lastGiftReward.redistributedPoints,6);
 assert.equal(h.vm.skillTargetModalOpen,false);
 assert.equal(h.vm.getSkillLabel('REDISTRIBUTE_SCORE'),'CHIA ĐIỂM');
});
test('a final redistribution egg opens the existing skill dialog with both groups and sends one selection', async () => {
    const h = setup();
    h.vm.openGiftModal();
    const claim = h.vm.claimGift({id:'gift1'});
    const pending = h.room(0, 2);
    pending.settings.skillsEnabled = true;
    pending.players.push({username:'bob', connected:true, spectator:false});
    pending.pendingSkillType = 'REDISTRIBUTE_SCORE';
    pending.redistributionChoice = {eggId:'gift1', donors:{alice:5}, donorOrder:['alice'], recipients:['bob'], playerNames:{alice:'An', bob:'Bình'}};
    h.resolve({room:pending, rewardLevel:-2, points:0, skillType:'REDISTRIBUTE_SCORE'});
    await claim;
    assert.equal(h.vm.giftModalOpen, false);
    assert.equal(h.vm.skillTargetModalOpen, true);
    assert.deepEqual(Array.from(h.vm.redistributionDonors, p => p.label), ['An']);
    assert.deepEqual(Array.from(h.vm.redistributionRecipients, p => p.label), ['Bình']);

    const publicRoom = plain(pending);
    delete publicRoom.pendingSkillType; delete publicRoom.redistributionChoice;
    publicRoom.players.reverse(); publicRoom.players[0].displayName = 'Tên đổi sau khi mở';
    h.vm.redistributionPick.source = 'alice';
    h.hooks.applyRoom(publicRoom, true);
    assert.equal(h.vm.redistributionPick.source, 'alice');
    assert.deepEqual(Array.from(h.vm.redistributionRecipients, p => p.label), ['Bình']);
    assert.equal(h.vm.redistributionGiftPoints('alice'), 5);
    assert.equal(h.vm.submitRedistribution(false), undefined);
    h.vm.redistributionPick.target = 'bob';
    const use = h.vm.submitRedistribution(false);
    assert.equal(h.vm.submitRedistribution(false), undefined);
    await use;
    assert.deepEqual(h.redistributionCalls, [['GIFTS1','bob','REDISTRIBUTE_SCORE','alice','gift1']]);
    assert.equal(h.vm.room.status, 'FINISHED');
    assert.equal(h.vm.skillTargetModalOpen, false);
});

test('score redistribution displays each signed change once and names the player who triggered it', () => {
    const donor = setup('alice'), recipient = setup('bob'), spectator = setup('host');
    const room = donor.room(0, 5);
    room.players.push({username:'bob', connected:true, spectator:false});
    room.giftOpening = false;
    room.recentEvents = [{id:1, type:'REDISTRIBUTE_SCORE', actorUsername:'minh', actorDisplayName:'Minh',
        createdAt:room.serverTime, scoreChanges:{alice:-2.5, bob:2.5}}];
    donor.hooks.applyRoom(plain(room), true);
    assert.deepEqual(plain(donor.vm.redistributionNotice), {loss:true, points:'−2.5', message:'Minh vừa cướp điểm của bạn.'});
    assert.equal(donor.vm.skillHitEffect, null);

    const finished = plain(room); finished.status = 'FINISHED';
    recipient.hooks.applyRoom(finished, true);
    assert.deepEqual(plain(recipient.vm.redistributionNotice), {loss:false, points:'+2.5', message:'Minh vừa tặng điểm cho bạn.'});
    spectator.hooks.applyRoom(plain(room), true);
    assert.equal(spectator.vm.redistributionNotice, null);

    donor.expireNotices();
    donor.hooks.applyRoom(plain(room), false);
    assert.equal(donor.vm.redistributionNotice, null, 'a replayed event does not restart the notice');

    room.recentEvents[0].id++; room.recentEvents[0].createdAt -= 6000;
    donor.hooks.applyRoom(room, true);
    assert.equal(donor.vm.redistributionNotice, null, 'room history does not replay an expired notice');

    room.recentEvents[0].id++; room.recentEvents[0].createdAt = room.serverTime;
    room.recentEvents[0].actorUsername = 'alice'; room.recentEvents[0].actorDisplayName = 'Alice';
    donor.hooks.applyRoom(room, true);
    assert.equal(donor.vm.redistributionNotice.message, 'Bạn (Alice) vừa dùng Chia điểm.');
});

test('the final gift still shows score redistribution after the match finishes', async () => {
    for (const socketFirst of [false, true]) {
        const h = setup();
        h.vm.openGiftModal();
        const pending = h.vm.claimGift({id:'gift1'});
        const finished = h.room(0, 2);
        finished.status = 'FINISHED';
        finished.giftOpening = false;
        finished.giftDrop.gifts = [];
        if (socketFirst) h.hooks.applyRoom(plain(finished), true);
        h.resolve({room:finished,rewardLevel:-2,skillType:'REDISTRIBUTE_SCORE',redistributedPoints:6,points:0});
        await pending;
        h.hooks.applyRoom(plain(finished), true);
        assert.equal(h.vm.giftModalOpen, true);
        assert.equal(h.vm.lastGiftReward.redistributedPoints, 6);
        assert.equal(h.vm.skillTargetModalOpen, false);
        h.vm.dismissGiftReward();
        assert.equal(h.vm.giftModalOpen, false);
    }
});

test('host egg dashboard has four columns, keeps live claim history and is host-only',()=>{
 const main=fs.readFileSync(path.join(__dirname,'../question/views/battle_quiz_online.html'),'utf8');
 const view=fs.readFileSync(path.join(__dirname,'../question/views/battle_online_egg_host.html'),'utf8');
 assert.match(main,/ng-if="[^"]*vm\.isLumNgayMode\(\) && vm\.isHost\(\)"\s+src="vm\.eggHostTemplate"/);
 assert.equal((view.match(/<section class="egg-host-column/g)||[]).length,4);
 const h=setup('host'),latest=h.room(1,5);latest.giftDrop.claims=[{id:'gift1',username:'alice',rewardLevel:0,points:10}];h.hooks.applyRoom(latest,true);
 const stale=h.room(1,4);stale.giftDrop.claims=[];h.hooks.applyRoom(stale,true);
 assert.equal(h.vm.room.giftDrop.claims.length,1);assert.equal(h.vm.room.giftDrop.claims[0].username,'alice');
});
test('host can add one minute or finish the final egg phase',async()=>{
 const h=setup('host'),first=h.vm.room.giftOpeningEndsAt;
 await h.vm.extendGiftOpening();assert.deepEqual(h.extendCalls,[['GIFTS1']]);assert.equal(h.vm.room.giftOpeningEndsAt,first+60000);
 await h.vm.finishGiftOpening();assert.deepEqual(h.finishCalls,[['GIFTS1']]);assert.equal(h.vm.room.status,'FINISHED');assert.equal(h.vm.room.giftOpening,false);
});
test('one successful claim reveals an image, updates the pool and consumes a credit once',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});h.vm.claimGift({id:'gift1'});assert.equal(h.calls.length,1);
 assert.equal(h.vm.exerciseInputDisabled(),true);
 const result=h.room(0,2);result.giftDrop.gifts=[{id:'gift2'},{id:'gift3'},{id:'gift4'}];h.resolve({room:result,rewardLevel:14,points:150});await pending;
 assert.deepEqual(plain(h.vm.lastGiftReward),{level:14,points:150});assert.equal(h.vm.room.giftCredits,0);assert.equal(h.vm.room.giftDrop.gifts.length,3);
 assert.equal(h.vm.giftClaimDisabled(),true);assert.equal(h.vm.claimingGift,false);
 assert.equal(h.vm.giftModalOpen,true);h.vm.dismissGiftReward();assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.lastGiftReward,null);
});
test('old public/private snapshots cannot restore consumed gifts or credits',()=>{
 const h=setup();const claimed=h.room(0,4);claimed.giftDrop.gifts=[];claimed.players[1].score=150;h.hooks.applyRoom(claimed,false);
 const generic=h.room(9,3);delete generic.giftCredits;delete generic.giftCreditVersion;h.hooks.applyRoom(generic,true);
 assert.equal(h.vm.room.giftCredits,0);assert.equal(h.vm.room.giftDrop.gifts.length,0);assert.equal(h.vm.room.players[1].score,150);
 h.hooks.applyRoom(h.room(2,2),false);assert.equal(h.vm.room.giftCredits,0);assert.equal(h.vm.room.giftCreditVersion,4);
 h.hooks.applyRoom(h.room(0,1,'match2'),false);assert.equal(h.vm.room.giftCreditVersion,1);
});
test('a late claim response from the previous match does not reveal its old prize',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});h.hooks.applyRoom(h.room(0,1,'match2'),false);
 h.resolve({room:h.room(0,2,'match1'),rewardLevel:14,points:150});await pending;
 assert.equal(h.vm.room.giftDrop.gameId,'match2');assert.equal(h.vm.lastGiftReward,null);
});
test('answers only earn credits; the modal opens when the server starts the egg phase',async()=>{
 for(const correct of [false,true]) {
  const h=setup(),room=h.room(0);room.giftOpening=false;room.giftOpeningEndsAt=0;room.matchEndsAt=Date.now()+60000;
  room.videoSynchronized=true;room.videoPhase='ANSWERING';room.questionEndsAt=Date.now()+30000;room.currentQuestion={id:7,sequence:1,question:'hello',answers:[{key:'A',text:'xin chào'}],exercise:{videoUrl:'https://example.test/video',answerMode:'TEXT',type:11,items:[{id:'103',number:1}]}};
  h.hooks.applyRoom(room,false);h.vm.exerciseAnswers={'103':['answer']};
  h.vm.submitExercise(false);
  assert.equal(h.answerCalls.length,1);const next=h.room(correct?1:0,2);next.giftOpening=false;next.giftOpeningEndsAt=0;
  next.videoSynchronized=true;next.videoPhase='ANSWERING';next.questionEndsAt=Date.now()+30000;next.currentQuestion={id:8,sequence:2,question:'next',answers:[{key:'A',text:'next'}],exercise:{videoUrl:'https://example.test/video',answerMode:'TEXT',type:11,items:[{id:'104',number:2}]}};
  h.resolveAnswer({correct,correctAnswer:'xin chào',room:next});await Promise.resolve();
  assert.equal(h.vm.giftModalOpen,false);assert.equal(h.vm.answerLocked,false);
  if(correct){const opening=h.room(1,3);opening.videoSynchronized=true;h.hooks.applyRoom(opening,false);assert.equal(h.vm.giftModalOpen,true);}
 }
});
test('a non-video correct answer immediately shows three eggs and one pick returns to the quiz',async()=>{
 const h=setup(),active=h.room(0);active.videoSynchronized=false;active.giftOpening=false;active.giftOpeningEndsAt=0;
 active.giftDrop.capacity=3;active.currentQuestion={id:7,sequence:1,question:'hello',answers:[{key:'A',text:'xin chào'}]};h.hooks.applyRoom(active,false);
 h.vm.answer(active.currentQuestion.answers[0]);assert.equal(h.answerCalls.length,1);
 const next=h.room(1,2);next.videoSynchronized=false;next.giftOpening=false;next.giftOpeningEndsAt=0;next.giftDrop.capacity=3;
 next.currentQuestion={id:8,sequence:2,question:'next',answers:[{key:'A',text:'next'}]};h.resolveAnswer({correct:true,room:next});await Promise.resolve();
 assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.room.giftDrop.gifts.length,3);assert.equal(h.vm.room.giftCredits,1);assert.equal(h.vm.giftClaimDisabled(),false);
 const pending=h.vm.claimGift({id:'gift1'}),claimed=h.room(0,3);claimed.videoSynchronized=false;claimed.giftOpening=false;claimed.giftOpeningEndsAt=0;claimed.giftDrop.capacity=3;
 claimed.giftDrop.gifts=[{id:'gift2'},{id:'gift3'},{id:'gift4'}];h.resolve({rewardLevel:2,points:30,room:claimed});await pending;
 assert.deepEqual(plain(h.vm.lastGiftReward),{level:2,points:30});h.vm.dismissGiftReward();assert.equal(h.vm.giftModalOpen,false);
});
test('modal blocks question submission and keyboard shortcuts until it is dismissed',()=>{
 const h=setup(),active=h.room();active.currentQuestion={id:7,sequence:1,question:'hello',answers:[{key:'A',text:'xin chào'}]};h.hooks.applyRoom(active,false);h.vm.openGiftModal();assert.equal(h.bodyClasses.has('battle-gift-modal-open'),true);
 h.vm.answer(h.vm.room.currentQuestion.answers[0]);h.events.keydown({key:'A',preventDefault(){}});
 assert.equal(h.answerCalls.length,0);assert.equal(h.vm.exerciseInputDisabled(),true);
 h.vm.dismissGiftReward();assert.equal(h.vm.giftModalOpen,true,'clicking the selection backdrop does not dismiss it');
 h.events.keydown({key:'Escape',preventDefault(){}});assert.equal(h.vm.giftModalOpen,true);
 assert.equal(h.vm.room.giftCredits,1);assert.equal(h.bodyClasses.has('battle-gift-modal-open'),true);
});
test('the same final modal lets a player use every earned credit',async()=>{
 const h=setup();h.hooks.applyRoom(h.room(3),false);h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 h.vm.closeGiftModal();assert.equal(h.vm.giftModalOpen,true,'cannot close a request in progress');
 h.resolve({room:h.room(2,2),rewardLevel:3,points:40});await pending;
 h.vm.claimGift({id:'gift2'});assert.equal(h.calls.length,1);h.vm.dismissGiftReward();
 h.vm.claimGift({id:'gift2'});assert.equal(h.calls.length,2);assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.room.giftCredits,2);
});
test('a modal awaiting a private snapshot stays open until its three eggs are loaded',()=>{
 const h=setup(),empty=h.room();empty.giftDrop.gifts=[];h.hooks.applyRoom(empty,false);h.vm.openGiftModal();
 assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.room.giftDrop.gifts.length,0);
 h.hooks.applyRoom(h.room(1,2),false);assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.room.giftDrop.gifts.length,3);
});
test('public updates carry history without erasing or replacing a players private eggs',()=>{
 const h=setup();h.vm.openGiftModal();const generic=h.room(1,2);generic.giftDrop.gifts=null;
 generic.giftDrop.claims=[{id:'bobEgg',username:'bob',rewardLevel:0,points:10}];delete generic.giftCredits;delete generic.giftCreditVersion;
 h.hooks.applyRoom(generic,true);assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.room.giftDrop.gifts.length,3);
 assert.equal(h.vm.room.giftDrop.gifts[0].id,'gift1');assert.equal(h.vm.room.giftDrop.claims[0].username,'bob');
});
test('an earlier private claim result still updates its pool after a newer public event from another player',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 const generic=h.room(1,7);generic.giftDrop.gifts=null;generic.giftDrop.poolVersion=null;generic.giftDrop.claims=[{id:'bobEgg',username:'bob'}];
 delete generic.giftCredits;delete generic.giftCreditVersion;h.hooks.applyRoom(generic,true);
 const claimed=h.room(0,5);claimed.giftDrop.poolVersion=2;claimed.giftDrop.gifts=[{id:'gift2'},{id:'gift3'},{id:'gift4'}];
 h.resolve({rewardLevel:0,points:10,room:claimed});await pending;
 assert.equal(h.vm.room.giftDrop.version,7);assert.equal(h.vm.room.giftDrop.poolVersion,2);
 assert.equal(h.vm.room.giftDrop.claims[0].username,'bob');assert.equal(h.vm.room.giftDrop.gifts.some(egg=>egg.id==='gift1'),false);
 assert.equal(h.vm.room.giftCredits,0);
});
test('a lost claim preserves the selection modal and credit so another egg can be picked',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 h.reject({status:409,data:{message:'Gift already claimed'}});await pending;
 assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.lastGiftReward,null);assert.equal(h.vm.room.giftCredits,1);assert.equal(h.vm.claimingGift,false);
});
test('finishing the match or destroying the view releases the modal and body scroll lock',()=>{
 const h=setup();h.vm.openGiftModal();const done=h.room();done.status='FINISHED';h.hooks.applyRoom(done,false);
 assert.equal(h.vm.giftModalOpen,false);assert.equal(h.bodyClasses.has('battle-gift-modal-open'),false);
 h.hooks.applyRoom(h.room(1,1,'match2'),false);h.vm.openGiftModal();h.destroy();
 assert.equal(h.vm.giftModalOpen,false);assert.equal(h.bodyClasses.has('battle-gift-modal-open'),false);
});
test('a late answer response cannot reopen the modal after the match finishes',async()=>{
 const h=setup(),active=h.room(0);active.giftOpening=false;active.currentQuestion={id:7,sequence:1,question:'hello',answers:[{key:'A',text:'xin chào'}]};h.hooks.applyRoom(active,false);h.vm.answer(h.vm.room.currentQuestion.answers[0]);
 const done=h.room(0,2);done.status='FINISHED';h.hooks.applyRoom(done,false);
 h.resolveAnswer({correct:true,room:h.room(1,2)});await Promise.resolve();
 assert.equal(h.vm.room.status,'FINISHED');assert.equal(h.vm.giftModalOpen,false);
});
test('a rotten egg uses the generated asset and preserves a fractional reward',async()=>{
 const h=setup();h.vm.openGiftModal();const pending=h.vm.claimGift({id:'gift1'});
 const next=h.room(0,2);next.players[1].score=0.5;h.resolve({rewardLevel:-1,points:0.5,room:next});await pending;
 assert.deepEqual(plain(h.vm.lastGiftReward),{level:-1,points:0.5});assert.equal(h.vm.room.players[1].score,0.5);
 assert.equal(h.vm.getGiftRewardLabel(-1),'Trứng thối');
 assert.ok(fs.existsSync(path.join(__dirname,'..',h.vm.getGiftRewardImage(-1).split('?')[0])));
 h.vm.dismissGiftReward();assert.equal(h.vm.giftModalOpen,true);assert.equal(h.vm.lastGiftReward,null);
});

test('personal ball effects survive public and stale updates, replace strength and expire without leaking to spectators',()=>{
 const h=setup(),first=h.room(3,4);
 first.giftDrop.dragonBallBoostStars=7;first.giftDrop.dragonBallBoostEndsAt=first.serverTime+20000;
 first.giftDrop.dragonBallBoostPetLabel='Pikachu';h.hooks.applyRoom(first,false);
 assert.equal(h.vm.giftDragonBallBoostSeconds(),20);
 assert.match(h.vm.giftDragonBallBoostImage(),/dragon-ball-7\/pet.png/);
 const publicRoom=h.room(3,5);delete publicRoom.giftDrop.gifts;delete publicRoom.giftDrop.poolVersion;
 publicRoom.giftDrop.dragonBallBoostEndsAt=0;h.hooks.applyRoom(publicRoom,true);
 assert.equal(h.vm.room.giftDrop.dragonBallBoostStars,7);
 const second=h.room(3,6);second.serverTime=first.serverTime+5000;
 second.giftDrop.dragonBallBoostStars=1;second.giftDrop.dragonBallBoostEndsAt=second.serverTime+20000;
 second.giftDrop.dragonBallBoostPetLabel='Future pet';h.hooks.applyRoom(second,false);
 assert.equal(h.vm.room.giftDrop.dragonBallBoostStars,1);assert.equal(h.vm.giftDragonBallBoostSeconds(),20);
 h.hooks.applyRoom(first,false);assert.equal(h.vm.room.giftDrop.dragonBallBoostStars,1);
 const expiry=h.room(3,7);expiry.serverTime=second.giftDrop.dragonBallBoostEndsAt;
 expiry.giftDrop={...second.giftDrop,version:7,poolVersion:7};h.hooks.applyRoom(expiry,false);
 assert.equal(h.vm.giftDragonBallBoostSeconds(),0);
 h.hooks.applyRoom(h.room(3,1,'new-match'),false);assert.equal(h.vm.giftDragonBallBoostSeconds(),0);
 const host=setup('host');host.hooks.applyRoom(second,false);assert.equal(host.vm.giftDragonBallBoostSeconds(),0);
});
