/* FlashLite CPU run overlay. Public metrics only. Does not write to or replace the Flash/A22 feed. */
const FL_ID='A-FL02_FlashLite_CPU3000_20261229', FL_STEPS=[500,1000,1500,2000,2500,3000];
const FL_RAW='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/';
const isFL=r=>r?.name===FL_ID&&r.arch_group==='flashlite';
const flFinite=n=>typeof n==='number'&&Number.isFinite(n);
const flHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
let flSnapshot=null, flBusy=false,flSignature='',flFreshState='',flWanted=(new URLSearchParams(location.search)).get('run')==='A-FL02';
function flRead(p){
 if(p?.schema!==1||p.name!==FL_ID||p.family!=='FlashLite'||p.params!==1590146||p.train!==4096||p.validation!==512||p.max_steps!==3000||p.hardware!=='CPU'||!['training','evaluating','stopped','finished'].includes(p.phase)||!Array.isArray(p.history)||!p.history.length||p.history.length>3000)throw Error('Invalid source');
 const ts=Date.parse(p.source_time);if(!Number.isFinite(ts))throw Error('Invalid time');
 let prev=0;const history=p.history.map(x=>{if(!Number.isInteger(x.step)||x.step<=prev||x.step>3000||!flFinite(x.loss)||x.loss<0)throw Error('Invalid step');prev=x.step;return {s:x.step,l:x.loss,seconds:flFinite(x.step_seconds)&&x.step_seconds>0?x.step_seconds:null,rss:flFinite(x.rss_gib)&&x.rss_gib>0?x.rss_gib:null,warm:x.warmup===true};});
 const seen=new Set();const cps=(p.checkpoints||[]).filter(c=>c&&Number.isInteger(c.step)&&c.step>0&&c.step<=prev&&c.step%100===0&&flHash(c.sha256)&&['library_verified','drive_verified','both_verified'].includes(c.durability)&&!seen.has(c.step)&&seen.add(c.step)).sort((a,b)=>a.step-b.step);
 const evSeen=new Set();const evs=(p.evaluations||[]).filter(e=>e&&FL_STEPS.includes(e.step)&&e.step<=prev&&flHash(e.receipt_sha256)&&!evSeen.has(e.step)&&evSeen.add(e.step)).map(e=>{const t={step:e.step};for(const k of ['aesthetic_avg','mixed20_avg','pa_hsv_pct'])if(flFinite(e[k])&&e[k]>=0&&e[k]<=(k==='pa_hsv_pct'?100:10))t[k]=e[k];if(e.visual_review_verified===true&&e.pa_method==='vlm_checklist'&&e.pa_checks===36&&Number.isInteger(e.pa_passed)&&e.pa_passed>=0&&e.pa_passed<=36)Object.assign(t,{visual_review_verified:true,pa_method:'vlm_checklist',pa_checks:36,pa_passed:e.pa_passed,pa_overall_pct:e.pa_passed/36*100});if(flHash(e.visual_review_sha256)&&flFinite(e.p40_visual_avg)&&e.p40_visual_avg>=0&&e.p40_visual_avg<=10)t.p40_visual_avg=e.p40_visual_avg;return t;}).sort((a,b)=>a.step-b.step);
 const images=(p.samples||[]).filter(x=>x&&FL_STEPS.includes(x.step)&&x.step<=prev&&/^(p105|p40|pa12|mixed20)$/.test(x.suite)&&flHash(x.sha256)&&x.path==='flashlite_samples/'+FL_ID+'/'+x.step+'/'+x.suite+'_'+x.sha256.slice(0,16)+'.png');
 return {history,cps,evs,images,ts,source:p.source_time,phase:p.phase,pause:p.stop_reason==='paused_user_requested_counterfactual_review'};
}
function flStatus(s){const fresh=Date.now()-s.ts<6*60*1000&&s.ts<=Date.now()+60000;
 return s.phase==='finished'?'训练步数已完成':s.phase==='stopped'?(s.pause?'训练已暂停':'训练已停止'):!fresh?'等待新日志':s.phase==='evaluating'?'评测中':'训练中';}
function flMake(s){
 const h=s.history,last=h.at(-1),label=flStatus(s),detail='云端 CPU · 2 线程 BF16 · 4,096 训练 / 512 验证 · 有效批量 16 · 网页每 5 秒查询；源端按真实日志快照更新，不估算中间步数。';
 const aux=s.evs.filter(e=>flFinite(e.p40_visual_avg)||e.visual_review_verified).map(e=>({step:e.step,p40_visual_avg:e.p40_visual_avg??null,strict_pa_percent:e.pa_overall_pct??null,strict_pa_passed:e.pa_passed??null}));
 return {name:FL_ID,arch_group:'flashlite',arch_label:'FlashLite A-FL',source:'FlashLite 云端 CPU',status:label==='训练步数已完成'?'done':label==='训练中'||label==='评测中'?'live':'archived',step:last.s,max_steps:3000,loss:last.l,params:'1.59M',lr:null,sps:last.seconds&&!last.warm?1/last.seconds:null,vram_gb:null,loss_history:h.map(x=>({s:x.s,l:x.l})),training_history:h.filter(x=>x.seconds).map(x=>({s:x.s,sps:1/x.seconds})),eval_metrics:s.evs,p40_metrics:[],flash_visual_reviews:aux,ckpts:s.cps.map(x=>'step '+x.step+' · '+x.durability+' · SHA256 '+x.sha256),samples:[],card_steps:[],prompts40_steps:[],tail_lines:h.slice(-80).map(x=>'step '+x.s+'/3000 · loss '+x.l+(x.seconds?' · '+x.seconds.toFixed(3)+' s/步':'')+(x.warm?'（预热）':'')),badges:['1,590,146 参数','64×64 RGBA','卷积 U-Net + 低分辨率 Transformer','UV 接缝图','无 VAE'],updated_ts:s.ts/1000,extra_metrics:{},stage:{kind:'live_telemetry',title:label,detail,pct:last.s/30},fl:s};
}
function flSummary(r){
 const s=r.fl,last=s.history.at(-1),cp=s.cps.at(-1);
 return '<section class="mob-card v4-hero" style="display:block"><div class="v4-kicker">FLASHLITE / CLOUD CPU</div><h2>A-FL02 · '+esc(flStatus(s))+'</h2><p><b>'+r.step+' / 3,000 步</b>　Loss '+last.l.toFixed(4)+'</p><div class="v4-hero-progress"><span style="width:'+r.step/30+'%"></span></div><p>'+esc(r.stage.detail)+'</p><p>1,590,146 参数 · 像素空间 U-Net + 低分辨率 Transformer + UV 接缝图</p><p>源快照：'+esc(s.source)+' · '+(last.seconds?last.seconds.toFixed(3)+' 秒/步'+(last.warm?'（首步预热）':'（当步）'):'未记录步耗时')+(last.rss?' · RSS '+last.rss.toFixed(2)+' GiB':'')+'</p><p>'+(cp?'第 '+cp.step+' 步恢复包 · '+(cp.durability==='library_verified'?'Library 已核验 / G 盘待归档':cp.durability==='both_verified'?'Library / G 盘均已核验':'G 盘已核验'):'尚无外部持久化检查点回执')+(s.pause?' · 用户要求暂停，当前反事实数据待重新研究，未启动第 301 步':'')+'；'+(s.evs.length?s.evs.length+' 个真实评测节点':'尚无正式评测结果')+'。</p><div class="flash-nodes">'+FL_STEPS.map(n=>'<span>'+n+' · '+(s.evs.some(e=>e.step===n)?'有评测回执':'待评测')+'</span>').join('')+'</div></section>';
}
function flGallery(r){const images=r.fl.images;return '<section class="mob-card"><h3>FlashLite · 真实采样</h3>'+(images.length?images.map(x=>'<figure><a href="'+FL_RAW+x.path+'" target="_blank" rel="noopener"><img loading="lazy" style="max-width:100%;image-rendering:pixelated" src="'+FL_RAW+x.path+'" alt="第 '+x.step+' 步 '+x.suite+' 实际采样图"></a><figcaption>'+x.step+' 步 · '+x.suite+'</figcaption></figure>').join(''):'<p>尚无该运行的正式评测图，不使用其他模型的图片代替。</p>')+'</section>';}
function flMerge(){if(!flSnapshot||!DATA?.runs)return;const row=flMake(flSnapshot);DATA={...DATA,runs:[row,...DATA.runs.filter(r=>r.name!==FL_ID)]};if(flWanted){selectedRun=FL_ID;MOBILE_NAME=FL_ID;sidebarArch='flashlite';MOBILE_FILTER='flashlite';flWanted=false;}}
const flOldAll=renderAll;renderAll=function(){flMerge();return flOldAll();};
const flOldSidebar=renderSidebar;renderSidebar=function(){flOldSidebar();const r=DATA?.runs?.find(x=>x.name===selectedRun);if(!isFL(r))return;document.getElementById('gpuBox').innerHTML='<div class="gpu-head">云端 CPU · 2 线程 BF16</div><div class="sub">不使用本机 GPU；进度来自已发布的训练日志。</div>';};
const flOldOverview=v4RenderOverview;v4RenderOverview=function(r){if(!isFL(r))return flOldOverview(r);document.body.classList.add('v4-ready');v4InitNav();document.getElementById('v4Overview').innerHTML=flSummary(r);};
const flOldPreview=renderPreview;renderPreview=function(){const r=DATA?.runs?.find(x=>x.name===selectedRun);if(!isFL(r))return flOldPreview();flOldPreview();const g=document.getElementById('cardsGrid'),s=document.getElementById('sheetWrap'),c=document.getElementById('comparePanel');g.style.display='block';s.style.display='none';c.style.display='none';g.innerHTML=flGallery(r);document.getElementById('previewTitle').textContent='FlashLite · 正式采样';};
const flOldMob=mobProgress;mobProgress=r=>isFL(r)?flSummary(r):flOldMob(r);
const flOldSamples=mobSamples;mobSamples=r=>isFL(r)?flGallery(r):flOldSamples(r);
const flOldLabel=v4StatusLabel;v4StatusLabel=r=>isFL(r)?flStatus(r.fl):flOldLabel(r);
const flOldMobStatus=mobStatus;mobStatus=r=>isFL(r)?flStatus(r.fl):flOldMobStatus(r);
const flOldMobLabel=mobLabel;mobLabel=r=>isFL(r)?'A-FL02 · FlashLite':flOldMobLabel(r);
const flOldVLabel=v4RunLabel;v4RunLabel=n=>n===FL_ID?'A-FL02':flOldVLabel(n);
const flOldShort=flashArchShort;flashArchShort=r=>isFL(r)?'A-FL02':flOldShort(r);
const flOldText=flashArchText;flashArchText=r=>isFL(r)?'FlashLite A-FL':flOldText(r);
const flOldCls=flashArchClass;flashArchClass=r=>isFL(r)?'arch-auto':flOldCls(r);
const flOldScope=flashScopeMatches;flashScopeMatches=r=>isFL(r)||isFL(DATA?.runs?.find(x=>x.name===selectedRun))?isFL(r)&&isFL(DATA?.runs?.find(x=>x.name===selectedRun)):flOldScope(r);
const flOldSelector=renderSelector;renderSelector=function(){flOldSelector();if(isFL(DATA?.runs?.find(x=>x.name===selectedRun))){const note=document.querySelector('#selectorDrawer')?.parentElement?.querySelector('.flash-comparison-note')||document.querySelector('.flash-comparison-note');if(note)note.textContent='FlashLite 云端 CPU 单独比较；只显示真实日志点。';}};
async function flPoll(){
 if(flBusy)return;flBusy=true;
 try{const src=await getLiveJson(FL_RAW+'flashlite-status.json?t='+Math.floor(Date.now()/5000)),snap=flRead(src),sig=JSON.stringify(src);
 if(flSnapshot&&(snap.ts<flSnapshot.ts||snap.history.at(-1).s<flSnapshot.history.at(-1).s))return;
 if(sig!==flSignature||flFreshState!==flStatus(snap)){flSnapshot=snap;flSignature=sig;flFreshState=flStatus(snap);MOBILE_LAST_KEY='';if(DATA)renderAll();}
 }catch(e){if(flSnapshot&&flFreshState!==flStatus(flSnapshot)){flFreshState=flStatus(flSnapshot);MOBILE_LAST_KEY='';if(DATA)renderAll();}}finally{flBusy=false;}
}
flPoll();setInterval(()=>{if(autoRefresh)flPoll();},5000);
