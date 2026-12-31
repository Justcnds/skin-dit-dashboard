/* Exact-node compare, isolated from the original single-model route. */
(() => {
 'use strict';
 const C={active:false,step:0,variant:'ema',ref:'',sort:'p',query:'',scope:'all',protocol:'all',suite:'mixed',view:'card',samplePage:0,imagePage:0,sampleQuery:'',generation:0,modalGeneration:0,refData:null,refImages:null,metric:{},pending:new Map(),urls:new Set(),modalUrls:new Set(),chart:'p',expanded:new Set(),wallDensity:'compact',wallCache:new Map(),wallBytes:0,wallActive:0,wallQueue:new Map(),selected:null};
 const validKey=k=>/^A-FL\d{2,3}(?:-R1)?_\d{6}_(ema|ema_mid|phema_075|phema_085)$/.test(k);
 const fetchJson=async u=>{try{const r=await fetch(u,{cache:'no-store',signal:AbortSignal.timeout(12000)});return r.ok?await r.json():null}catch{return null}};
 C.ingest=j=>{if(j?.schema!==1||!j.nodes)return;for(const [k,v] of Object.entries(j.nodes))if(validKey(k)&&v&&Number.isFinite(v.p)&&Number.isFinite(v.m))C.metric[k]=v};
 C.update=async revision=>{const j=await fetchJson(revision?'https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/'+revision+'/unified/compare-data.json':'https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/compare-data.json?t='+Math.floor(Date.now()/60000));C.ingest(j);if(C.active&&!$('modal').open)C.paintTable()};
 fetchJson('view/compare-data.json?v=202612310840').then(j=>{C.ingest(j);if(C.active)C.paintTable()});
 const original=window.flashGalleryReady;
 window.flashGalleryReady=(d,images)=>{
  const p=C.pending.get(d?.key);
  if(!p){if(!C.active)original?.(d,images);return}
  const rec=galleryIndex[d.key], counts=Object.values(d.sets||{}).map(x=>x.length).join(',');
  if(!rec||!images||Object.keys(images).length!==rec.pngs||counts!=='20,80,12,40,40'){p.reject(Error('采样校验失败'));return}
  p.resolve({d,images});
 };
 function galleryFor(n){
  if(!validKey(n?.key))return Promise.reject(Error('此历史节点没有可匹配的采样资源'));
  if(galleryLoadedKey===n.key&&detail?.key===n.key&&galleryImages)return Promise.resolve({d:detail,images:galleryImages});
  const rec=galleryIndex[n.key];
  if(!rec||!/^flashlite-samples-(01-40|41-80|81-up)$/.test(rec.tag))return Promise.reject(Error('公开采样尚不可用'));
  if(C.pending.has(n.key))return C.pending.get(n.key).promise;
  let yes,no;const promise=new Promise((resolve,reject)=>{yes=resolve;no=reject}); const script=document.createElement('script');
  const finish=()=>{clearTimeout(timer);script.remove();C.pending.delete(n.key)};
  const p={promise,resolve:v=>{finish();yes(v)},reject:e=>{finish();no(e)}};
  C.pending.set(n.key,p);script.async=true;script.src='https://github.com/Justcnds/skin-dit-dashboard/releases/download/'+rec.tag+'/'+n.key+'.js';
  const timer=setTimeout(()=>p.reject(Error('采样读取超时')),40000);script.onerror=()=>p.reject(Error('采样读取失败'));
  script.onload=()=>{if(C.pending.has(n.key))p.reject(Error('采样索引与文件不一致'))};
  document.head.append(script);return promise;
 }
 const stepsList=()=>[...new Set(db.runs.flatMap(r=>r.nodes.map(n=>n.step)).filter(Number.isInteger))].sort((a,b)=>a-b);
 const candidates=()=>db.runs.flatMap(r=>r.nodes.filter(n=>n.step===C.step&&n.variant===C.variant).map(n=>({r,n})));
 const md=n=>{let m=C.metric[n.key];return m&&m.p===n.p&&m.m===n.m?m:{}};
 function sampleConfig(o){const m=md(o.n);return {protocol:o.n.protocol||m.protocol||'未记录',steps:m.sample_steps??o.r.sample_steps??null,p40:m.p40_steps??null,cfg:m.cfg??o.r.cfg_scale??null}}
 function group(o){const g=sampleConfig(o);return [g.protocol,g.steps??'?',g.p40??'?',g.cfg??'?'].join('|')}
 function strictProtocol(a,b,suite=C.suite){
  const x=sampleConfig(a),y=sampleConfig(b);
  if(x.protocol!==y.protocol)return '协议不同';
  const k=suite==='cfg1'||suite==='cfg25'?'p40':'steps';
  if(x[k]!=null&&y[k]!=null&&x[k]!==y[k])return '采样步数不同';
  if(x.cfg!=null&&y.cfg!=null&&x.cfg!==y.cfg&&k==='steps')return 'CFG不同';
  if(x[k]==null||y[k]==null)return '采样配置未完整记录';
  if(k==='steps'&&(x.cfg==null||y.cfg==null))return '同协议/步数；CFG未完整记录';
  return '同协议、同已知采样配置';
 }
 function reference(){return candidates().find(o=>o.r.code===C.ref)}
 const field=(o,k)=>k==='p'||k==='m'?o.n[k]:k==='params'?md(o.n).params??o.r.parameters:k==='x'?md(o.n).validation_x0??o.n.x:k==='p2_mean_all'?md(o.n)[k]??o.n.sym:k==='cut_cross'?md(o.n)[k]??o.n.cut:k==='pa_overall_pct'?md(o.n)[k]??o.n.hsv:md(o.n)[k];
 const titleOf=r=>typeof r.title==='string'&&r.title.trim()&&r.title.trim()!==r.code?r.title.trim():'具体改动未记录';
 const identity=o=>esc(o.r.code)+' <span class="cmp-change" title="'+esc(titleOf(o.r))+'">'+esc(titleOf(o.r))+'</span>';
 const METRICS=[
 ['p','P105 美学','美学均分 · 0–10','up',3,10],['m','Mixed20 泛化','美学均分 · 0–10','up',3,10],
 ['loss','训练末步 Loss','实录目标值 · 各模型损失定义/权重不同，不排名','neutral',5],
 ['loss_x0','训练 x0 Loss','末步原记录 · 目标/尺度需核对，不排名','neutral',5],
 ['x','验证 x0 / MSE','验证误差 · 不同验证配置不可直接等价','down',5],
 ['p2_mean_all','① 对称差','平均差 · 数值升序','down',4],['p2_severe_rate_pct','① 严重不对称率','严重比例 (%) · 数值升序','down',2,100],['p2_warn_rate_pct','① 对称警告率','警告比例 (%) · 数值升序','down',2,100],
 ['cut_cross','② 3D 跨面色差','跨面边界色差 · 数值升序','down',2],['cut_excess','② 接缝超出','额外色差 · 数值升序','down',2],['cut_relative','② 相对接缝','相对色差 · 原值，非美学排名','neutral',4],
 ['sw_pos_back_l2','③ 背部切换响应','L2 响应强度 · 非语义命中率','neutral',4],['sw_arm_flip_cos','③ 手臂切换余弦','余弦响应 −1 至 1 · 非语义命中率','signed',4,1],['sw_eye_flip_cos','③ 双眼切换余弦','余弦响应 −1 至 1 · 非语义命中率','signed',4,1],['sw_hair_head_l2','③ 发饰切换响应','L2 响应强度 · 非语义命中率','neutral',4],['sw_belt_torso_l2','③ 腰带切换响应','L2 响应强度 · 非语义命中率','neutral',4],
 ['aesthetic_ge7','④ P105 ≥7分','达到阈值的图像数 · 不代替语义正确性','up',0,80],['aesthetic_ge8','④ P105 ≥8分','达到阈值的图像数','up',0,80],
 ['p105_tv','⑤ P105 像素TV','像素变化强度 · 越低不必然更好','neutral',5],['p105_blk_pct','⑤ P105 纯黑占比','像素比例 (%) · 原值，不评好坏','neutral',3,100],['p105_wht_pct','⑤ P105 纯白占比','像素比例 (%) · 原值，不评好坏','neutral',3,100],['p105_high_sat_pct','⑤ P105 高饱和占比','像素比例 (%) · 原值，不评好坏','neutral',3,100],
 ['mixed_tv','⑥ Mixed20 像素TV','变化强度 · 越低不必然更好','neutral',5],['mixed_blk_pct','⑥ Mixed20 纯黑占比','比例 (%) · 原值，不评好坏','neutral',3,100],['mixed_wht_pct','⑥ Mixed20 纯白占比','比例 (%) · 原值，不评好坏','neutral',3,100],['mixed_high_sat_pct','⑥ Mixed20 高饱和占比','比例 (%) · 原值，不评好坏','neutral',3,100],
 ['pa_overall_pct','⑦ HSV 色区诊断','自动诊断 (%) · 不是人工语义准确率','up',2,100],['pa_lr_spatial_pct','⑦ HSV 左右诊断','自动诊断 (%) · 非人工','up',2,100],['pa_back_pct','⑦ HSV 背面诊断','自动诊断 (%) · 非人工','up',2,100],['pa_color_pct','⑦ HSV 色彩诊断','自动诊断 (%) · 非人工','up',2,100],
 ['tps_recent','纯训练速度','最近最多16步耗时中位数倒数 · 步/秒','up',2],['params','参数量','模型规模 · 不是质量排名','neutral',0]
 ];
 const metricDef=k=>METRICS.find(x=>x[0]===k)||METRICS[0];
 const byCode=(a,b)=>a.r.code.localeCompare(b.r.code,undefined,{numeric:true});
 function rankRows(a,k){
   const dir=metricDef(k)[3];return [...a].sort((x,y)=>{if(!!x.r.comparison_excluded!==!!y.r.comparison_excluded)return x.r.comparison_excluded?1:-1;
    if(dir==='neutral'||dir==='signed')return byCode(x,y);
    const vx=field(x,k),vy=field(y,k);return (Number.isFinite(vx)&&Number.isFinite(vy)?(dir==='down'?vx-vy:vy-vx):Number.isFinite(vy)?1:Number.isFinite(vx)?-1:0)||byCode(x,y)})
 }
 function rankChart(all){
  const [k,label,desc,dir,dec,bound]=metricDef(C.chart),rows=rankRows(all,k),values=rows.map(o=>field(o,k)).filter(Number.isFinite),max=bound??Math.max(1e-10,...values.map(Math.abs)),ordered=dir==='up'||dir==='down';
  const format=v=>k==='params'?fmt(v/1e6,2)+'M':fmt(v,dec),missing=rows.length-values.length,ref=reference();
  let ix=0;
  return '<section class="panel cmp-chart"><div class="bar cmp-chart-head"><div><h2>跨模型指标图</h2><small>'+esc(desc)+'</small></div><select id="cmpMetric" aria-label="图表指标">'+METRICS.map(x=>'<option value="'+x[0]+'"'+(x[0]===k?' selected':'')+'>'+esc(x[1])+'</option>').join('')+'</select></div><div class="cmp-chart-scale"><span>'+esc(ordered?'数值 '+(dir==='up'?'降序':'升序'):'按模型编号排列 · 不排名')+' · '+values.length+' 有数据 / '+missing+' 缺失</span><span>条形尺度 '+(dir==='signed'?'−1 / 0 / +1':'0 → '+format(max))+'</span></div><div class="cmp-chart-grid" id="cmpChartRows">'+rows.map(o=>{const v=field(o,k),has=Number.isFinite(v),exclude=!!o.r.comparison_excluded,refrow=o.r.code===C.ref;
   let w=has?Math.min(100,Math.abs(v)/max*100):0,left=0;if(dir==='signed'){w=Math.min(50,w/2);left=v<0?50-w:50}
   const rank=ordered&&has&&!exclude?String(++ix).padStart(2,'0'):'·';
   return '<div class="cmp-chart-row '+(refrow?'cmp-chart-ref':'')+(exclude?' cmp-excluded':'')+'" title="'+esc(o.r.code+' · '+titleOf(o.r)+(ref?' · '+strictProtocol(o,ref):''))+'"><span class="cmp-rank">'+rank+'</span><div class="cmp-chart-caption"><b>'+esc(o.r.code)+'</b><span>'+esc(titleOf(o.r))+'</span></div><div class="cmp-track '+(dir==='signed'?'cmp-signed':'')+'"><i class="cmp-bar '+(k==='p'?'cmp-p':k==='m'?'cmp-m':'')+'" style="width:'+w+'%;left:'+left+'%"></i></div><span class="cmp-chart-value">'+(has?format(v):'—')+'</span></div>'
  }).join('')+'</div><small class="cmp-chart-hint">参考行突出显示；历史已替代分支不排名。混合协议仅按实际数值排列，不等于同条件优劣。</small></section>'
 }
 function metricDetail(o){
  const m=md(o.n),g=sampleConfig(o),f=(k,p=3)=>fmt(field(o,k),p),j=(keys,p=3)=>keys.map(k=>f(k,p)).join(' / '),ref=reference();
  const items=[['① 对称差 / 严重% / 警告%',j(['p2_mean_all','p2_severe_rate_pct','p2_warn_rate_pct'],4)],['② 跨面 / 超出 / 相对',j(['cut_cross','cut_excess','cut_relative'],3)],['③ 背 / 臂 / 眼 / 发 / 腰',j(['sw_pos_back_l2','sw_arm_flip_cos','sw_eye_flip_cos','sw_hair_head_l2','sw_belt_torso_l2'],3)],['④ P105 ≥7 / ≥8',j(['aesthetic_ge7','aesthetic_ge8'],0)],['⑤ P105 TV / 黑 / 白 / 饱和%',j(['p105_tv','p105_blk_pct','p105_wht_pct','p105_high_sat_pct'],4)],['⑥ Mixed20 TV / 黑 / 白 / 饱和%',j(['mixed_tv','mixed_blk_pct','mixed_wht_pct','mixed_high_sat_pct'],4)],['⑦ HSV 总 / 左右 / 背 / 色彩%',j(['pa_overall_pct','pa_lr_spatial_pct','pa_back_pct','pa_color_pct'],2)+' · 人工：未见分数'],['训练 x0 / 验证 x0 MSE',j(['loss_x0','x'],5)],['采样协议',g.protocol+' · '+(g.steps??'—')+'步 · P40 '+(g.p40??'—')+' · CFG '+(g.cfg??'—')+(ref?' · '+strictProtocol(o,ref):'')]];
  return '<div class="cmp-metric-detail">'+items.map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>'
 }
 function mini(v,k,precision=3,max=10){if(!Number.isFinite(v))return '<span class="mut">—</span>';return '<div class="cmp-mini"><span>'+fmt(v,precision)+'</span><div class="cmp-track"><i class="cmp-bar '+(k==='p'?'cmp-p':k==='m'?'cmp-m':'')+'" style="width:'+Math.max(0,Math.min(100,v/max*100))+'%"></i></div></div>'}

 function visibleRows(){
  let a=candidates(),ref=reference(),q=C.query.trim().toLowerCase();
  if(q)a=a.filter(o=>(o.r.code+' '+o.r.title+' '+o.r.category).toLowerCase().includes(q));
  if(C.scope==='trained')a=a.filter(o=>!o.r.inference_only&&!o.r.comparison_excluded&&o.r.status!=='历史'&&!/历史|已替代/.test(o.r.status+' '+o.r.category));
  if(C.scope==='gallery')a=a.filter(o=>galleryIndex[o.n.key]);
  if(C.protocol==='ref'&&ref)a=a.filter(o=>group(o)===group(ref));
  const lower=['params','x','p2_mean_all','cut_cross','p105_tv'].includes(C.sort);
  a.sort((a,b)=>{if(!!a.r.comparison_excluded!==!!b.r.comparison_excluded)return a.r.comparison_excluded?1:-1;const x=field(a,C.sort),y=field(b,C.sort);return (Number.isFinite(x)&&Number.isFinite(y)?(lower?x-y:y-x):Number.isFinite(y)?1:Number.isFinite(x)?-1:0)||a.r.code.localeCompare(b.r.code,undefined,{numeric:true})});return a
 }
 function closeModalImages(){for(const u of C.modalUrls)URL.revokeObjectURL(u);C.modalUrls.clear()}
 function closeImages(){for(const u of C.urls)URL.revokeObjectURL(u);C.urls.clear();closeModalImages()}
 function blobURL(images,name,zoom){let raw=images?.[name];if(typeof raw!=='string')return '';let bytes=Uint8Array.from(atob(raw),x=>x.charCodeAt(0));const u=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));(zoom?C.modalUrls:C.urls).add(u);return u}
 function preview(x,images,v,zoom=false){
  const u=blobURL(images,x[v],zoom);if(!u)return '<div class="cmp-image-empty">此视图未归档</div>';
  let style='',cls=v==='card'?'':'flat';
  if(v==='card'&&x.crop){const c=x.crop;style='width:'+100*c[0]/c[3]+'%;left:'+(-100*c[1]/c[3])+'%;top:'+(-100*c[2]/(c[3]*.75))+'%'}
  return '<div class="preview '+cls+'"><img loading="'+(zoom?'eager':'lazy')+'" alt="'+esc(x.id)+' · '+(v==='card'?'3D 正背面':v==='skin'?'UV皮肤':'原始输出')+'" style="'+style+'" src="'+u+'"></div><a class="cmp-full" href="'+u+'" target="_blank" rel="noopener noreferrer">放大 / 打开原图 ↗</a>';
 }
 C.toggle=()=>{if(C.active){C.active=false;C.generation++;C.modalGeneration++;C.refData=C.refImages=null;closeImages();$('modal').classList.remove('cmp-modal');if($('modal').open)$('modal').close();showRun();return}
  C.active=true;C.step=chosen?.step||stepsList()[0];C.variant='ema';C.ref=run.code;C.suite=sets[tab]?tab:'mixed';C.samplePage=0;C.imagePage=0;C.query='';C.scope='all';C.protocol='all';C.render();
 };
 C.leave=()=>{if(C.wallObserver)stopWall();C.active=false;C.generation++;C.modalGeneration++;C.refData=C.refImages=null;closeImages();$('modal').classList.remove('cmp-modal')};
 C.render=()=>{
  if(!C.active||!run)return;
  const all=candidates();if(!all.some(o=>o.r.code===C.ref))C.ref=all.find(o=>galleryIndex[o.n.key])?.r.code||all[0]?.r.code||run.code;
  const variants=[...new Set(db.runs.flatMap(r=>r.nodes.filter(n=>n.step===C.step).map(n=>n.variant)))];
  $('app').innerHTML='<div class="bar"><button id="cmpBack">← 全部实验</button><span>'+esc(run.code)+'</span><div class="row"><button id="cmpSingle">单模型</button><button class="on">横向对比</button></div></div>'+
   '<div class="tools"><h1>同一步数 · 横向对比</h1><p>只显示确有该精确评测节点及所选权重的模型。无节点不取最近步数，历史不同执行分支独立展示。</p></div>'+
   '<section class="panel cmp-controls"><div><small>评测步数</small><select id="cmpStep" aria-label="对比步数">'+stepsList().map(s=>'<option value="'+s+'" '+(s===C.step?'selected':'')+'>'+s.toLocaleString()+' 步</option>').join('')+'</select></div>'+
   '<div><small>评测权重</small><select id="cmpVariant" aria-label="对比权重">'+[...new Set(['ema',...variants,C.variant])].map(v=>'<option value="'+esc(v)+'" '+(v===C.variant?'selected':'')+'>'+esc(weight(v))+'</option>').join('')+'</select></div>'+
   '<div><small>参考模型</small><select id="cmpReference" aria-label="参考模型">'+all.map(o=>'<option value="'+o.r.code+'" '+(o.r.code===C.ref?'selected':'')+'>'+esc(o.r.code+' · '+titleOf(o.r))+'</option>').join('')+'</select></div></section>'+
   '<div id="cmpSummary"></div><div class="bar tools"><input id="cmpSearch" placeholder="搜索模型、实验或分类" aria-label="搜索对比模型" value="'+esc(C.query)+'"><div class="row"><select id="cmpScope" aria-label="范围"><option value="all">全部精确节点</option><option value="trained">仅正式训练（不含历史/仅采样）</option><option value="gallery">已有公开采样</option></select><select id="cmpProtocol" aria-label="协议筛选"><option value="all">全部协议（显示差异）</option><option value="ref">与参考已知协议配置相同</option></select><select id="cmpSort" aria-label="对比排序"><option value="p">P105 降序</option><option value="m">Mixed20 降序</option><option value="x">验证 MSE 升序</option><option value="p2_mean_all">对称差升序</option><option value="cut_cross">接缝色差升序</option><option value="p105_tv">P105 TV升序</option><option value="tps_recent">训练速度降序</option><option value="params">参数量升序</option></select></div></div>'+
   '<div id="cmpChart"></div><div class="cmp-note">Loss 目标不同，不跨模型排名；七项没有统一总分。HSV 仅颜色自动诊断；速度取最近最多16步的实测耗时中位数倒数。不同协议/采样步数/CFG不可直接视为同条件。</div><div id="cmpTable"></div><section id="cmpSamples" class="tools"></section>';
  $('cmpScope').value=C.scope;$('cmpProtocol').value=C.protocol;$('cmpSort').value=C.sort;
  $('cmpSingle').onclick=C.toggle;$('cmpBack').onclick=()=>{C.leave();location.hash=''};
  $('cmpStep').onchange=e=>{C.step=+e.target.value;C.variant='ema';C.samplePage=0;C.render()};
  $('cmpVariant').onchange=e=>{C.variant=e.target.value;C.samplePage=0;C.render()};
  $('cmpReference').onchange=e=>{C.ref=e.target.value;C.samplePage=0;C.paintTable();C.loadReference()};
  $('cmpSearch').oninput=e=>{C.query=e.target.value;C.paintTable()};
  for(const [id,k] of [['cmpScope','scope'],['cmpProtocol','protocol'],['cmpSort','sort']])$(id).onchange=e=>{C[k]=e.target.value;C.paintTable()};
  C.paintTable();C.loadReference();
 };
 C.paintTable=()=>{
  if(!C.active||!$('cmpTable'))return;
  const sel=$('cmpStep'),refSel=$('cmpReference');if(sel&&document.activeElement!==sel){const a=stepsList();if(a.length!==sel.options.length){sel.innerHTML=a.map(s=>'<option value="'+s+'" '+(s===C.step?'selected':'')+'>'+s.toLocaleString()+' 步</option>').join('')}}
  if(refSel&&document.activeElement!==refSel){const a=candidates();if(a.length!==refSel.options.length){refSel.innerHTML=a.map(o=>'<option value="'+o.r.code+'" '+(o.r.code===C.ref?'selected':'')+'>'+esc(o.r.code+' · '+titleOf(o.r))+'</option>').join('')}}
  const exact=candidates(),all=visibleRows(),ref=reference(),known=exact.filter(o=>galleryIndex[o.n.key]).length;
  $('cmpSummary').innerHTML=stats([['精确已评节点',exact.length],['当前筛选',all.length],['已公开采样',known],['可见实际 Loss',exact.filter(o=>Number.isFinite(md(o.n).loss)).length]]);
  const oldChart=$('cmpChartRows')?.scrollTop||0,oldTable=$('cmpTableScroll')?.scrollTop||0;
  $('cmpChart').innerHTML=rankChart(all);$('cmpChartRows').scrollTop=oldChart;
  $('cmpMetric').onchange=e=>{C.chart=e.target.value;C.paintTable()};
  $('cmpTable').innerHTML='<div class="bar cmp-table-top"><h2>精确节点数据</h2><small>点“七项”查看全部原始数值与协议</small><button id="cmpExpandAll" class="chip">'+(all.length&&all.every(o=>C.expanded.has(o.n.key))?'收起全部七项':'展开全部七项')+'</button></div><div id="cmpTableScroll" class="cmp-scroll"><table><colgroup><col class="cmp-col-model"><col class="cmp-col-num"><col class="cmp-col-num"><col class="cmp-col-num"><col class="cmp-col-num"><col class="cmp-col-score"><col class="cmp-col-score"><col class="cmp-col-num"><col class="cmp-col-num"><col class="cmp-col-action"></colgroup><thead><tr><th>模型 · 具体改动</th><th>参数量</th><th>末步 Loss</th><th>验证 MSE</th><th>速度 步/s</th><th>P105 ↑</th><th>Mixed20 ↑</th><th>对称差</th><th>接缝色差</th><th>七项 / 采样</th></tr></thead><tbody>'+
   all.map(o=>{const {r,n}=o,m=md(n),isref=r.code===C.ref,par=field(o,'params'),isopen=C.expanded.has(n.key),flags=r.comparison_excluded?' · 已替代':r.inference_only?' · 仅采样':'';
    return '<tr class="cmp-data-row '+(isref?'cmp-ref':'')+'"><td><div class="cmp-model"><button class="link cmp-open-single" data-compare-open="'+esc(r.code)+'" data-compare-node="'+esc(n.key)+'">'+esc(r.code)+'</button><span class="cmp-change" title="'+esc(titleOf(r))+ '">'+esc(titleOf(r))+'</span></div><small class="cmp-flags">'+(isref?'参考':'')+esc(flags)+(r.comparison_excluded?' · 不进优选':'')+'</small></td><td>'+fmt(par/1e6,2)+'M</td><td title="训练目标不一定相同，不跨模型排名">'+fmt(m.loss,5)+'</td><td>'+fmt(field(o,'x'),5)+'</td><td>'+fmt(m.tps_recent,2)+'</td><td>'+mini(n.p,'p')+'</td><td>'+mini(n.m,'m')+'</td><td>'+fmt(field(o,'p2_mean_all'),4)+'</td><td>'+fmt(field(o,'cut_cross'),2)+'</td><td><div class="cmp-actions"><button class="chip" data-compare-expand="'+esc(n.key)+'" aria-expanded="'+isopen+'">'+(isopen?'收起':'七项')+'</button>'+(galleryIndex[n.key]?'<button class="chip" data-compare-ref="'+esc(r.code)+'">参考图</button>':'<span class="mut">未公开</span>')+'</div></td></tr>'+(isopen?'<tr class="cmp-expanded"><td colspan="10">'+metricDetail(o)+'</td></tr>':'')
   }).join('')+'</tbody></table></div>'+(all.length?'':'<p class="empty">没有该精确步骤、权重和筛选条件的真实评分。</p>');
  $('cmpTableScroll').scrollTop=oldTable;
  $('cmpExpandAll').onclick=()=>{const on=all.every(o=>C.expanded.has(o.n.key));for(const o of all)on?C.expanded.delete(o.n.key):C.expanded.add(o.n.key);C.paintTable()};
  for(const el of $('cmpTable').querySelectorAll('[data-compare-expand]'))el.onclick=()=>{const k=el.dataset.compareExpand;if(C.expanded.has(k))C.expanded.delete(k);else C.expanded.add(k);C.paintTable()};
  for(const el of $('cmpTable').querySelectorAll('[data-compare-ref]'))el.onclick=()=>{C.ref=el.dataset.compareRef;$('cmpReference').value=C.ref;C.paintTable();C.loadReference();$('cmpSamples').scrollIntoView({behavior:'smooth',block:'start'})};
  for(const el of $('cmpTable').querySelectorAll('[data-compare-open]'))el.onclick=()=>{const hash=[el.dataset.compareOpen,el.dataset.compareNode,C.suite].join('/');C.leave();if(location.hash==='#'+hash)route();else location.hash=hash};
 };
 C.loadReference=async()=>{
  const o=reference(),gen=++C.generation;C.refData=C.refImages=null;C.refAttempt={key:o?.n?.key,known:!!galleryIndex[o?.n?.key],at:Date.now(),loading:true};if(!o){C.refAttempt.loading=false;$('cmpSamples').innerHTML='<p class="note">参考模型没有该精确节点。</p>';return}
  $('cmpSamples').innerHTML='<h2>同提示词采样对照</h2><p class="note">读取参考节点 '+esc(o.r.code)+' · '+C.step+' 步…</p>';
  try{const {d,images}=await galleryFor(o.n);if(!C.active||C.generation!==gen)return;C.refAttempt.loading=false;C.refData=d;C.refImages=images;C.renderSamples()}
  catch(e){if(C.active&&C.generation===gen){C.refAttempt.loading=false;$('cmpSamples').innerHTML='<h2>同提示词采样对照</h2><p class="note">'+esc(o.r.code)+'：'+esc(e.message)+'。可选有公开采样的其他参考；不会拿不同步数或提示词替代。</p><button id="cmpRefRetry">重试读取真实采样</button>';$('cmpRefRetry').onclick=C.loadReference}}
 };
 C.renderSamples=()=>{
  if(!C.refData||!$('cmpSamples'))return;
  $('cmpSamples').innerHTML='<div class="bar"><h2>同提示词采样对照</h2><small>参考 '+esc(C.ref)+' · '+C.step+' / '+esc(weight(C.variant))+'</small></div><p class="sub">点击任一参考样图，打开全部模型的连续对照墙，查看同 suite / prompt ID / 完整提示词 / 已知臂型和种子的生成结果。未记载的字段明确标注；不匹配不会展示替代图。</p><nav class="tabs">'+Object.entries(sets).map(([k,v])=>'<button class="'+(C.suite===k?'on':'')+'" data-cmp-suite="'+k+'">'+esc(v)+'</button>').join('')+'</nav><div class="bar"><input id="cmpSampleQuery" aria-label="搜索采样提示词" placeholder="搜索采样提示词或编号" value="'+esc(C.sampleQuery)+'"><nav>'+['card','skin','raw'].map((v,i)=>'<button class="'+(C.view===v?'on':'')+'" data-cmp-view="'+v+'">'+['3D 正背面','UV皮肤','原始输出'][i]+'</button>').join('')+'</nav></div><div id="cmpCards" class="grid"></div><div class="bar tabs" id="cmpSamplePages"></div>';
  for(const b of $('cmpSamples').querySelectorAll('[data-cmp-suite]'))b.onclick=()=>{C.suite=b.dataset.cmpSuite;C.samplePage=0;C.renderSamples()};
  for(const b of $('cmpSamples').querySelectorAll('[data-cmp-view]'))b.onclick=()=>{C.view=b.dataset.cmpView;C.renderSamples()};
  $('cmpSampleQuery').oninput=e=>{C.sampleQuery=e.target.value;C.samplePage=0;C.paintSamples()};C.paintSamples()
 };
 C.paintSamples=()=>{
  closeImages();
  const q=C.sampleQuery.toLowerCase().trim(),a=C.refData.sets[C.suite].map((x,i)=>({x,i})).filter(({x})=>[x.id,x.prompt,x.label].join(' ').toLowerCase().includes(q)),pages=Math.max(1,Math.ceil(a.length/12));C.samplePage=Math.min(C.samplePage,pages-1);
  $('cmpCards').innerHTML=a.slice(C.samplePage*12,C.samplePage*12+12).map(({x,i})=>'<article class="card"><div class="cmp-sample-click" role="button" tabindex="0" data-cmp-index="'+i+'">'+preview(x,C.refImages,C.view)+'</div><div class="copy"><b>'+esc(x.id)+'</b><small>'+esc([x.arm,Number.isFinite(x.seed)?'种子 '+x.seed:'种子未记录'].filter(Boolean).join(' · '))+'</small><p>'+esc(x.prompt)+'</p><button data-cmp-index="'+i+'">跨模型比较 ↗</button></div></article>').join('')||'<p class="empty">没有匹配提示词</p>';
  for(const el of $('cmpCards').querySelectorAll('[data-cmp-index]')){el.onclick=e=>{if(e.target.closest('a'))return;C.openSample(+el.dataset.cmpIndex)};el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();C.openSample(+el.dataset.cmpIndex)}}}
  $('cmpSamplePages').innerHTML='<button id="cmpPrevSample" '+(C.samplePage===0?'disabled':'')+'>← 上一页</button><small>'+(C.samplePage+1)+' / '+pages+' · '+a.length+' 张</small><button id="cmpNextSample" '+(C.samplePage===pages-1?'disabled':'')+'>下一页 →</button>';
  $('cmpPrevSample').onclick=()=>{C.samplePage--;C.paintSamples()};$('cmpNextSample').onclick=()=>{C.samplePage++;C.paintSamples()};
 };
 function arm(x){const v=String(x??'').trim().toLowerCase();if(['0','slim','alex','细臂','细手臂'].includes(v))return 'slim';if(['1','wide','steve','宽臂','粗臂','宽手臂'].includes(v))return 'wide';return v}
 function match(ref,arr){const x=arr?.find(t=>t.id===ref.id);if(!x)return {reason:'缺少相同原始 prompt ID'};if(x.prompt!==ref.prompt)return {reason:'相同 ID，但提示词文字不同'};if(arm(ref.arm)&&arm(x.arm)&&arm(ref.arm)!==arm(x.arm))return {reason:'臂型不同'};if(Number.isFinite(ref.seed)&&Number.isFinite(x.seed)&&ref.seed!==x.seed)return {reason:'随机种子不同'};
  return {x,note:[arm(ref.arm)&&arm(x.arm)?'同臂型':'臂型未完整记录',Number.isFinite(ref.seed)&&Number.isFinite(x.seed)?'同种子':'种子未完整记录'].join(' · ')};
 }
 C.openSample=i=>{
  const ref=C.refData?.sets?.[C.suite]?.[i];if(!ref)return;
  C.selected=ref;C.imagePage=0;C.renderModal()
 };
 const wallKey=(o,ref)=>o.n.key+'|'+C.suite+'|'+ref.id+'|'+ref.prompt+'|'+arm(ref.arm)+'|'+String(ref.seed??'');
 function stopWall(){
  C.modalGeneration++;C.wallObserver?.disconnect();C.wallObserver=null;C.wallQueue.clear();
  for(const u of C.modalUrls)URL.revokeObjectURL(u);C.modalUrls.clear();
 }
 function cacheWall(key,data){
  if(C.wallCache.has(key))return;
  const bytes=Object.values(data.images||{}).reduce((a,x)=>a+(typeof x==='string'?x.length:0),0);
  C.wallCache.set(key,{...data,bytes});C.wallBytes+=bytes;
  while(C.wallCache.size>240||C.wallBytes>32*2**20){const oldest=C.wallCache.keys().next().value,v=C.wallCache.get(oldest);C.wallBytes-=v.bytes;C.wallCache.delete(oldest)}
 }
 const wallRecord=(o,ref)=>C.wallCache.get(wallKey(o,ref));
 const wallMedia=(el,o,data)=>{
  const media=el.querySelector('.cmp-wall-media'),status=el.querySelector('.cmp-wall-status');
  if(!data.x){el.dataset.state=data.kind||'missing';status.textContent=data.reason;status.title=data.reason;media.innerHTML='<div class="cmp-wall-placeholder">'+esc(data.kind==='mismatch'?'不匹配':'无图')+'</div>';return}
  const x=data.x,raw=data.images[x[C.view]];
  if(typeof raw!=='string'){el.dataset.state='missing';status.textContent='当前视图未归档';media.innerHTML='<div class="cmp-wall-placeholder">此视图无图</div>';return}
  if(el._wallUrl){URL.revokeObjectURL(el._wallUrl);C.modalUrls.delete(el._wallUrl)}
  const u=blobURL(data.images,x[C.view],true);el._wallUrl=u;let style='';
  if(C.view==='card'&&x.crop){const c=x.crop;style='width:'+100*c[0]/c[3]+'%;left:'+(-100*c[1]/c[3])+'%;top:'+(-100*c[2]/(c[3]*.75))+'%'}
  el.dataset.state='ready';status.textContent=data.note+(Number.isFinite(x.score)?' · '+fmt(x.score,2):'');status.title='同原ID/全文提示词 · '+data.note+' · '+data.protocol;
  media.innerHTML='<button type="button" class="preview '+(C.view==='card'?'':'flat')+'" aria-label="放大 '+esc(o.r.code)+'"><img loading="lazy" decoding="async" alt="'+esc(o.r.code+' · '+x.id)+'" style="'+style+'" src="'+u+'"></button>';
  media.querySelector('button').onclick=()=>C.zoomWall(o,data);
 };
 function updateWallCount(){
  if(!$('cmpWallCount'))return;
  const cards=[...document.querySelectorAll('#cmpModalCards article')],n=k=>cards.filter(x=>x.dataset.state===k).length;
  $('cmpWallCount').textContent=cards.length+' 个节点 · '+n('ready')+' 已匹配 · '+n('missing')+' 无公开图 · '+n('mismatch')+' 不匹配 · '+n('error')+' 读取失败 · '+(n('pending')+n('loading'))+' 待加载';
 }
 function pumpWall(){
  if(!C.active||!$('modal').open||!$('cmpModalCards'))return;
  // Limit concurrent RELEASE assets, discard every non-selected sample immediately.
  while(C.wallActive<4&&C.wallQueue.size){
   const [el,task]=C.wallQueue.entries().next().value;C.wallQueue.delete(el);
   if(!el.isConnected||task.token!==C.modalGeneration||el.dataset.state!=='pending')continue;
   const {o,ref,token}=task;const cached=wallRecord(o,ref);
   if(cached){wallMedia(el,o,cached);updateWallCount();continue}
   el.dataset.state='loading';el.querySelector('.cmp-wall-status').textContent='读取真实节点…';C.wallActive++;
   (async()=>{try{
     const {d,images}=o.r.code===C.ref&&C.refData?.key===o.n.key?{d:C.refData,images:C.refImages}:await galleryFor(o.n);
     const a=match(ref,d.sets[task.suite]);let data;
     if(!a.x)data={kind:'mismatch',reason:a.reason+' · 无替代图'};
     else {const x=a.x,selected={};for(const v of ['card','skin','raw'])if(typeof images[x[v]]==='string')selected[x[v]]=images[x[v]];
      data={x,images:selected,note:a.note,protocol:task.protocol}}
     if(token===C.modalGeneration&&el.isConnected){cacheWall(wallKey(o,ref),data);wallMedia(el,o,data)}
    }catch(e){if(token===C.modalGeneration&&el.isConnected){el.dataset.state='error';el.querySelector('.cmp-wall-status').textContent=e.message;el.querySelector('.cmp-wall-media').innerHTML='<button class="chip cmp-retry">重试</button>';el.querySelector('.cmp-retry').onclick=()=>{el.dataset.state='pending';C.wallQueue.set(el,task);pumpWall()}}}
    finally{C.wallActive--;if(token===C.modalGeneration)updateWallCount();pumpWall()}
   })()
  }
 }
 C.zoomWall=(o,data)=>{
  const box=$('cmpZoom');if(!box)return;
  box.hidden=false;box.innerHTML='<div class="cmp-zoom-box"><div class="bar"><h2>'+identity(o)+'</h2><button id="cmpZoomClose">关闭放大 ×</button></div><p>'+esc(C.selected.prompt)+'</p><small>'+esc(data.note+' · '+data.protocol)+'</small>'+preview(data.x,data.images,C.view,true)+'</div>';
  $('cmpZoomClose').onclick=()=>{box.hidden=true;box.innerHTML=''};
  box.onclick=e=>{if(e.target===box){box.hidden=true;box.innerHTML=''}};
 };
 C.renderModal=()=>{
  if(!C.selected)return;stopWall();
  const token=C.modalGeneration,ref=C.selected,base=reference(),rows=visibleRows(),box=$('modal');
  const refRow=base&&rows.find(o=>o.r.code===base.r.code);if(refRow){rows.splice(rows.indexOf(refRow),1);rows.unshift(refRow)}
  box.classList.add('cmp-modal');box.innerHTML='<div class="cmp-wall-head"><div class="bar"><h2>同提示词 · '+esc(ref.id)+'</h2><div class="row"><small>'+esc(sets[C.suite])+' · '+C.step+' 步 · '+esc(weight(C.variant))+' · 参考 '+esc(C.ref)+'</small><button id="cmpClose">关闭 ×</button></div></div><p class="cmp-wall-prompt" title="'+esc(ref.prompt)+'">'+esc(ref.prompt)+'</p><div class="bar cmp-wall-controls"><div class="row"><button id="cmpCopyPrompt">复制提示词</button><nav>'+['card','skin','raw'].map((v,i)=>'<button class="'+(C.view===v?'on':'')+'" data-cmp-modal-view="'+v+'">'+['3D 正背面','UV皮肤','原始输出'][i]+'</button>').join('')+'</nav></div><div class="row"><label><input type="checkbox" id="cmpHideMissing"> 隐藏已知无图/不匹配</label><select id="cmpWallDensity" aria-label="图墙密度"><option value="compact">紧凑 · 多图</option><option value="normal">标准</option><option value="large">放大</option></select></div></div><div class="bar"><small id="cmpWallCount"></small><small>连续滚动渐进加载 · 点击图片放大 · 种子/臂型未知明确标注</small></div></div><div class="cmp-wall-scroll" id="cmpWallScroll"><div id="cmpModalCards" class="cmp-wall-grid '+C.wallDensity+'">'+rows.map((o,i)=>{const protocol=base?strictProtocol(o,base):'',known=validKey(o.n.key)&&galleryIndex[o.n.key],bad=protocol==='协议不同'||protocol==='采样步数不同'||protocol==='CFG不同';return '<article class="cmp-wall-card '+(o.r.code===C.ref?'cmp-wall-ref':'')+'" data-wall-i="'+i+'" data-state="'+(known?'pending':'missing')+'" title="'+esc(o.r.code+' · '+titleOf(o.r)+' · '+protocol)+'"><div class="cmp-wall-title"><b>'+esc(o.r.code)+(o.r.code===C.ref?' · 参考':'')+'</b><span>'+esc(titleOf(o.r))+'</span></div><div class="cmp-wall-media"><div class="cmp-wall-placeholder">'+(known?'滚动加载':'无公开采样')+'</div></div><div class="cmp-wall-protocol '+(bad?'different':'')+'" title="'+esc(protocol)+'">'+esc(bad?protocol:protocol==='同协议、同已知采样配置'?'同已知配置':'配置未全记录')+'</div><div class="cmp-wall-status" title="'+(known?'等待按需读取':'无可匹配公开采样')+'">'+(known?'等待加载':'无公开采样')+'</div></article>'}).join('')+'</div></div><div id="cmpZoom" class="cmp-zoom" hidden></div>';
  if(!box.open)box.showModal();
  $('cmpClose').onclick=()=>box.close();$('cmpCopyPrompt').onclick=async e=>{try{await navigator.clipboard.writeText(ref.prompt);e.target.textContent='已复制'}catch{e.target.textContent='选择文字复制'}};
  $('cmpWallDensity').value=C.wallDensity;$('cmpWallDensity').onchange=e=>{C.wallDensity=e.target.value;$('cmpModalCards').className='cmp-wall-grid '+C.wallDensity};
  $('cmpHideMissing').onchange=e=>$('cmpModalCards').classList.toggle('cmp-hide-missing',e.target.checked);
  for(const btn of box.querySelectorAll('[data-cmp-modal-view]'))btn.onclick=()=>{C.view=btn.dataset.cmpModalView;for(const b of box.querySelectorAll('[data-cmp-modal-view]'))b.classList.toggle('on',b===btn);
    for(const el of $('cmpModalCards').querySelectorAll('article[data-state="ready"],article[data-state="missing"]')){const o=rows[+el.dataset.wallI],data=wallRecord(o,ref);if(data)wallMedia(el,o,data)}updateWallCount()};
  const observer=new IntersectionObserver(entries=>{for(const e of entries){const el=e.target;if(e.isIntersecting&&el.dataset.state==='pending'){
    const o=rows[+el.dataset.wallI],cached=wallRecord(o,ref);if(cached)wallMedia(el,o,cached);else C.wallQueue.set(el,{o,ref,token,suite:C.suite,protocol:base?strictProtocol(o,base):''});
   }else if(!e.isIntersecting&&el.dataset.state==='pending')C.wallQueue.delete(el)}
   updateWallCount();pumpWall()
  },{root:$('cmpWallScroll'),rootMargin:'60px 0px',threshold:0.01});
  C.wallObserver=observer;
  for(const el of $('cmpModalCards').querySelectorAll('article')){const data=wallRecord(rows[+el.dataset.wallI],ref);if(data)wallMedia(el,rows[+el.dataset.wallI],data);else if(el.dataset.state==='pending')observer.observe(el)}
  updateWallCount();
 };
 $('modal').addEventListener('close',()=>{if(!$('modal').classList.contains('cmp-modal'))return;stopWall();$('modal').classList.remove('cmp-modal');if(C.active&&C.refData)C.paintSamples()});
 C.onGalleryUpdate=()=>{if(!C.active||$('modal').open)return;C.paintTable();const o=reference();if(o&&galleryIndex[o.n.key]&&!C.refData&&!C.refAttempt?.loading&&(!C.refAttempt?.known||Date.now()-C.refAttempt.at>60000))C.loadReference()};
 $('modal').addEventListener('cancel',e=>{if($('cmpZoom')&&!$('cmpZoom').hidden){e.preventDefault();$('cmpZoom').hidden=true;$('cmpZoom').innerHTML=''}});
 C.match=match;C.strictProtocol=strictProtocol;window.flashCompare=C;
})();
