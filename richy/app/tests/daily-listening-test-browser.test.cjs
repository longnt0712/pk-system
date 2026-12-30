const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const playwright=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
const app=path.join(__dirname,'..'),repo=path.resolve(app,'../..');
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(fs.existsSync);
const old={id:21,question:'Listening cũ',pronounce:'http://daily-listening-creator.test/audio.wav',motherTongue:'<p>one two three four five six seven eight nine ten.</p>',
 questionType:{id:6},status:5,user:{id:7},questionTopics:[{id:10,topic:{id:2}}],questionAnswers:[{id:8,answer:{id:9,answer:'Keep'}}],correctAnswer:3,timeReviewd:142};
const css=['assets/css/external/bootstrap.min.css','assets/css/external/font-awesome.min.css','assets/css/components-md.min.css','assets/css/test-builder.css','assets/css/daily-listening-builder.css','assets/css/daily-listening-player.css','assets/css/comprehensive-listening.css','assets/css/comprehensive-folders.css'].map(name=>fs.readFileSync(path.join(app,name),'utf8')).join('\n');
const shared={...old,title:old.question,questionType:{id:11},testFormat:'DAILY_LISTENING',status:7};
async function fixture(browser,width,learner=false,record=shared,options={}){
 const page=await browser.newPage({viewport:{width,height:options.height||950},hasTouch:!!options.touch,timezoneId:'Asia/Bangkok'}),errors=[];page.setDefaultTimeout(12000);
 page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(/(?:daily_listening_import_modal|test_folder_explorer|comprehensive_move_test_folder_modal)\.html$/.test(url.pathname))return route.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(app,'question/views/'+url.pathname.split('/').pop()),'utf8')});
  if(url.pathname==='/audio.wav'){
   const audio=Buffer.alloc(44+8000*2*10);audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVE',8);audio.write('fmt ',12);
   audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);audio.writeUInt32LE(8000,24);audio.writeUInt32LE(16000,28);audio.writeUInt16LE(2,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(audio.length-44,40);
   const range=route.request().headers()['range'];
   if(range){const match=range.match(/bytes=(\d+)-(\d*)/),start=Number(match[1]),end=match[2]?Math.min(Number(match[2]),audio.length-1):audio.length-1;
    return route.fulfill({status:206,contentType:'audio/wav',headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+audio.length},body:audio.subarray(start,end+1)});}
   return route.fulfill({contentType:'audio/wav',headers:{'Accept-Ranges':'bytes'},body:audio});
  }
  if(/fontawesome-webfont\.(woff2?|ttf|eot)/.test(url.pathname))return route.fulfill({body:fs.readFileSync(path.join(app,'assets/fonts/'+url.pathname.split('/').pop()))});
  return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'});
 });
 await page.goto('http://daily-listening-creator.test');
 if(options.reducedMotion)await page.emulateMedia({reducedMotion:'reduce'});
 async function mount(){
  const template=fs.readFileSync(path.join(app,'question/views/'+(learner?'view.html':'create_daily_listening_test.html')),'utf8');
  await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+
   'body{padding:16px!important;}main{max-width:1200px;margin:auto;padding:0 15px;}*{box-sizing:border-box;}@media(max-width:600px){body{padding:8px!important;}}</style></head><body><main id="qa" ng-controller="'+(learner?'ViewController':'DailyListeningTestController')+' as vm">'+template+'</main></body></html>');
  for(const script of ['jquery.min.js','angular.min.js','angular-sanitize.min.js','ui-bootstrap-tpls.min.js'])await page.addScriptTag({path:path.join(app,'assets/scripts/external/'+script)});
  if(options.visualViewport)await page.evaluate(dimensions=>{window.qaViewport=new EventTarget();Object.assign(qaViewport,{offsetTop:0,offsetLeft:0,scale:1},dimensions);Object.defineProperty(window,'visualViewport',{configurable:true,value:qaViewport});},options.visualViewport);
  if(options.dark){
   const shellStyles=Array.from(fs.readFileSync(path.join(app,'index.html'),'utf8').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),match=>match[1]).join('\n');
   await page.addStyleTag({content:shellStyles});
   await page.evaluate(()=>{document.documentElement.classList.add('global-dark-mode');document.body.classList.add('global-dark-mode');});
  }
  if(options.youtube)await page.evaluate(options=>{
   window.ytCalls=[];window.YT={PlayerState:{PLAYING:1,PAUSED:2,BUFFERING:3,ENDED:0},Player:function(id,config){
    let state=2,time=12;const host=document.getElementById(id);host.style.cssText='height:100%;display:grid;place-content:center;text-align:center;background:linear-gradient(140deg,#213a5d,#4f789b);color:white;font-family:system-ui';
    host.innerHTML='<div style="font-size:36px;margin-bottom:16px">▶</div><div style="font-size:18px;font-weight:600">Listening practice</div><div style="font-size:12px;opacity:.7;margin-top:8px">YouTube · Video preview</div>';
    this.getCurrentTime=()=>time;this.getDuration=()=>options.youtubeDuration||120;this.getPlayerState=()=>state;
    this.seekTo=value=>{time=value;ytCalls.push(['seek',value]);};this.setPlaybackRate=value=>ytCalls.push(['speed',value]);this.getAvailablePlaybackRates=()=>[.5,1,1.5,2];this.setVolume=value=>ytCalls.push(['volume',value]);
    this.playVideo=()=>{state=1;ytCalls.push(['play']);config.events.onStateChange({data:state,target:this});};
    this.pauseVideo=()=>{state=2;ytCalls.push(['pause']);config.events.onStateChange({data:state,target:this});};this.stopVideo=()=>{state=0;};this.destroy=()=>{host.remove();};
    window.ytPreview=this;if(options.holdYoutubeReady)window.releaseYoutubeReady=()=>config.events.onReady({target:this});else setTimeout(()=>config.events.onReady({target:this}),options.youtubeReadyDelay||0);
   }};
  },options);
  await page.evaluate(({learner,record,options})=>{
   window.App={initAjax(){}};localStorage.setItem('fillingGapRatePercent','100');
   (options.localDrafts||[]).forEach(draft=>localStorage.setItem('daily-listening-progress:v1:7:'+draft.card.id,JSON.stringify(draft)));
   if(options.resumeDashboard)sessionStorage.setItem('daily-listening-dashboard-resume:v1:7',String(options.resumeDashboard));
   window.learningDrafts=options.serverDrafts||[];window.draftSaves=[];window.getOneCalls=[];
   window.records=[structuredClone(record),{...structuredClone(record),id:22,question:'Other teacher',title:'Other teacher',user:{id:8}},
    {...structuredClone(record),id:23,question:'Vocabulary',status:1,questionType:{id:6},testFormat:null,pronounce:''}];window.statusCalls=[];window.saveCalls=[];window.pageCalls=[];window.results=[];
   const cookie=JSON.stringify({id:7,username:'Teacher',roles:[{name:'ROLE_ADMIN'}],person:{firstName:'Teacher'}});
   angular.module('Hrm.Question',['ui.bootstrap','ngSanitize']).value('settings',{})
    .value('TestWordExport',{open(){throw Error('Unexpected export in folder test');}})
    .value('$cookies',{get(){return cookie;},getAll(){return{'education.user':cookie};}})
    .value('$location',{path(){return learner?'/daily_listening/21':'/create_daily_listening_test';},search(){return {};}})
    .value('$stateParams',learner?{dailyListeningId:String(record.id)}:{})
    .value('Utilities',{}).value('blockUI',{start(){},stop(){}}).value('TopicService',{})
    .value('toastr',{success(){},error(){},warning(){},info(){}})
    .run(['$rootScope',root=>{root.settings={layout:{}};}])
    .factory('QuestionService',['$q',function(q){return{
     updateTestTitle(id,title){window.renameCalls=window.renameCalls||[];window.renameCalls.push({id,title});const d=q.defer();function finish(){
      if(window.failRename){d.reject({data:{message:'Không lưu được tên bài thử nghiệm'}});return;}
      const row=window.records.find(item=>item.id===id);row.title=title;row.question=title;d.resolve({id,title});
     }if(window.holdRename)window.releaseRename=finish;else finish();return d.promise;},
     updateTestStatus(id,status){window.statusCalls.push({id,status});const d=q.defer();function finish(){if(window.failStatus){d.reject({data:{message:'Xuất bản lỗi thử nghiệm'}});return;}const row=window.records.find(item=>item.id===id);row.status=status;d.resolve({id,status});}if(window.holdStatus)window.releaseStatus=finish;else finish();return d.promise;},
     getDailyListeningTests(dto,index,size){window.pageCalls.push(structuredClone(dto));
      const data=window.records.filter(item=>item.questionType.id===11&&item.testFormat==='DAILY_LISTENING'&&(item.status===7 || dto.status===9&&item.status===6)&&
       (!dto.withoutTestFolder||!item.testFolderId)&&(!dto.testFolderId||item.testFolderId===dto.testFolderId)&&(!dto.textSearch||item.question.includes(dto.textSearch)));
      return q.when({content:structuredClone(data.slice((index-1)*size,index*size)),totalElements:data.length});},
     getLegacyDailyListening(dto,index,size){const data=window.records.filter(item=>item.questionType.id===6&&(dto.status===3||item.status===5)&&item.pronounce&&item.motherTongue&&(!dto.textSearch||item.question.includes(dto.textSearch)));
      return q.when({content:structuredClone(data.slice((index-1)*size,index*size)),totalElements:data.length});},
     migrateDailyListening(id){const dto=structuredClone(window.records.find(item=>item.id===id));return this.saveDailyListening({...dto,userId:dto.user.id,questionType:{id:11},testFormat:'DAILY_LISTENING',status:7});},
     getOne(id){window.getOneCalls.push(id);const result=structuredClone(window.records.find(item=>String(item.id)===String(id)));if(!options.lessonDelay)return q.when(result);const deferred=q.defer();setTimeout(()=>deferred.resolve(result),options.lessonDelay);return deferred.promise;},
     saveDailyListening(dto){window.saveCalls.push(structuredClone(dto));const deferred=q.defer();function finish(){
      if(window.failSave||(window.failSaveId!=null&&window.failSaveId===dto.id)){deferred.reject({data:{message:'Lưu lỗi thử nghiệm'}});return;}
      const saved={...structuredClone(dto),id:dto.id||30+window.saveCalls.length,title:dto.question,user:{id:dto.userId||7}};
      const index=window.records.findIndex(item=>item.id===saved.id);if(index>=0)window.records[index]=saved;else window.records.push(saved);
      deferred.resolve(structuredClone(saved));}
      if(window.holdSave)window.releaseSave=finish;else finish();return deferred.promise;
     },
     getTableDefinitionQuestions(){return[];},getLearningDrafts(){if(!options.draftsDelay)return q.when(structuredClone(window.learningDrafts));const deferred=q.defer();setTimeout(()=>deferred.resolve(structuredClone(window.learningDrafts)),options.draftsDelay);return deferred.promise;},saveLearningDraft(dto){window.draftSaves.push(structuredClone(dto));return q.when({id:1});},deleteLearningDraft(){return q.when(true);},
     saveTestResult(dto){window.results.push(structuredClone(dto));return q.when({id:101});}
    };}]);
  },{learner,record,options});
  for(const helper of ['ComprehensiveVideo','ComprehensiveListening','ComprehensiveFolders','DailyListeningTimestamps','DailyListeningMobile'])await page.addScriptTag({path:path.join(app,'question/business/'+helper+'.js')});
  await page.evaluate(()=>{
   window.folders=[];window.folderCalls=[];window.moveCalls=[];window.folderSaveCalls=[];
   angular.module('Hrm.Question').factory('TestFolderService',['$q',q=>({
    getTestFolders(all,mode){window.folderCalls.push(mode);return q.when(structuredClone(window.folders));},
    saveTestFolder(dto){window.folderSaveCalls.push(structuredClone(dto));const deferred=q.defer();function finish(){
     if(window.failFolderSave){deferred.reject({data:{message:'Không chuyển được folder thử nghiệm'}});return;}
     const saved={...structuredClone(dto),id:dto.id||window.folders.length+1,ownerId:7,ownerName:'Teacher',canManage:true};const index=window.folders.findIndex(item=>item.id===saved.id);if(index>=0)window.folders[index]=saved;else window.folders.push(saved);deferred.resolve(saved);
    }if(window.holdFolderSave)window.releaseFolderSave=finish;else finish();return deferred.promise;},
    moveTest(id,folderId){window.moveCalls.push({id,folderId});const deferred=q.defer();function finish(){if(window.failMove || window.failMoveId===id){deferred.reject({data:{message:'Di chuyển lỗi thử nghiệm'}});return;}
     const item=window.records.find(item=>item.id===id);item.testFolderId=folderId;item.testFolder=structuredClone(window.folders.find(folder=>folder.id===folderId)||null);deferred.resolve(structuredClone(item));}
     if(window.holdMove)window.releaseMove=finish;else finish();return deferred.promise;}
   })]);
  });
  await page.addScriptTag({path:path.join(app,'question/controllers/'+(learner?'ViewController':'DailyListeningTestController')+'.js')});
  await page.evaluate(()=>{angular.bootstrap(document.getElementById('qa'),['Hrm.Question']);window.qaVm=angular.element(document.getElementById('qa')).scope().vm;});
 }
 await mount();return{page,errors,mount};
}
test('shared creator retains updates but resets new lessons for consecutive creates and retry on desktop/mobile',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const {page,errors}=await fixture(browser,width);
  await page.getByRole('heading',{name:'Listening cũ',exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Other teacher'}).count(),1);assert.equal(await page.getByRole('heading',{name:'Vocabulary',exact:true}).count(),0);
  await page.locator('article').filter({has:page.getByRole('heading',{name:'Listening cũ',exact:true})}).getByRole('button',{name:'Sửa bài',exact:true}).click();
  await page.waitForFunction(()=>window.qaVm.draft.id===21);
  await page.getByRole('textbox',{name:/Tên bài/}).fill('Listening cũ đã sửa');await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Đã lưu bài'}).waitFor();
  const saved=await page.evaluate(()=>window.saveCalls[0]);assert.equal(saved.id,21);assert.equal(saved.motherTongue,old.motherTongue);assert.deepEqual(saved.questionTopics,old.questionTopics);assert.deepEqual(saved.questionAnswers,old.questionAnswers);
  assert.equal(await page.evaluate(()=>window.qaVm.draft.id),21);assert.equal(await page.getByRole('textbox',{name:/Tên bài/}).inputValue(),'Listening cũ đã sửa');
  assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'one two three four five six seven eight nine ten.');
  assert.match(await page.getByRole('link',{name:'Mở bài đã lưu',exact:true}).getAttribute('href'),/daily_listening\/21$/);assert.equal(await page.evaluate(()=>window.pageCalls.length),1);
  const explorer=page.locator('.daily-listening-catalog test-folder-explorer');
  await explorer.getByRole('button',{name:'Tạo folder',exact:true}).click();await explorer.getByRole('textbox',{name:'Tên folder',exact:true}).fill('Batch lessons');
  await explorer.getByRole('button',{name:'Lưu folder',exact:true}).click();await explorer.locator('.test-explorer-folder').filter({hasText:'Batch lessons'}).click();
  await page.waitForFunction(()=>qaVm.catalogTestFolderId===1&&!qaVm.loading);
  await page.getByRole('button',{name:'Tạo bài mới',exact:true}).click();
  await page.getByRole('textbox',{name:/Tên bài/}).fill('First new lesson');
  await page.getByRole('textbox',{name:'Link audio hoặc YouTube',exact:true}).fill('http://daily-listening-creator.test/audio.wav');
  await page.getByRole('textbox',{name:'Transcript',exact:true}).fill('one two three four five six seven eight nine ten.');
  await page.evaluate(()=>window.holdSave=true);await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Đang lưu...',exact:true}).isDisabled(),true);
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>qaVm.save()));assert.equal(await page.evaluate(()=>saveCalls.length),2);
  await page.evaluate(()=>{window.holdSave=false;window.releaseSave();});await page.getByRole('status').filter({hasText:'Đã lưu bài'}).waitFor();
  assert.equal(await page.getByRole('spinbutton').count(),0);
  const fresh=await page.evaluate(()=>({draft:qaVm.draft,transcript:qaVm.transcript,original:qaVm.originalTranscript,plain:qaVm.originalTranscriptText}));
  assert.equal(fresh.draft.id,undefined);assert.equal(fresh.draft.question,'');assert.equal(fresh.draft.pronounce,'');assert.equal(fresh.transcript,'');assert.equal(fresh.original,'');assert.equal(fresh.plain,'');
  assert.equal(fresh.draft.status,7);assert.equal(fresh.draft.questionType.id,11);assert.equal(fresh.draft.testFormat,'DAILY_LISTENING');assert.equal(fresh.draft.testFolderId,1);assert.equal(await page.getByRole('combobox',{name:'Chọn folder',exact:true}).locator('option:checked').textContent(),'Batch lessons');assert.deepEqual(fresh.draft.questionAnswers,[]);assert.deepEqual(fresh.draft.questionTopics,[]);assert.deepEqual(fresh.draft.subQuestions,[]);
  assert.equal(await page.getByRole('textbox',{name:/Tên bài/}).inputValue(),'');assert.equal(await page.getByRole('textbox',{name:'Link audio hoặc YouTube',exact:true}).inputValue(),'');assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'');
  assert.equal(await page.getByRole('link',{name:'Mở bài đã lưu',exact:true}).count(),0);await page.getByRole('heading',{name:'First new lesson',exact:true}).waitFor();
  const firstCreated=await page.evaluate(()=>structuredClone(records.find(item=>item.question==='First new lesson')));assert.equal(await page.evaluate(()=>saveCalls[1].id),undefined);
  await page.getByRole('textbox',{name:/Tên bài/}).fill('Second new lesson');
  await page.getByRole('textbox',{name:'Link audio hoặc YouTube',exact:true}).fill('http://daily-listening-creator.test/audio.wav');
  await page.getByRole('textbox',{name:'Transcript',exact:true}).fill('An entirely different listening transcript eleven.');
  await page.evaluate(()=>window.failSave=true);await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).click();await page.getByRole('alert').filter({hasText:'Lưu lỗi thử nghiệm'}).waitFor();
  assert.equal(await page.getByRole('textbox',{name:/Tên bài/}).inputValue(),'Second new lesson');assert.equal(await page.getByRole('textbox',{name:'Link audio hoặc YouTube',exact:true}).inputValue(),'http://daily-listening-creator.test/audio.wav');assert.match(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),/eleven/);
  assert.equal(await page.evaluate(()=>qaVm.draft.id),undefined);assert.equal(await page.evaluate(()=>qaVm.draft.testFolderId),1);
  await page.evaluate(()=>window.failSave=false);await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã lưu bài'}).waitFor();
  const creates=await page.evaluate(()=>({calls:saveCalls.slice(1),first:records.find(item=>item.question==='First new lesson'),second:records.find(item=>item.question==='Second new lesson'),ids:qaVm.items.map(item=>item.id)}));
  assert.equal(creates.calls.length,3);assert.ok(creates.calls.every(item=>item.id===undefined&&item.testFolderId===1));assert.deepEqual(creates.first,firstCreated);assert.notEqual(creates.second.id,firstCreated.id);assert.ok(creates.ids.includes(firstCreated.id)&&creates.ids.includes(creates.second.id));
  assert.equal(await page.evaluate(()=>qaVm.draft.id),undefined);assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'');assert.equal(await page.getByRole('link',{name:'Mở bài đã lưu',exact:true}).count(),0);
  await page.getByRole('heading',{name:'Second new lesson',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  fs.mkdirSync(path.join(repo,'.tmp'),{recursive:true});await page.screenshot({path:path.join(repo,'.tmp/daily-listening-creator-'+width+'.png'),fullPage:true});
  assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});
test('standalone page uses the complete old gap engine and saves success at 90% without a topic',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const {page,errors,mount}=await fixture(browser,width,true,{...shared,motherTongue:'one two three four five six seven eight nine ten.'});
  await page.locator('input[id^="gap-number-"]').first().waitFor();
  assert.equal(await page.getByRole('button',{name:/Hiện Title|Ẩn Title/}).count(),0);
  assert.equal(await page.evaluate(()=>window.qaVm.currentCard.id),21);
  const answers=await page.evaluate(()=>Object.entries(window.qaVm.gapAnswers));assert.equal(answers.length,10);
  for(const [index,answer] of answers.slice(0,8)){
   await page.locator('#gap-number-'+index).fill(answer);
   await page.waitForFunction(next=>document.activeElement.id==='gap-number-'+next,Number(index)+1);
   if(width===1366&&Number(index)===2){
    await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>window.qaVm.saveDailyListeningDraft()));
    await page.reload();await mount();
    await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
    await page.waitForFunction(()=>window.qaVm.dailyListeningDraftRestored===true);
    assert.equal(await page.locator('#gap-number-0').inputValue(),answers[0][1]);
    assert.equal(await page.evaluate(()=>Object.values(window.qaVm.gapCorrectMap).filter(Boolean).length),3);
   }
  }
  assert.equal(await page.evaluate(()=>window.results.length),0);assert.equal(await page.evaluate(()=>window.qaVm.percentage),80);
  fs.mkdirSync(path.join(repo,'.tmp'),{recursive:true});await page.screenshot({path:path.join(repo,'.tmp/daily-listening-standalone-'+width+'.png'),fullPage:true});
  await page.locator('#gap-number-'+answers[8][0]).fill(answers[8][1]);await page.waitForFunction(()=>window.results.length===1);
  const result=await page.evaluate(()=>window.results[0]);assert.equal(result.testType,3);assert.equal(result.sourceQuestionId,21);assert.equal(result.resultStatus,'SUCCESS');assert.equal(result.testTime,'GAPS 90%');
  assert.equal(await page.evaluate(()=>window.pageCalls.length),0);assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});
test('marked and unmarked legacy listening migrate into the shared library with original ids and retryable failures',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const {page,errors}=await fixture(browser,width);
  await page.evaluate(record=>{
   window.records.push({...structuredClone(record),id:51,question:'Bài nghe chung',title:'Bài nghe chung',user:{id:26},questionType:{id:11},testFormat:'DAILY_LISTENING',status:7},
    {...structuredClone(record),id:52,question:'Track cũ 1',status:5,user:{id:26}},
    {...structuredClone(record),id:53,question:'Track cũ 2',status:4,user:{id:26}},
    {...structuredClone(record),id:54,question:'Flashcard chưa có audio',pronounce:'javascript:bad',status:1,user:{id:26}});
  },old);
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>window.qaVm.load()));
  await page.getByRole('heading',{name:'Bài nghe chung',exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Track cũ 1',exact:true}).count(),0);
  await page.getByRole('button',{name:'Chuyển bài cũ vào kho chung',exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.getByRole('checkbox',{name:'Chọn Track cũ 1',exact:true}).waitFor();
  assert.equal(await dialog.getByRole('checkbox',{name:'Chọn Track cũ 2',exact:true}).count(),0);
  await dialog.getByRole('checkbox',{name:'Bao gồm flashcard chưa đánh dấu Listening',exact:true}).check();
  await dialog.getByRole('checkbox',{name:'Chọn Track cũ 2',exact:true}).waitFor();
  assert.equal(await dialog.getByRole('checkbox',{name:'Chọn Flashcard chưa có audio',exact:true}).isDisabled(),true);
  await dialog.getByRole('button',{name:'Chọn bài hợp lệ trên trang này',exact:true}).click();
  await page.evaluate(()=>{window.holdSave=true;window.failSaveId=53;});
  await dialog.getByRole('button',{name:/^Đưa sang Daily Listening \(2\)/}).click();
  await dialog.getByRole('button',{name:'Đang chuyển...',exact:true}).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'Đang chuyển...',exact:true}).isDisabled(),true);
  assert.equal(await dialog.locator('.modal-footer').getByRole('button',{name:'Đóng',exact:true}).isDisabled(),true);
  assert.equal(await page.getByRole('combobox',{name:'Nguồn bài nghe',exact:true}).count(),0);
  await page.waitForFunction(()=>window.saveCalls.length===1);
  await page.evaluate(()=>{window.holdSave=false;window.releaseSave();});
  await dialog.getByRole('alert').filter({hasText:'Lưu lỗi thử nghiệm'}).waitFor();
  assert.equal(await dialog.getByRole('checkbox',{name:'Chọn Track cũ 1',exact:true}).count(),0);
  assert.equal(await dialog.getByRole('checkbox',{name:'Chọn Track cũ 2',exact:true}).isChecked(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.screenshot({path:path.join(repo,'.tmp/daily-listening-import-'+width+'.png'),fullPage:true});
  await page.evaluate(()=>window.failSaveId=null);
  await dialog.getByRole('button',{name:/^Đưa sang Daily Listening \(1\)/}).click();
  await dialog.getByRole('button',{name:'Chọn sau',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  await page.getByRole('heading',{name:'Track cũ 1',exact:true}).waitFor();await page.getByRole('heading',{name:'Track cũ 2',exact:true}).waitFor();
  const moved=await page.evaluate(()=>window.records.find(item=>item.id===52));
  assert.equal(moved.status,7);assert.equal(moved.testFormat,'DAILY_LISTENING');assert.equal(moved.questionType.id,11);assert.equal(moved.user.id,26);assert.equal(moved.motherTongue,old.motherTongue);
  assert.equal(moved.correctAnswer,old.correctAnswer);assert.equal(moved.timeReviewd,142);assert.deepEqual(moved.questionAnswers,old.questionAnswers);assert.deepEqual(moved.questionTopics,old.questionTopics);
  assert.equal(await page.evaluate(()=>window.saveCalls.filter(item=>item.id===52).length),1);
  assert.equal(await page.evaluate(()=>window.saveCalls.filter(item=>item.id===53).length),2);
  assert.equal(await page.evaluate(()=>window.records.filter(item=>item.id===52).length),1);
  await page.getByRole('button',{name:'Chuyển bài cũ vào kho chung',exact:true}).click();
  await dialog.getByRole('checkbox',{name:'Bao gồm flashcard chưa đánh dấu Listening',exact:true}).check();await dialog.getByRole('checkbox',{name:'Chọn Flashcard chưa có audio',exact:true}).waitFor();
  assert.equal(await dialog.getByRole('checkbox',{name:'Chọn Track cũ 1',exact:true}).count(),0);
  assert.equal(await dialog.getByRole('button',{name:/^Đưa sang Daily Listening/}).isDisabled(),true);
  const before=await page.evaluate(()=>window.saveCalls.length);await dialog.locator('.modal-footer').getByRole('button',{name:'Đóng',exact:true}).click();
  await dialog.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>window.saveCalls.length),before);
  assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('Daily Listening creates nested folders, switches views and moves without refreshing the whole list or losing editor text',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const {page,errors}=await fixture(browser,width);
  const explorer=page.locator('.daily-listening-catalog .test-folder-explorer');
  const file=title=>explorer.locator('article').filter({has:page.getByRole('heading',{name:title,exact:true})});
  await file('Listening cũ').getByRole('button',{name:'Sửa bài',exact:true}).click();
  await page.getByRole('textbox',{name:/Tên bài/}).fill('Chưa lưu tên này');await page.getByRole('textbox',{name:'Transcript',exact:true}).fill('This transcript has not been saved yet.');
  await explorer.getByRole('button',{name:'Tạo folder',exact:true}).click();await explorer.getByRole('textbox',{name:'Tên folder',exact:true}).fill('Daily');
  await explorer.getByRole('button',{name:'Lưu folder',exact:true}).click();await explorer.locator('.test-explorer-folder').filter({hasText:'Daily'}).waitFor();
  assert.equal(await page.evaluate(()=>window.folders[0].testMode),'DAILY_LISTENING');
  await explorer.locator('.test-explorer-folder').filter({hasText:'Daily'}).click();await explorer.getByRole('button',{name:'Tạo folder con',exact:true}).waitFor();
  await explorer.getByRole('button',{name:'Tạo folder con',exact:true}).click();await explorer.getByRole('textbox',{name:'Tên folder',exact:true}).fill('Week 1');
  await explorer.getByRole('button',{name:'Lưu folder',exact:true}).click();await explorer.locator('.test-explorer-folder').filter({hasText:'Week 1'}).waitFor();
  assert.equal(await page.evaluate(()=>window.folders[1].parentId),1);
  await explorer.locator('.test-explorer-path > button').click();await file('Listening cũ').waitFor();
  await explorer.getByRole('button',{name:'Chuyển sang dạng danh sách',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.daily-listening-catalog .test-folder-explorer').classList.contains('is-list'));
  await explorer.getByRole('button',{name:'Chuyển sang dạng biểu tượng',exact:true}).click();
  await page.evaluate(()=>{window.holdMove=true;window.keptRow=document.querySelectorAll('.daily-listening-catalog article')[1];});
  const before=await page.evaluate(()=>window.pageCalls.length);
  await file('Listening cũ').locator('.test-explorer-file-main').dragTo(explorer.locator('.test-explorer-folder').filter({hasText:'Daily'}));
  await page.waitForFunction(()=>window.moveCalls.length===1);assert.equal(await page.evaluate(()=>window.qaVm.catalogMovePending),true);
  await page.evaluate(()=>{window.holdMove=false;window.releaseMove();});await file('Listening cũ').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>window.pageCalls.length),before);assert.equal(await page.evaluate(()=>window.keptRow===document.querySelector('.daily-listening-catalog article')),true);
  assert.equal(await page.getByRole('textbox',{name:/Tên bài/}).inputValue(),'Chưa lưu tên này');assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'This transcript has not been saved yet.');
  assert.equal(await page.evaluate(()=>window.qaVm.draft.testFolderId),1);
  await file('Other teacher').getByRole('button',{name:'Di chuyển',exact:true}).click();const dialog=page.getByRole('dialog');
  await dialog.locator('.test-move-folder').filter({hasText:'Week 1'}).click();await page.evaluate(()=>window.failMove=true);
  await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();await dialog.getByRole('alert').filter({hasText:'Di chuyển lỗi thử nghiệm'}).waitFor();
  assert.equal(await file('Other teacher').count(),1);await page.evaluate(()=>window.failMove=false);
  await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();await dialog.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>window.records.find(item=>item.id===22).testFolderId),2);
  assert.equal(await page.evaluate(()=>window.records.find(item=>item.id===22).user.id),8);
  await explorer.locator('.test-explorer-folder').filter({hasText:'Daily'}).click();await file('Listening cũ').waitFor();
  await page.screenshot({path:path.join(repo,'.tmp/daily-listening-folders-'+width+'.png'),fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('Daily Listening toggles publication in both views without fetching the catalog and retains unsaved edits on save',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{const {page,errors}=await fixture(browser,1366);const card=page.locator('article').filter({hasText:'Listening cũ'});
  await card.getByRole('button',{name:'Sửa bài',exact:true}).click();await page.waitForFunction(()=>qaVm.draft.id===21);
  await page.getByRole('textbox',{name:'Transcript',exact:true}).fill('My unsaved listening transcript.');
  await page.getByRole('textbox',{name:/Tên bài/}).fill('My unsaved title');
  const before=await page.evaluate(()=>{window.keptStatus=document.querySelectorAll('article')[1];return pageCalls.length;});
  for(const view of ['grid','list']){
   if(view==='list')await page.getByRole('button',{name:'Chuyển sang dạng danh sách',exact:true}).click();
   await page.evaluate(()=>holdStatus=true);await card.getByRole('button',{name:'Đã xuất bản',exact:true}).click();
   assert.equal(await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).isDisabled(),true);
   await page.evaluate(()=>{holdStatus=false;releaseStatus();});await card.getByRole('button',{name:'Bản nháp',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>qaVm.draft.status),6);assert.equal(await page.evaluate(()=>pageCalls.length),before);
   assert.equal(await page.evaluate(()=>keptStatus===document.querySelectorAll('article')[1]),true);
   assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'My unsaved listening transcript.');
   await page.evaluate(()=>failStatus=true);await card.getByRole('button',{name:'Bản nháp',exact:true}).click();await card.getByRole('alert').waitFor();
   await page.evaluate(()=>failStatus=false);await card.getByRole('button',{name:'Bản nháp',exact:true}).click();await card.getByRole('button',{name:'Đã xuất bản',exact:true}).waitFor();
  }
  await card.getByRole('button',{name:'Đã xuất bản',exact:true}).click();await card.getByRole('button',{name:'Bản nháp',exact:true}).waitFor();
  await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã lưu bài'}).waitFor();
  assert.equal(await page.evaluate(()=>saveCalls.at(-1).status),6);assert.equal(await page.evaluate(()=>pageCalls.length),before);
  assert.deepEqual(errors,[]);await page.close();
 }finally{await browser.close();}
});

test('Daily Listening folder Cancel and autofocus, bulk partial retry, and dragging a folder retain all descendants',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const {page,errors}=await fixture(browser,width),explorer=page.locator('test-folder-explorer');
  for(const [component,label] of [[explorer,'Tạo folder'],[page.locator('test-folder-picker'),'+ Folder']]){
   await component.getByRole('button',{name:label,exact:true}).click();const input=component.getByRole('textbox',{name:'Tên folder',exact:true});await input.waitFor();
   await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Tên folder');assert.equal(await input.evaluate(el=>el===document.activeElement),true);
   await input.fill('Discard me');await component.getByRole('button',{name:'Hủy',exact:true}).click();await input.waitFor({state:'hidden'});
  }
  await page.evaluate(()=>{
   folders.push({id:1,name:'Source',testMode:'DAILY_LISTENING',parentId:null,ownerId:7,canManage:true},{id:2,name:'Child',testMode:'DAILY_LISTENING',parentId:1,ownerId:7,canManage:true},{id:3,name:'Destination',testMode:'DAILY_LISTENING',parentId:null,ownerId:7,canManage:true});
   records.push({...structuredClone(records[0]),id:24,title:'Keep',question:'Keep'},{...structuredClone(records[0]),id:25,title:'Nested',testFolderId:2,testFolder:folders[1]});
   angular.element(document.getElementById('qa')).scope().$apply(()=>{qaVm.load();angular.element(document.getElementById('qa')).injector().get('$rootScope').$broadcast('comprehensiveFoldersChanged');});
  });
  await page.waitForFunction(()=>document.querySelectorAll('article').length===3);
  await explorer.getByRole('checkbox',{name:'Chọn bài Listening cũ',exact:true}).check();await explorer.getByRole('checkbox',{name:'Chọn bài Other teacher',exact:true}).check();
  const before=await page.evaluate(()=>{window.keepMove=document.querySelectorAll('article')[2];window.failMoveId=22;return pageCalls.length;});
  await explorer.getByRole('button',{name:'Di chuyển đã chọn',exact:true}).click();const dialog=page.getByRole('dialog');
  await dialog.locator('.test-move-folder').filter({hasText:'Source'}).click();await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();
  await dialog.getByRole('alert').filter({hasText:'Còn 1 bài'}).waitFor();await page.evaluate(()=>delete window.failMoveId);
  await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();await dialog.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>moveCalls.map(c=>c.id)),[21,22,22]);assert.equal(await page.evaluate(()=>pageCalls.length),before);
  assert.equal(await page.evaluate(()=>keepMove===document.querySelector('article')),true);
  await explorer.locator('.test-explorer-folder-entry').filter({hasText:'Source'}).dragTo(explorer.getByRole('button',{name:'Destination',exact:true}));
  await page.waitForFunction(()=>folders.find(f=>f.id===1).parentId===3);
  assert.equal(await page.evaluate(()=>folders.find(f=>f.id===2).parentId),1);assert.equal(await page.evaluate(()=>records.find(r=>r.id===25).testFolderId),2);
  assert.equal(await page.evaluate(()=>pageCalls.length),before);
  await page.screenshot({path:path.join(repo,'.tmp/daily-listening-multi-move-'+width+'.png'),fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('Daily Listening folder move button works on mobile in grid and list, moves descendants together and keeps editor text',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{const {page,errors}=await fixture(browser,390),explorer=page.locator('test-folder-explorer');
  await page.getByRole('textbox',{name:'Transcript',exact:true}).fill('Unsaved pasted text');
  await page.evaluate(()=>{
   folders.push({id:1,name:'Source',parentId:null,ownerId:7,canManage:true,testMode:'DAILY_LISTENING'},{id:2,name:'Child',parentId:1,ownerId:7,canManage:true,testMode:'DAILY_LISTENING'},{id:3,name:'Destination',parentId:null,ownerId:7,canManage:true,testMode:'DAILY_LISTENING'});
   records.push({...structuredClone(records[0]),id:25,title:'Nested',testFolderId:2,testFolder:folders[1]});
   angular.element(document.getElementById('qa')).scope().$apply(()=>angular.element(document.getElementById('qa')).injector().get('$rootScope').$broadcast('comprehensiveFoldersChanged'));
  });
  for(const view of ['grid','list']){
   if(view==='list')await explorer.getByRole('button',{name:'Chuyển sang dạng danh sách',exact:true}).click();
   await explorer.getByRole('button',{name:'Di chuyển folder Source',exact:true}).click();let dialog=page.getByRole('dialog');await dialog.getByRole('heading',{name:'Di chuyển folder',exact:true}).waitFor();
   assert.equal(await dialog.locator('.test-move-folder').filter({hasText:'Source'}).isDisabled(),true);assert.equal(await dialog.locator('.test-move-folder').filter({hasText:'Child'}).isDisabled(),true);
   await dialog.getByRole('button',{name:'Hủy',exact:true}).click();await dialog.waitFor({state:'hidden'});
   const before=await page.evaluate(()=>{window.keptDailyFile=document.querySelector('article');return pageCalls.length;});
   await explorer.getByRole('button',{name:'Di chuyển folder Source',exact:true}).click();dialog=page.getByRole('dialog');await dialog.locator('.test-move-folder').filter({hasText:'Destination'}).click();
   await page.evaluate(()=>failFolderSave=true);await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();await dialog.getByRole('alert').waitFor();
   assert.equal(await page.evaluate(()=>folders[0].parentId),null);await page.evaluate(()=>failFolderSave=false);
   await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();await dialog.waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>folders[0].parentId),3);assert.equal(await page.evaluate(()=>folders[1].parentId),1);assert.equal(await page.evaluate(()=>records.find(r=>r.id===25).testFolderId),2);
   assert.equal(await page.evaluate(()=>pageCalls.length),before);assert.equal(await page.evaluate(()=>keptDailyFile===document.querySelector('article')),true);
   assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'Unsaved pasted text');
   await explorer.getByRole('button',{name:'Destination',exact:true}).click();await explorer.getByRole('button',{name:'Di chuyển folder Source',exact:true}).click();
   dialog=page.getByRole('dialog');await dialog.locator('.test-move-folder').filter({hasText:'Folder của tôi (cấp gốc)'}).click();await dialog.getByRole('button',{name:'Di chuyển đến đây',exact:true}).click();await dialog.waitFor({state:'hidden'});
   await explorer.locator('.test-explorer-path > button').click();await explorer.getByRole('button',{name:'Di chuyển folder Source',exact:true}).waitFor();
   await explorer.screenshot({path:path.join(repo,'.tmp/daily-folder-move-button-'+view+'.png')});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  }
  assert.deepEqual(errors,[]);await page.close();
 }finally{await browser.close();}
});

function readRenderedTranscript(page){return page.locator('.daily-listening-transcript').filter({visible:true}).first().evaluate(element=>{
 const copy=element.cloneNode(true);copy.querySelectorAll('.gap-inline-wrap').forEach(wrap=>{
  const index=wrap.querySelector('input').id.replace('gap-number-','');wrap.replaceWith(document.createTextNode(window.qaVm.gapAnswers[index]));
 });return copy.textContent;
});}

async function openLessonOptions(page){const toggle=page.getByRole('button',{name:'Tuỳ chọn',exact:true});if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')==='false')await toggle.click();}

test('pasted Daily Listening layout survives save and reopen and is identical in learner gaps, including resumed progress',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 const transcript='  Mom: one two\n\nCandace: three four\nfive\t six\nseven eight\nnine ten.\n';
 try{for(const width of [1366,390]){
  const creator=await fixture(browser,width);let page=creator.page;
  await page.getByRole('textbox',{name:/Tên bài/}).fill('Dialogue layout');await page.getByRole('textbox',{name:'Link audio hoặc YouTube',exact:true}).fill('http://daily-listening-creator.test/audio.wav');
  await page.getByRole('textbox',{name:'Transcript',exact:true}).fill(transcript);await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã lưu bài'}).waitFor();
  const saved=await page.evaluate(()=>records.find(row=>row.title==='Dialogue layout'));assert.equal(saved.motherTongue,transcript);
  assert.equal(await page.evaluate(()=>qaVm.draft.id==null),true,'creating a lesson resets the form for the next lesson');
  await page.locator('article').filter({has:page.getByRole('heading',{name:'Dialogue layout',exact:true})}).getByRole('button',{name:'Sửa bài',exact:true}).click();
  await page.waitForFunction(()=>qaVm.editing===false);assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),transcript);
  assert.deepEqual(creator.errors,[]);await page.close();
  const learner=await fixture(browser,width,true,saved);page=learner.page;await page.locator('input[id^="gap-number-"]').first().waitFor();
  assert.equal(await readRenderedTranscript(page),transcript);assert.equal(await page.locator('.daily-listening-transcript').first().evaluate(el=>getComputedStyle(el).whiteSpace),'pre-wrap');
  const answers=await page.evaluate(()=>Object.entries(qaVm.gapAnswers));assert.equal(answers.length,10);assert.equal(answers.some(([,answer])=>/\s/.test(answer)),false);
  await page.locator('#gap-number-'+answers[0][0]).fill(answers[0][1]);await page.waitForFunction(index=>qaVm.gapCorrectMap[index]===true,answers[0][0]);
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>qaVm.saveDailyListeningDraft()));
  await page.reload();await learner.mount();await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();await page.waitForFunction(()=>qaVm.dailyListeningDraftRestored===true);
  assert.equal(await readRenderedTranscript(page),transcript);assert.equal(await page.locator('#gap-number-'+answers[0][0]).inputValue(),answers[0][1]);
  for(let position=1;position<9;position++){
   const [index,answer]=answers[position];await page.locator('#gap-number-'+index).fill(answer);
   try{await page.waitForFunction(index=>qaVm.gapCorrectMap[index]===true,index);}catch(error){
    const state=await page.evaluate(()=>({values:qaVm.gapValues,correct:qaVm.gapCorrectMap,answers:qaVm.gapAnswers,active:document.activeElement.id,inputs:Array.from(document.querySelectorAll('input[id^="gap-number-"]')).map(input=>[input.id,input.value])}));
    throw new Error(JSON.stringify({width,index,answer,state}));
   }
   if(position<8)await page.waitForFunction(next=>document.activeElement.id==='gap-number-'+next,answers[position+1][0]);
  }
  await page.waitForFunction(()=>window.results.length===1);assert.equal(await page.evaluate(()=>results[0].testTime),'GAPS 90%');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:path.join(repo,'.tmp/daily-transcript-layout-'+width+'.png'),fullPage:true});
  assert.deepEqual(learner.errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('imported HTML paragraphs render like the editor and plain transcript markup stays literal',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const [stored,expected] of [
  ['<p>Mom: one &amp; two</p><p><br></p><p>Candace: three<br>four &quot;five&quot;</p>','Mom: one & two\n\n\nCandace: three\nfour "five"'],
  ["Mom: don't say <secret> or {{vm.currentUser.id}} &copy; 3 < 5.\n\nCandace: hello again.","Mom: don't say <secret> or {{vm.currentUser.id}} &copy; 3 < 5.\n\nCandace: hello again."]
 ]){
  const {page,errors}=await fixture(browser,1366,true,{...shared,motherTongue:stored});await page.locator('input[id^="gap-number-"]').first().waitFor();
  assert.equal(await readRenderedTranscript(page),expected);assert.equal(await page.locator('.daily-listening-transcript secret').count(),0);
  const editorText=await page.evaluate(stored=>angular.element(document.getElementById('qa')).injector().get('ComprehensiveListening').transcriptText(stored),stored);assert.equal(editorText,expected);
  assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('dashboard resume restores older local and cloud drafts in the iOS page with the exact transcript, gaps and typed answers',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 const transcript='  Mom: one two\n\nCandace: three four\nfive\t six\nseven eight\nnine ten.\n';
 const record={...shared,question:'Continue this conversation',title:'Continue this conversation',motherTongue:transcript};
 const key='daily-listening-progress:v1:7:'+record.id;
 try{
  const original=await fixture(browser,1366,true,record),page=original.page;
  await page.locator('input[id^="gap-number-"]').first().waitFor();
  const answers=await page.evaluate(()=>Object.entries(qaVm.gapAnswers));
  await page.locator('#gap-number-'+answers[0][0]).fill(answers[0][1]);await page.waitForFunction(()=>qaVm.percentage===10);
  await page.locator('#gap-number-'+answers[1][0]).fill('unfinished');
  await page.getByRole('button',{name:'Tăng tốc độ',exact:true}).click();await page.getByRole('button',{name:'Giảm âm lượng',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('main-audio').readyState>=1);
  await page.locator('#main-audio').evaluate(audio=>audio.currentTime=2);
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>qaVm.saveDailyListeningDraft()));
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  assert.equal(saved.dailyListeningId,record.id);assert.equal(saved.card.testFormat,'DAILY_LISTENING');assert.equal(saved.card.questionType.id,11);
  assert.equal(saved.card.motherTongue,transcript);assert.deepEqual(original.errors,[]);await page.close();
  const old=structuredClone(saved);delete old.dailyListeningId;delete old.card.testFormat;delete old.card.questionType;delete old.card.status;
  const unrelated={...structuredClone(old),updatedAt:old.updatedAt+1000,card:{...old.card,id:22,question:'A newer unrelated draft'}};
  for(const [width,options] of [
   [1366,{localDrafts:[old,unrelated],lessonDelay:350}],
   [390,{serverDrafts:[{draftKey:key,draftType:'DAILY_LISTENING',payload:JSON.stringify(old),savedAt:old.updatedAt}],draftsDelay:350}],
   [390,{localDrafts:[saved]}]
  ]){
   const resumed=await fixture(browser,width,true,record,{...options,resumeDashboard:record.id}),current=resumed.page;
   await current.waitForFunction(()=>qaVm.dailyListeningDraftRestored===true && !qaVm.standaloneListeningLoading);
   await current.waitForFunction(()=>document.getElementById('main-audio').currentTime>=1.9);
   assert.equal(await readRenderedTranscript(current),transcript);
   assert.equal(await current.locator('.daily-listening-transcript').first().evaluate(el=>getComputedStyle(el).whiteSpace),'pre-wrap');
   assert.equal(await current.locator('.daily-listening-ios').count(),1);assert.equal(await current.locator('.ios-dl-controls').isVisible(),true);
   assert.equal(await current.locator('.gap-main-control-box').count(),0);assert.equal(await current.locator('.daily-listening-resume-banner').count(),0);
   const restored=await current.evaluate(()=>({html:qaVm.fillingGapQuestion,answers:qaVm.gapAnswers,values:qaVm.gapValues,attempt:qaVm.dailyListeningAttemptKey,
    percentage:qaVm.percentage,rate:qaVm.gapRatePercent,speed:qaVm.playbackValue,volume:qaVm.volumeValue,showTable:qaVm.showGapTitleTable,loads:getOneCalls.length,
    flag:sessionStorage.getItem('daily-listening-dashboard-resume:v1:7')}));
   assert.equal(restored.html,saved.fillingGapQuestion);assert.deepEqual(restored.answers,saved.gapAnswers);assert.deepEqual(restored.values,saved.gapValues);
   assert.equal(restored.attempt,saved.clientAttemptKey);assert.equal(restored.percentage,10);assert.equal(restored.rate,saved.gapRatePercent);
   assert.equal(restored.speed,1.1);assert.equal(restored.volume,.95);assert.equal(restored.showTable,false);assert.equal(restored.loads,1);assert.equal(restored.flag,null);
   assert.equal(await current.locator('#gap-number-'+answers[0][0]).inputValue(),answers[0][1]);assert.equal(await current.locator('#gap-number-'+answers[1][0]).inputValue(),'unfinished');
   assert.equal(await current.evaluate(()=>results.length),0);
   await current.screenshot({path:path.join(repo,'.tmp/daily-listening-dashboard-resume-'+width+(options.serverDrafts?'-cloud':'')+'.png'),fullPage:true});
   for(let i=1;i<9;i++){
    await current.locator('#gap-number-'+answers[i][0]).fill(answers[i][1]);await current.waitForFunction(index=>qaVm.gapCorrectMap[index]===true,answers[i][0]);
    if(i<8)await current.waitForFunction(index=>document.activeElement.id==='gap-number-'+index,answers[i+1][0]);
   }
   await current.waitForFunction(()=>results.length===1);assert.equal(await current.evaluate(()=>results[0].testTime),'GAPS 90%');
   assert.equal(await current.evaluate(key=>localStorage.getItem(key),key),null);assert.deepEqual(resumed.errors,[]);await current.close();
  }
 }finally{await browser.close();}
});

test('transcript timestamp links seek YouTube by click and Enter without changing gaps, including clicks before readiness',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 const transcript="[00:00] Anna: one two.\n\n[00:18] Ben: three four.\n[01:25] Anna: five six.\n[01:02:03] Ben: seven eight.\n\n[00:75] and [1:99:03] stay as text. <secret> {{vm.currentUser.id}}";
 const record={...shared,question:'Timestamp practice',motherTongue:transcript,pronounce:'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=45'};
 try{for(const width of [1366,390]){
  const held=width===390,{page,errors}=await fixture(browser,width,true,record,{youtube:true,youtubeDuration:4000,holdYoutubeReady:held,dark:held});
  const links=page.locator('.daily-listening-timestamp');await page.getByRole('link',{name:'Nghe từ 00:18',exact:true}).waitFor();assert.equal(await links.count(),4);
  const answers=await page.evaluate(()=>Object.entries(qaVm.gapAnswers));await page.locator('#gap-number-'+answers[0][0]).fill(answers[0][1]);
  await page.waitForFunction(index=>qaVm.gapCorrectMap[index]===true,answers[0][0]);
  const before=await page.evaluate(()=>({html:qaVm.fillingGapQuestion,answers:qaVm.gapAnswers,values:Object.fromEntries(Object.keys(qaVm.gapAnswers).map(index=>[index,qaVm.gapValues[index]||''])),percentage:qaVm.percentage}));
  if(!held)await page.waitForFunction(()=>window.youtubeGapPlayerDebug!=null);
  await page.getByRole('link',{name:'Nghe từ 00:18',exact:true}).click();
  if(!held)await page.waitForFunction(()=>youtubeGapPlayerDebug.getCurrentTime()===18);
  await page.getByRole('link',{name:'Nghe từ 01:25',exact:true}).click();
  if(held){assert.equal(await page.evaluate(()=>window.youtubeGapPlayerDebug==null),true);await page.evaluate(()=>releaseYoutubeReady());}
  await page.waitForFunction(()=>youtubeGapPlayerDebug.getCurrentTime()===85 && qaVm.gapAudioPlaying===true);
  await page.getByRole('link',{name:'Nghe từ 01:02:03',exact:true}).click();await page.waitForFunction(()=>youtubeGapPlayerDebug.getCurrentTime()===3723);
  const zero=page.getByRole('link',{name:'Nghe từ 00:00',exact:true});await zero.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>youtubeGapPlayerDebug.getCurrentTime()===0);
  assert.equal(await page.evaluate(()=>location.hash),'');assert.equal(await readRenderedTranscript(page),transcript);
  assert.deepEqual(await page.evaluate(()=>({html:qaVm.fillingGapQuestion,answers:qaVm.gapAnswers,values:Object.fromEntries(Object.keys(qaVm.gapAnswers).map(index=>[index,qaVm.gapValues[index]||''])),percentage:qaVm.percentage})),before);
  const color=await zero.evaluate(el=>getComputedStyle(el).color);assert.equal(color,held?'rgb(117, 183, 255)':'rgb(0, 122, 255)');
  assert.equal(await page.locator('.daily-listening-transcript secret').count(),0);assert.equal(await links.locator('a').count(),0);
  await page.screenshot({path:path.join(repo,'.tmp/daily-listening-timestamps-youtube-'+width+'.png'),fullPage:true});
  await openLessonOptions(page);await page.getByRole('button',{name:'Giảm Gap rate 5%',exact:true}).click();await page.waitForFunction(()=>qaVm.gapRatePercent===95);assert.equal(await links.count(),4);
  assert.equal(await page.evaluate(()=>getOneCalls.length),1);assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('transcript timestamp links play native audio and decorate older resumed drafts while preserving their saved HTML and answers',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 const transcript='[00:00] Mom: one two.\n\n[00:02] Candace: three four five.\n\n[00:05] Mom: six seven eight nine ten.';
 const record={...shared,motherTongue:transcript},key='daily-listening-progress:v1:7:'+record.id;
 try{
  const original=await fixture(browser,1366,true,record),page=original.page;await page.getByRole('link',{name:'Nghe từ 00:02',exact:true}).waitFor();
  await page.waitForFunction(()=>document.getElementById('main-audio').readyState>=1);
  await page.getByRole('link',{name:'Nghe từ 00:02',exact:true}).click();await page.waitForFunction(()=>{const audio=document.getElementById('main-audio');return !audio.paused && audio.currentTime>=2 && audio.currentTime<3;});
  await page.getByRole('button',{name:'Tạm dừng bài nghe',exact:true}).click();
  const [index,answer]=await page.evaluate(()=>Object.entries(qaVm.gapAnswers)[0]);await page.locator('#gap-number-'+index).fill(answer);await page.waitForFunction(index=>qaVm.gapCorrectMap[index]===true,index);
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>qaVm.saveDailyListeningDraft()));
  const draft=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);assert.equal(draft.fillingGapQuestion.includes('daily-listening-timestamp'),false);
  delete draft.dailyListeningId;delete draft.card.testFormat;delete draft.card.questionType;
  assert.deepEqual(original.errors,[]);await page.close();
  const resumed=await fixture(browser,390,true,record,{localDrafts:[draft],resumeDashboard:record.id}),current=resumed.page;
  await current.waitForFunction(()=>qaVm.dailyListeningDraftRestored===true);await current.getByRole('link',{name:'Nghe từ 00:05',exact:true}).waitFor();
  assert.equal(await current.locator('.daily-listening-timestamp').count(),3);assert.equal(await readRenderedTranscript(current),transcript);
  assert.equal(await current.evaluate(()=>qaVm.fillingGapQuestion),draft.fillingGapQuestion);assert.equal(await current.locator('#gap-number-'+index).inputValue(),answer);
  await current.getByRole('link',{name:'Nghe từ 00:05',exact:true}).click();await current.waitForFunction(()=>{const audio=document.getElementById('main-audio');return !audio.paused && audio.currentTime>=5 && audio.currentTime<6;});
  await current.getByRole('button',{name:'Tạm dừng bài nghe',exact:true}).click();
  assert.equal(await current.evaluate(()=>qaVm.percentage),draft.percentage);assert.deepEqual(await current.evaluate(()=>qaVm.gapAnswers),draft.gapAnswers);
  assert.equal(await current.evaluate(()=>getOneCalls.length),1);assert.deepEqual(resumed.errors,[]);
  await current.screenshot({path:path.join(repo,'.tmp/daily-listening-timestamps-resumed-mobile.png'),fullPage:true});await current.close();
 }finally{await browser.close();}
});

test('mobile listening keeps video and controls above a scrolling transcript through keyboard, rotation and desktop transitions',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 const transcript=Array.from({length:32},(_,i)=>'[00:'+String(i).padStart(2,'0')+'] Mom: one two three four five six seven eight nine ten.').join('\n\n');
 try{for(const [width,height,youtube,dark] of [[320,740,true,false],[390,844,true,true],[390,844,false,false]]){
  const record={...shared,motherTongue:transcript,pronounce:youtube?'https://www.youtube.com/watch?v=aqz-KE-bpKQ':shared.pronounce};
  const {page,errors}=await fixture(browser,width,true,record,{height,touch:true,youtube,dark,visualViewport:{width,height}});
  await page.locator('.dl-mobile-workspace').waitFor();await page.locator('input[id^="gap-number-"]').first().waitFor();
  await page.evaluate(()=>{document.getElementById('qa').classList.add('fade-in-up');document.getElementById('qa').style.transform='translateY(90px)';});
  if(youtube)await page.waitForFunction(()=>window.youtubeGapPlayerDebug!=null);
  const root=page.locator('.dl-mobile-workspace'),scroll=page.locator('.daily-listening-transcript').filter({visible:true}).first(),controls=page.locator('.ios-dl-controls');
  const firstRoot=await root.boundingBox();assert.ok(Math.abs(firstRoot.y)<1&&Math.abs(firstRoot.height-height)<1);
  const scrollBox=await scroll.boundingBox();assert.ok(scrollBox.height>150&&scrollBox.y+scrollBox.height<=height+1);
  assert.equal(await scroll.evaluate(el=>getComputedStyle(el).overflowY),'auto');
  assert.equal(await page.locator('input[id^="gap-number-"]').first().evaluate(el=>getComputedStyle(el).fontSize),'16px');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden');
  await page.evaluate(()=>window.keptMedia=document.querySelector('.youtube-gap-left .gap-youtube-player-wrap')||document.getElementById('main-audio'));
  const top=await controls.boundingBox(),video=youtube?await page.locator('.youtube-gap-left').boundingBox():null;
  await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);const afterScroll=await controls.boundingBox();assert.ok(Math.abs(afterScroll.y-top.y)<1);
  if(video){const current=await page.locator('.youtube-gap-left').boundingBox();assert.ok(Math.abs(current.y-video.y)<1);}
  const answers=await page.evaluate(()=>Object.entries(qaVm.gapAnswers)),position=Math.floor(answers.length*.75),[index,answer]=answers[position];
  await page.locator('#gap-number-'+index).focus();
  await page.evaluate(()=>{Object.assign(qaViewport,{height:360,offsetTop:72,offsetLeft:0});qaViewport.dispatchEvent(new Event('resize'));qaViewport.dispatchEvent(new Event('scroll'));});
  await page.waitForFunction(()=>document.querySelector('.dl-mobile-workspace').style.getPropertyValue('--dl-viewport-height')==='360px');
  const keyboardRoot=await root.boundingBox(),keyboardControls=await controls.boundingBox(),keyboardScroll=await scroll.boundingBox();
  assert.ok(Math.abs(keyboardRoot.y-72)<1&&Math.abs(keyboardRoot.height-360)<1);assert.ok(keyboardScroll.height>=60,JSON.stringify(keyboardScroll));
  assert.ok(keyboardControls.y>=keyboardRoot.y&&keyboardControls.y+keyboardControls.height<=keyboardScroll.y+1);
  assert.ok(keyboardScroll.y+keyboardScroll.height<=432+1);
  if(youtube){const current=await page.locator('.youtube-gap-left').boundingBox();assert.ok(current.y>=72&&current.y+current.height<=keyboardControls.y+1);assert.ok(current.height<video.height);}
  await page.locator('#gap-number-'+index).fill(answer);await page.waitForFunction(index=>qaVm.gapCorrectMap[index]===true,index);
  await page.waitForFunction(index=>document.activeElement.id==='gap-number-'+index,answers[position+1][0]);
  await page.waitForFunction(()=>{const input=document.activeElement.getBoundingClientRect(),scroll=document.activeElement.closest('.daily-listening-transcript').getBoundingClientRect();return input.top>=scroll.top+5&&input.bottom<=scroll.bottom-5;});
  await page.getByRole('button',{name:'Tăng tốc độ',exact:true}).click();assert.equal(await page.evaluate(()=>qaVm.playbackValue),1.1);
  assert.equal(await page.locator('#gap-number-'+index).inputValue(),answer);assert.equal(await page.evaluate(()=>keptMedia===(document.querySelector('.youtube-gap-left .gap-youtube-player-wrap')||document.getElementById('main-audio'))),true);
  await page.screenshot({path:path.join(repo,'.tmp/daily-mobile-keyboard-'+(youtube?'youtube':'audio')+'-'+width+'.png')});
  await openLessonOptions(page);await page.getByRole('button',{name:'Nộp bài',exact:true}).waitFor();assert.ok(Math.abs((await scroll.boundingBox()).height-keyboardScroll.height)<1);
  assert.equal(await page.locator('#ios-dl-gap-rate').evaluate(el=>getComputedStyle(el).fontSize),'16px');await page.locator('#ios-dl-gap-rate').click();await page.getByRole('button',{name:'Tuỳ chọn',exact:true}).click();
  await page.evaluate(({width,height})=>{Object.assign(qaViewport,{width,height,offsetTop:0});qaViewport.dispatchEvent(new Event('resize'));}, {width,height});
  await page.waitForFunction(()=>!document.querySelector('.dl-mobile-compact'));
  await page.screenshot({path:path.join(repo,'.tmp/daily-mobile-workspace-'+(youtube?'youtube':'audio')+'-'+width+'.png')});
  await page.setViewportSize({width:844,height:390});await page.evaluate(()=>{Object.assign(qaViewport,{width:844,height:390});qaViewport.dispatchEvent(new Event('resize'));window.dispatchEvent(new Event('orientationchange'));});
  await page.waitForFunction(()=>document.querySelector('.dl-mobile-workspace').style.getPropertyValue('--dl-viewport-width')==='844px');assert.ok((await scroll.boundingBox()).height>=60);
  assert.equal(await page.evaluate(()=>keptMedia===(document.querySelector('.youtube-gap-left .gap-youtube-player-wrap')||document.getElementById('main-audio'))),true);
  await page.setViewportSize({width:1366,height:950});await page.waitForFunction(()=>!document.querySelector('.dl-mobile-workspace'));
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('daily-listening-mobile-open')),false);
  assert.equal(await page.evaluate(()=>getOneCalls.length),1);
  await page.setViewportSize({width:390,height:844});await root.waitFor();
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$destroy());
  assert.equal(await page.evaluate(()=>document.body.classList.contains('daily-listening-mobile-open')),false);
  assert.equal(await page.evaluate(()=>document.querySelector('.daily-listening-ios').style.getPropertyValue('--dl-viewport-height')),'');
  assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('iOS listening audio controls stay readable and functional on desktop and mobile',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const record={...shared,question:'A day at school',title:'A day at school',motherTongue:'Mom: one two three four five.\n\nCandace: six seven eight nine ten.'};
  const {page,errors}=await fixture(browser,width,true,record);await page.locator('input[id^="gap-number-"]').first().waitFor();
  await page.getByRole('button',{name:'Phát bài nghe',exact:true}).click();await page.getByRole('button',{name:'Tạm dừng bài nghe',exact:true}).waitFor();
  assert.equal(await page.locator('#main-audio').evaluate(audio=>audio.paused),false);
  await page.getByRole('button',{name:'Tạm dừng bài nghe',exact:true}).click();await page.getByRole('button',{name:'Phát bài nghe',exact:true}).waitFor();
  await page.getByRole('button',{name:'Tăng tốc độ',exact:true}).click();assert.equal(await page.locator('#main-audio').evaluate(audio=>audio.playbackRate),1.1);
  await page.getByRole('button',{name:'Giảm âm lượng',exact:true}).click();assert.equal(await page.locator('#main-audio').evaluate(audio=>audio.volume),.95);
  await page.waitForFunction(()=>document.getElementById('main-audio').readyState>=1&&document.getElementById('main-audio').duration>=10);
  await page.locator('#main-audio').evaluate(audio=>audio.currentTime=2);await page.waitForFunction(()=>document.getElementById('main-audio').currentTime===2);
  await page.getByRole('button',{name:'Forward 3 seconds',exact:true}).click();assert.equal(await page.locator('#main-audio').evaluate(audio=>audio.currentTime),5);
  await page.getByRole('button',{name:'Playback 3 seconds',exact:true}).click();assert.equal(await page.locator('#main-audio').evaluate(audio=>audio.currentTime),2);
  const answers=await page.evaluate(()=>Object.entries(qaVm.gapAnswers));await page.locator('#gap-number-'+answers[0][0]).fill(answers[0][1]);
  await page.waitForFunction(()=>qaVm.percentage===10);assert.equal(await page.getByRole('progressbar',{name:'Tiến độ bài nghe'}).getAttribute('aria-valuenow'),'10');
  assert.equal(await page.locator('.gap-top-info-box h2').evaluate(el=>getComputedStyle(el).color),'rgb(23, 34, 53)');
  assert.equal(await page.locator('.gap-english-theme').evaluate(el=>getComputedStyle(el,'::after').display),'none');
  assert.equal(await page.locator('.ios-dl-transport').getByRole('button',{name:'Forward 3 seconds'}).evaluate(el=>getComputedStyle(el).color),'rgb(51, 81, 110)');
  if(width===390){const box=await page.locator('.ios-dl-transport').boundingBox(),transcript=await page.locator('.gap-filling-scroll-box').boundingBox();assert.ok(box.y<350 && transcript.y>=box.y+box.height);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:path.join(repo,'.tmp/daily-ios-audio-'+width+'.png'),fullPage:true});
  await openLessonOptions(page);await page.getByRole('button',{name:'Giảm Gap rate 5%',exact:true}).click();await page.waitForFunction(()=>qaVm.gapRatePercent===95);
  await page.getByRole('button',{name:'Tăng Gap rate 5%',exact:true}).click();await page.waitForFunction(()=>qaVm.gapRatePercent===100);
  assert.equal(await page.evaluate(()=>pageCalls.length),0);assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});

test('iOS YouTube layout adapts to narrow screens and dark mode with synchronized playback controls',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 const record={...shared,question:'The summer vacation plan',title:'The summer vacation plan',pronounce:'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  motherTongue:"[00:00] Singers: There's a hundred and four days of summer vacation.\n\n[00:03] Singers: Then school comes along just to end it.\n\n[00:05] Singers: So the annual problem for our generation is finding a good way to spend it.\n\nPhineas: Hey, Ferb. I know what we're going to do today!"};
 try{for(const [width,dark] of [[1366,false],[1024,false],[768,false],[390,false],[390,true]]){
  const {page,errors}=await fixture(browser,width,true,record,{youtube:true,dark,reducedMotion:dark});
  await page.waitForFunction(()=>window.youtubeGapPlayerDebug!=null);await page.locator('input[id^="gap-number-"]').first().waitFor();
  assert.equal(await page.locator('#main-audio').count(),0);
  const left=await page.locator('.youtube-gap-left').boundingBox(),right=await page.locator('.youtube-gap-right').boundingBox();
  if(width>=992)assert.ok(right.x>=left.x+left.width+15);else assert.ok(right.y>=left.y+left.height+10);
  await page.getByRole('button',{name:'Phát bài nghe',exact:true}).click();await page.getByRole('button',{name:'Tạm dừng bài nghe',exact:true}).waitFor();
  await page.getByRole('button',{name:'Tăng tốc độ',exact:true}).click();await page.getByRole('button',{name:'Giảm âm lượng',exact:true}).click();
  await page.getByRole('button',{name:'Forward 3 seconds',exact:true}).click();await page.getByRole('button',{name:'Playback 3 seconds',exact:true}).click();
  const calls=await page.evaluate(()=>ytCalls);assert.ok(calls.some(call=>call[0]==='speed'&&call[1]===1.1));assert.ok(calls.some(call=>call[0]==='volume'&&call[1]===95));assert.ok(calls.some(call=>call[0]==='seek'&&call[1]===15));
  await page.waitForTimeout(320);await page.getByRole('button',{name:'Tạm dừng bài nghe',exact:true}).click();await page.getByRole('button',{name:'Phát bài nghe',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>qaVm.gapAudioPlaying),false);
  const transcriptLayout=await page.locator('.youtube-gap-right .filling-content').evaluate(element=>({height:element.clientHeight,contentHeight:element.scrollHeight}));
  assert.ok(transcriptLayout.contentHeight<=transcriptLayout.height+1,'The transcript container must not clip its content');
  if(width<992 && !await page.locator('.dl-mobile-workspace').count()){const transcript=await page.locator('.youtube-gap-right .daily-listening-transcript').evaluate(element=>({height:element.clientHeight,contentHeight:element.scrollHeight}));assert.ok(transcript.contentHeight<=transcript.height+1,'The tablet transcript must use the page scroll');}
  if(dark){
   assert.equal(await page.locator('.ios-dl-play').evaluate(element=>getComputedStyle(element).backgroundColor),'rgb(22, 119, 237)');
   assert.equal(await page.locator('.ios-dl-submit').evaluate(element=>getComputedStyle(element).backgroundColor),'rgb(33, 70, 109)');
   assert.equal(await page.locator('.daily-listening-ios > .col-md-12 > .portlet').first().evaluate(element=>getComputedStyle(element).backgroundColor),'rgba(0, 0, 0, 0)');
  }
  if(width===1366 || width===390)await page.screenshot({path:path.join(repo,'.tmp/daily-ios-youtube-'+width+(dark?'-dark':'')+'.png'),fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
});


test('Daily Listening double click renames lessons and folders in place on desktop and mobile',async()=>{
 const browser=await playwright.chromium.launch({headless:true,executablePath:chrome});
 try{for(const width of [1366,390]){
  const {page,errors}=await fixture(browser,width);
  const card=page.locator('.daily-listening-catalog-item').filter({has:page.getByRole('heading',{name:'Listening cũ',exact:true})});
  await card.getByRole('button',{name:'Sửa bài',exact:true}).click();await page.waitForFunction(()=>qaVm.draft.id===21);
  await page.getByRole('textbox',{name:'Transcript',exact:true}).fill('Transcript chưa lưu');
  await card.locator('.test-title-display').dblclick();const input=page.getByRole('textbox',{name:'Tên bài test',exact:true});
  await input.waitFor();await input.fill('Listening đổi tên');await input.press('Enter');
  await page.getByRole('heading',{name:'Listening đổi tên',exact:true}).waitFor();
  assert.equal(await page.getByRole('textbox',{name:/Tên bài/}).inputValue(),'Listening đổi tên');
  assert.equal(await page.getByRole('textbox',{name:'Transcript',exact:true}).inputValue(),'Transcript chưa lưu');
  assert.equal(await page.evaluate(()=>window.saveCalls.length),0);assert.equal(await page.evaluate(()=>window.records[0].pronounce),'http://daily-listening-creator.test/audio.wav');
  const renamedCard=page.locator('.daily-listening-catalog-item').first();
  await renamedCard.locator('.test-title-display').dblclick();await input.fill('Tên hủy');await input.press('Escape');
  await page.getByRole('heading',{name:'Listening đổi tên',exact:true}).waitFor();
  await renamedCard.locator('.test-title-display').dblclick();await input.fill(' ');await input.press('Enter');
  await renamedCard.getByRole('alert').filter({hasText:'không được để trống'}).waitFor();
  assert.equal(await page.evaluate(()=>window.renameCalls.length),1);
  await page.evaluate(()=>window.failRename=true);await input.fill('Thử lại');await input.press('Enter');
  await renamedCard.getByRole('alert').filter({hasText:'Không lưu được tên bài thử nghiệm'}).waitFor();assert.equal(await input.inputValue(),'Thử lại');
  await page.evaluate(()=>{window.failRename=false;window.holdRename=true;});await input.press('Enter');await page.waitForFunction(()=>!!window.releaseRename);
  assert.equal(await page.getByRole('button',{name:'Lưu bài nghe',exact:true}).isDisabled(),true);
  await page.evaluate(()=>angular.element(document.getElementById('qa')).scope().$apply(()=>window.releaseRename()));
  await page.getByRole('heading',{name:'Thử lại',exact:true}).waitFor();
  const explorer=page.locator('.daily-listening-catalog test-folder-explorer');
  await explorer.getByRole('button',{name:'Tạo folder',exact:true}).click();await explorer.getByRole('textbox',{name:'Tên folder',exact:true}).fill('Folder nghe');
  await explorer.getByRole('button',{name:'Lưu folder',exact:true}).click();
  await explorer.locator('.test-explorer-folder .test-explorer-name').filter({hasText:'Folder nghe'}).dblclick();
  const folderInput=explorer.getByRole('textbox',{name:'Tên folder mới',exact:true});await folderInput.waitFor();await page.waitForTimeout(550);
  assert.equal(await page.evaluate(()=>qaVm.catalogTestFolderId),null);
  await folderInput.fill('Folder đổi tên');await folderInput.press('Enter');await explorer.locator('.test-explorer-folder').filter({hasText:'Folder đổi tên'}).waitFor();
  assert.equal(await page.evaluate(()=>window.folderSaveCalls.at(-1).testMode),'DAILY_LISTENING');
  await explorer.locator('.test-explorer-folder .test-explorer-name').filter({hasText:'Folder đổi tên'}).dblclick();await folderInput.fill('Bỏ đổi');await folderInput.press('Escape');
  await explorer.locator('.test-explorer-folder').filter({hasText:'Folder đổi tên'}).waitFor();assert.deepEqual(errors,[]);
  await page.close();
 }}finally{await browser.close();}
});
