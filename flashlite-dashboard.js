/* FlashLite CPU run overlay. Public metrics only. Does not write to or replace the Flash/A22 feed. */
const FL_RUNS=Object.freeze({'A-FL02':{name:'A-FL02_FlashLite_CPU3000_20261229',path:'flashlite-status.json',cf:true},'A-FL03':{name:'A-FL03_FlashLite_CPU3000_20261229',path:'flashlite-afl03-status.json',cf:false}}), FL_STEPS=[500,1000,1500,2000,2500,3000];
const FL_RAW='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/refs/heads/dashboard-live/';
const flConfig=n=>Object.entries(FL_RUNS).find(([,v])=>v.name===n)||null;
const isFL=r=>!!flConfig(r?.name)&&r.arch_group==='flashlite';
const flLabel=n=>flConfig(n)?.[0]||n;
const flFinite=n=>typeof n==='number'&&Number.isFinite(n);
const flHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const flSnapshots=new Map(),flSig=new Map(),flFresh=new Map(),flBackoff=new Map();let flBusy=false,flWanted=(new URLSearchParams(location.search)).get('run')||'';
function flRead(p,cfg){
 if(p?.schema!==1||p.name!==cfg.name||p.family!=='FlashLite'||p.params!==1590146||p.train!==4096||p.validation!==512||p.max_steps!==3000||p.hardware!=='CPU'||(!cfg.cf&&p.counterfactual_enabled!==false)||!['training','evaluating','stopped','finished'].includes(p.phase)||!Array.isArray(p.history)||!p.history.length||p.history.length>3000)throw Error('Invalid source');
 const ts=Date.parse(p.source_time);if(!Number.isFinite(ts))throw Error('Invalid time');
 let prev=0;const history=p.history.map(x=>{if(!Number.isInteger(x.step)||x.step<=prev||x.step>3000||!flFinite(x.loss)||x.loss<0)throw Error('Invalid step');prev=x.step;return {s:x.step,l:x.loss,seconds:flFinite(x.step_seconds)&&x.step_seconds>0?x.step_seconds:null,rss:flFinite(x.rss_gib)&&x.rss_gib>0?x.rss_gib:null,warm:x.warmup===true};});
 const seen=new Set();const cps=(p.checkpoints||[]).filter(c=>c&&Number.isInteger(c.step)&&c.step>0&&c.step<=prev&&c.step%100===0&&flHash(c.sha256)&&['library_verified','drive_verified','both_verified'].includes(c.durability)&&!seen.has(c.step)&&seen.add(c.step)).sort((a,b)=>a.step-b.step);
 const evSeen=new Set();const evs=(p.evaluations||[]).filter(e=>e&&FL_STEPS.includes(e.step)&&e.step<=prev&&flHash(e.receipt_sha256)&&!evSeen.has(e.step)&&evSeen.add(e.step)).map(e=>{const t={step:e.step};for(const k of ['aesthetic_avg','mixed20_avg','pa_hsv_pct'])if(flFinite(e[k])&&e[k]>=0&&e[k]<=(k==='pa_hsv_pct'?100:10))t[k]=e[k];if(e.visual_review_verified===true&&e.pa_method==='vlm_checklist'&&e.pa_checks===36&&Number.isInteger(e.pa_passed)&&e.pa_passed>=0&&e.pa_passed<=36)Object.assign(t,{visual_review_verified:true,pa_method:'vlm_checklist',pa_checks:36,pa_passed:e.pa_passed,pa_overall_pct:e.pa_passed/36*100});if(flHash(e.visual_review_sha256)&&flFinite(e.p40_visual_avg)&&e.p40_visual_avg>=0&&e.p40_visual_avg<=10)t.p40_visual_avg=e.p40_visual_avg;return t;}).sort((a,b)=>a.step-b.step);
 const images=(p.samples||[]).filter(x=>x&&FL_STEPS.includes(x.step)&&x.step<=prev&&/^(p105|p40|pa12|mixed20)$/.test(x.suite)&&flHash(x.sha256)&&/^(all|rescaled|cfg1|p[12]|[0-9]{2})$/.test(x.page||'all')&&typeof x.path==='string'&&[x.suite+'_'+x.sha256.slice(0,16)+'.png',x.suite+'_'+(x.page||'all')+'_'+x.sha256.slice(0,16)+'.png'].some(n=>x.path==='flashlite_samples/'+cfg.name+'/'+x.step+'/'+n));
 return {history,cps,evs,images,ts,name:cfg.name,cf:cfg.cf,source:p.source_time,phase:p.phase,pause:p.stop_reason==='paused_user_requested_counterfactual_review'};
}
function flStatus(s){const fresh=Date.now()-s.ts<6*60*1000&&s.ts<=Date.now()+60000;
 return s.phase==='finished'?'训练步数已完成':s.phase==='stopped'?(s.pause?'训练已暂停':'训练已停止'):!fresh?'等待新日志':s.phase==='evaluating'?'评测中':'训练中';}
function flMake(s){
 const h=s.history,last=h.at(-1),label=flStatus(s),detail='云端 CPU · 2 线程 BF16 · 4,096 训练 / 512 验证 · 有效批量 16 · '+(s.cf?'原反事实训练':'无反事实独立新训练 · 每步16个普通原始皮肤、0合成CF/背面、0SSCF')+' · 网页每 5 秒查询；源端按真实日志快照更新，不估算中间步数。';
 const aux=s.evs.filter(e=>flFinite(e.p40_visual_avg)||e.visual_review_verified).map(e=>({step:e.step,p40_visual_avg:e.p40_visual_avg??null,strict_pa_percent:e.pa_overall_pct??null,strict_pa_passed:e.pa_passed??null}));
 return {name:s.name,arch_group:'flashlite',arch_label:'FlashLite A-FL',source:'FlashLite 云端 CPU',status:label==='训练步数已完成'?'done':label==='训练中'||label==='评测中'?'live':'archived',step:last.s,max_steps:3000,loss:last.l,params:'1.59M',lr:null,sps:last.seconds&&!last.warm?1/last.seconds:null,vram_gb:null,loss_history:h.map(x=>({s:x.s,l:x.l})),training_history:h.filter(x=>x.seconds).map(x=>({s:x.s,sps:1/x.seconds})),eval_metrics:s.evs,p40_metrics:[],flash_visual_reviews:aux,ckpts:s.cps.map(x=>'step '+x.step+' · '+x.durability+' · SHA256 '+x.sha256),samples:[],card_steps:[],prompts40_steps:[],tail_lines:h.slice(-80).map(x=>'step '+x.s+'/3000 · loss '+x.l+(x.seconds?' · '+x.seconds.toFixed(3)+' s/步':'')+(x.warm?'（预热）':'')),badges:['1,590,146 参数','64×64 RGBA','卷积 U-Net + 低分辨率 Transformer','UV 接缝图','无 VAE',s.cf?'旧版反事实数据':'无反事实样本/损失'],updated_ts:s.ts/1000,extra_metrics:{},stage:{kind:'live_telemetry',title:label,detail,pct:last.s/30},fl:s};
}
function flSummary(r){
 const s=r.fl,last=s.history.at(-1),cp=s.cps.at(-1);
 return '<section class="mob-card v4-hero" style="display:block"><div class="v4-kicker">FLASHLITE / CLOUD CPU</div><h2>'+esc(flLabel(s.name))+' · '+esc(flStatus(s))+'</h2><p><b>'+r.step+' / 3,000 步</b>　Loss '+last.l.toFixed(4)+'</p><div class="v4-hero-progress"><span style="width:'+r.step/30+'%"></span></div><p>'+esc(r.stage.detail)+'</p><p>1,590,146 参数 · 像素空间 U-Net + 低分辨率 Transformer + UV 接缝图</p><p>源快照：'+esc(s.source)+' · '+(last.seconds?last.seconds.toFixed(3)+' 秒/步'+(last.warm?'（首步预热）':'（当步）'):'未记录步耗时')+(last.rss?' · RSS '+last.rss.toFixed(2)+' GiB':'')+'</p><p>'+(cp?'第 '+cp.step+' 步恢复包 · '+(cp.durability==='library_verified'?'Library 已核验 / G 盘待归档':cp.durability==='both_verified'?'Library / G 盘均已核验':'G 盘已核验'):'尚无外部持久化检查点回执')+(s.pause?' · 用户要求暂停，当前反事实数据待重新研究，未启动第 301 步':'')+'；'+(s.evs.length?s.evs.length+' 个真实评测节点':'尚无正式评测结果')+'。</p><div class="flash-nodes">'+FL_STEPS.map(n=>'<span>'+n+' · '+(s.evs.some(e=>e.step===n)?'有评测回执':'待评测')+'</span>').join('')+'</div></section>';
}
const flView=new Map(),FL_SUITE_LABELS={p40:'P40 · 40题',mixed20:'Mixed-20',pa12:'PA-12 · 12题',p105:'P105 · 80张'};
function flSelectView(run,key,value){if(!flConfig(run)||!['step','suite'].includes(key))return;const state=flView.get(run)||{};state[key]=key==='step'?Number(value):String(value);flView.set(run,state);MOBILE_LAST_KEY='';renderAll();}
function flGallery(r){
 const imgs=r.fl.images;if(!imgs.length)return '<section class="mob-card"><h3>FlashLite · 真实采样</h3><p>尚无该运行的正式评测图，不使用其他模型的图片代替。</p></section>';
 const steps=[...new Set(imgs.map(x=>x.step))].sort((a,b)=>a-b),state=flView.get(r.name)||{},step=steps.includes(state.step)?state.step:steps.at(-1),eligible=imgs.filter(x=>x.step===step);
 const suites=Object.keys(FL_SUITE_LABELS).filter(x=>eligible.some(e=>e.suite===x)),suite=suites.includes(state.suite)?state.suite:suites[0];const rows=eligible.filter(x=>x.suite===suite);
 const sel=(key,values,active,label)=>'<label style="display:block;margin:.5rem 0">'+label+' <select aria-label="'+label+'" onchange="flSelectView(\''+r.name+'\',\''+key+'\',this.value)">'+values.map(v=>'<option value="'+v+'" '+(v===active?'selected':'')+'>'+esc(key==='step'?v+' 步':FL_SUITE_LABELS[v])+'</option>').join('')+'</select></label>';
 return '<section class="mob-card"><h3>'+esc(flLabel(r.name))+' · 真实生成图</h3><p>完整采样网格；点击放大。严格视觉评分独立审核，自动分数不代替严格实判。</p>'+sel('step',steps,step,'评测节点')+sel('suite',suites,suite,'评测类型')+rows.map(x=>'<figure style="margin:.5rem 0 1rem"><a href="'+FL_RAW+x.path+'" target="_blank" rel="noopener"><img loading="lazy" style="max-width:100%;image-rendering:pixelated" src="'+FL_RAW+x.path+'" alt="第 '+x.step+' 步 '+x.suite+' '+esc(x.page||'')+' 实际采样图"></a><figcaption>'+x.step+' 步 · '+esc(FL_SUITE_LABELS[x.suite])+' · '+esc(x.page||'')+'</figcaption></figure>').join('')+'</section>';
}
function flMerge(){if(!flSnapshots.size||!DATA?.runs)return;const rows=[...flSnapshots.values()].map(flMake).sort((a,b)=>(b.status==='live')-(a.status==='live')||b.updated_ts-a.updated_ts);DATA={...DATA,runs:[...rows,...DATA.runs.filter(r=>!flConfig(r.name))]};const wanted=FL_RUNS[flWanted]?.name;if(wanted&&flSnapshots.has(wanted)){selectedRun=wanted;MOBILE_NAME=wanted;sidebarArch='flashlite';MOBILE_FILTER='flashlite';if(LIVE_DATA)flWanted='';}}
const flOldAll=renderAll;renderAll=function(){flMerge();return flOldAll();};
const flOldSidebar=renderSidebar;renderSidebar=function(){flOldSidebar();const r=DATA?.runs?.find(x=>x.name===selectedRun);if(!isFL(r))return;document.getElementById('gpuBox').innerHTML='<div class="gpu-head">云端 CPU · 2 线程 BF16</div><div class="sub">不使用本机 GPU；进度来自已发布的训练日志。</div>';};
const flOldOverview=v4RenderOverview;v4RenderOverview=function(r){if(!isFL(r))return flOldOverview(r);document.body.classList.add('v4-ready');v4InitNav();document.getElementById('v4Overview').innerHTML=flSummary(r);};
const flOldPreview=renderPreview;renderPreview=function(){const r=DATA?.runs?.find(x=>x.name===selectedRun);if(!isFL(r))return flOldPreview();flOldPreview();const g=document.getElementById('cardsGrid'),s=document.getElementById('sheetWrap'),c=document.getElementById('comparePanel');g.style.display='block';s.style.display='none';c.style.display='none';g.innerHTML=flGallery(r);document.getElementById('previewTitle').textContent='FlashLite · 正式采样';};
const flOldMobSelect=mobSelect;mobSelect=function(){const chosen=DATA?.runs?.find(x=>x.name===MOBILE_NAME);if(chosen)return chosen;return DATA?.runs?.find(x=>isFL(x)&&x.status==='live')||flOldMobSelect();};
const flOldMob=mobProgress;mobProgress=r=>isFL(r)?flSummary(r):flOldMob(r);
const flOldSamples=mobSamples;mobSamples=r=>isFL(r)?flGallery(r):flOldSamples(r);
const flOldLabel=v4StatusLabel;v4StatusLabel=r=>isFL(r)?flStatus(r.fl):flOldLabel(r);
const flOldMobStatus=mobStatus;mobStatus=r=>isFL(r)?flStatus(r.fl):flOldMobStatus(r);
const flOldMobLabel=mobLabel;mobLabel=r=>isFL(r)?flLabel(r.name)+' · FlashLite':flOldMobLabel(r);
const flOldVLabel=v4RunLabel;v4RunLabel=n=>flConfig(n)?flLabel(n):flOldVLabel(n);
const flOldShort=flashArchShort;flashArchShort=r=>isFL(r)?flLabel(r.name):flOldShort(r);
const flOldText=flashArchText;flashArchText=r=>isFL(r)?'FlashLite A-FL':flOldText(r);
const flOldCls=flashArchClass;flashArchClass=r=>isFL(r)?'arch-auto':flOldCls(r);
const flOldScope=flashScopeMatches;flashScopeMatches=r=>isFL(r)||isFL(DATA?.runs?.find(x=>x.name===selectedRun))?isFL(r)&&r.name===selectedRun:flOldScope(r);
const flOldSelector=renderSelector;renderSelector=function(){flOldSelector();if(isFL(DATA?.runs?.find(x=>x.name===selectedRun))){const note=document.querySelector('#selectorDrawer')?.parentElement?.querySelector('.flash-comparison-note')||document.querySelector('.flash-comparison-note');if(note)note.textContent='FlashLite 独立训练目标；A-FL02 与无反事实 A-FL03 的 Loss 口径不同，只比较当前运行真实日志点。';}};
async function flPoll(){
 if(flBusy)return;flBusy=true;let changed=false;
 try{await Promise.all(Object.values(FL_RUNS).map(async cfg=>{
  if((flBackoff.get(cfg.name)||0)>Date.now())return;
  const prior=flSnapshots.get(cfg.name);
  try{const src=await getLiveJson(FL_RAW+cfg.path+'?t='+Math.floor(Date.now()/5000)),snap=flRead(src,cfg),sig=JSON.stringify(src);
   if(prior&&(snap.ts<prior.ts||snap.history.at(-1).s<prior.history.at(-1).s||snap.history.length<prior.history.length||snap.evs.length<prior.evs.length||snap.images.length<prior.images.length||(prior.phase==='stopped'&&snap.phase!=='stopped')||prior.cps.some(c=>!snap.cps.some(n=>n.step===c.step&&n.sha256===c.sha256&&(c.durability!=='both_verified'||n.durability==='both_verified')))))return;
   if(sig!==flSig.get(cfg.name)||flFresh.get(cfg.name)!==flStatus(snap)){flSnapshots.set(cfg.name,snap);flSig.set(cfg.name,sig);flFresh.set(cfg.name,flStatus(snap));changed=true;}
  }catch(e){if(!prior)flBackoff.set(cfg.name,Date.now()+60000);if(prior&&flFresh.get(cfg.name)!==flStatus(prior)){flFresh.set(cfg.name,flStatus(prior));changed=true;}}
 }));if(changed){MOBILE_LAST_KEY='';if(DATA)renderAll();}}finally{flBusy=false;}
}
flPoll();setInterval(()=>{if(autoRefresh)flPoll();},5000);
