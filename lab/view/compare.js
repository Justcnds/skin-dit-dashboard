/* Exact-node compare, isolated from the original single-model route. */
(() => {
 'use strict';
 const C={active:false,step:0,variant:'ema',ref:'',sort:'p',query:'',scope:'all',protocol:'all',suite:'mixed',view:'card',samplePage:0,imagePage:0,sampleQuery:'',generation:0,modalGeneration:0,refData:null,refImages:null,metric:{},pending:new Map(),urls:new Set(),modalUrls:new Set(),pageSize:4,selected:null};
 const validKey=k=>/^A-FL\d{2,3}(?:-R1)?_\d{6}_(ema|ema_mid|phema_075|phema_085)$/.test(k);
 const fetchJson=async u=>{try{const r=await fetch(u,{cache:'no-store',signal:AbortSignal.timeout(12000)});return r.ok?await r.json():null}catch{return null}};
 C.ingest=j=>{if(j?.schema!==1||!j.nodes)return;for(const [k,v] of Object.entries(j.nodes))if(validKey(k)&&v&&Number.isFinite(v.p)&&Number.isFinite(v.m))C.metric[k]=v};
 C.update=async revision=>{const j=await fetchJson(revision?'https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/'+revision+'/unified/compare-data.json':'https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/compare-data.json?t='+Math.floor(Date.now()/60000));C.ingest(j);if(C.active&&!$('modal').open)C.paintTable()};
 fetchJson('view/compare-data.json?v=202612310825').then(j=>{C.ingest(j);if(C.active)C.paintTable()});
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
 const field=(o,k)=>k==='p'||k==='m'?o.n[k]:k==='params'?md(o.n).params??o.r.parameters:k==='x'?md(o.n).validation_x0??o.n.x:md(o.n)[k];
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
 C.leave=()=>{C.active=false;C.generation++;C.modalGeneration++;C.refData=C.refImages=null;closeImages();$('modal').classList.remove('cmp-modal')};
 C.render=()=>{
  if(!C.active||!run)return;
  const all=candidates();if(!all.some(o=>o.r.code===C.ref))C.ref=all.find(o=>galleryIndex[o.n.key])?.r.code||all[0]?.r.code||run.code;
  const variants=[...new Set(db.runs.flatMap(r=>r.nodes.filter(n=>n.step===C.step).map(n=>n.variant)))];
  $('app').innerHTML='<div class="bar"><button id="cmpBack">← 全部实验</button><span>'+esc(run.code)+'</span><div class="row"><button id="cmpSingle">单模型</button><button class="on">横向对比</button></div></div>'+
   '<div class="tools"><h1>同一步数 · 横向对比</h1><p>只显示确有该精确评测节点及所选权重的模型。无节点不取最近步数，历史不同执行分支独立展示。</p></div>'+
   '<section class="panel cmp-controls"><div><small>评测步数</small><select id="cmpStep" aria-label="对比步数">'+stepsList().map(s=>'<option value="'+s+'" '+(s===C.step?'selected':'')+'>'+s.toLocaleString()+' 步</option>').join('')+'</select></div>'+
   '<div><small>评测权重</small><select id="cmpVariant" aria-label="对比权重">'+[...new Set(['ema',...variants,C.variant])].map(v=>'<option value="'+esc(v)+'" '+(v===C.variant?'selected':'')+'>'+esc(weight(v))+'</option>').join('')+'</select></div>'+
   '<div><small>参考模型</small><select id="cmpReference" aria-label="参考模型">'+all.map(o=>'<option value="'+o.r.code+'" '+(o.r.code===C.ref?'selected':'')+'>'+esc(o.r.code)+'</option>').join('')+'</select></div></section>'+
   '<div id="cmpSummary"></div><div class="bar tools"><input id="cmpSearch" placeholder="搜索模型、实验或分类" aria-label="搜索对比模型" value="'+esc(C.query)+'"><div class="row"><select id="cmpScope" aria-label="范围"><option value="all">全部精确节点</option><option value="trained">仅正式训练（不含历史/仅采样）</option><option value="gallery">已有公开采样</option></select><select id="cmpProtocol" aria-label="协议筛选"><option value="all">全部协议（显示差异）</option><option value="ref">与参考已知协议配置相同</option></select><select id="cmpSort" aria-label="对比排序"><option value="p">P105 降序</option><option value="m">Mixed20 降序</option><option value="x">验证 MSE 升序</option><option value="p2_mean_all">对称差升序</option><option value="cut_cross">接缝色差升序</option><option value="p105_tv">P105 TV升序</option><option value="tps_recent">训练速度降序</option><option value="params">参数量升序</option></select></div></div>'+
   '<div class="note">训练 Loss 是各实验原始目标的实际末步记录，定义/权重可能不同，不做跨模型 Loss 排名。七项没有统一总分；HSV 是颜色自动诊断，非人工语义准确率。速度为该节点前最多16个真实训练步耗时中位数的倒数；不是推理/评分速度。不同协议、采样步数或CFG不可直接视为控制变量。</div><div id="cmpTable"></div><section id="cmpSamples" class="tools"></section>';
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
  if(refSel&&document.activeElement!==refSel){const a=candidates();if(a.length!==refSel.options.length){refSel.innerHTML=a.map(o=>'<option value="'+o.r.code+'" '+(o.r.code===C.ref?'selected':'')+'>'+esc(o.r.code)+'</option>').join('')}}
  const exact=candidates(),all=visibleRows(),ref=reference(),known=exact.filter(o=>galleryIndex[o.n.key]).length;
  $('cmpSummary').innerHTML=stats([['精确已评节点',exact.length],['当前筛选',all.length],['已公开采样',known],['可见实际 Loss',exact.filter(o=>Number.isFinite(md(o.n).loss)).length]]);
  const metricCell=(m,k,p=3)=>fmt(m[k],p), join=(m,keys,p=3)=>keys.map(k=>metricCell(m,k,p)).join(' / ');
  $('cmpTable').innerHTML='<div class="scroll cmp-scroll"><table><thead><tr><th>模型 / 参考</th><th>参数量</th><th>训练末步 Loss<br><small>目标不同，不排名</small></th><th>验证 x0 / MSE</th><th>P105 ↑</th><th>Mixed20 ↑</th><th>① 对称<br><small>差 / 严重%</small></th><th>② 3D接缝<br><small>跨面 / 超出</small></th><th>③ 局部切换<br><small>背/臂/眼/发/腰</small></th><th>④ P105美学<br><small>≥7 / ≥8</small></th><th>⑤ 像素洁净<br><small>TV / 黑 / 白 / 饱和%</small></th><th>⑥ Mixed20<br><small>TV / 黑 / 白 / 饱和%</small></th><th>⑦ 语义诊断<br><small>HSV%（非人工）</small></th><th>纯训练 步/秒</th><th>协议 / 配置</th><th>采样</th></tr></thead><tbody>'+
  all.map(o=>{const {r,n}=o,m=md(n),g=sampleConfig(o),isref=r.code===C.ref,par=field(o,'params'),same=ref?strictProtocol(o,ref):'';
    return '<tr class="'+(isref?'cmp-ref':'')+'"><td><button class="link cmp-open-single" data-compare-open="'+esc(r.code)+'" data-compare-node="'+esc(n.key)+'">'+esc(r.code)+'</button>'+(isref?'<span class="tag live">参考</span>':'')+'<small>'+esc(r.comparison_excluded?'已替代的历史分支 · 不进优选':r.inference_only?'仅采样 · 非新增训练':r.category||r.title||'独立训练')+'</small></td><td>'+fmt(par/1e6,2)+' M</td><td>'+fmt(m.loss,5)+(Number.isFinite(m.loss_x0)?'<small>x0 '+fmt(m.loss_x0,5)+'</small>':'')+'</td><td>'+fmt(field(o,'x'),5)+'</td><td class="mint">'+fmt(n.p)+'</td><td class="blue">'+fmt(n.m)+'</td><td>'+fmt(m.p2_mean_all??n.sym,4)+' / '+fmt(m.p2_severe_rate_pct,2)+'</td><td>'+fmt(m.cut_cross??n.cut,2)+' / '+fmt(m.cut_excess,2)+'</td><td title="背、发、腰是L2响应；手臂/眼睛为余弦响应，不等于语义命中">'+join(m,['sw_pos_back_l2','sw_arm_flip_cos','sw_eye_flip_cos','sw_hair_head_l2','sw_belt_torso_l2'])+'</td><td>'+join(m,['aesthetic_ge7','aesthetic_ge8'],2)+'</td><td>'+join(m,['p105_tv','p105_blk_pct','p105_wht_pct','p105_high_sat_pct'],4)+'</td><td>'+join(m,['mixed_tv','mixed_blk_pct','mixed_wht_pct','mixed_high_sat_pct'],4)+'</td><td>'+fmt(m.pa_overall_pct??n.hsv,2)+'<small>人工：未见分数</small></td><td>'+fmt(m.tps_recent,2)+'</td><td title="'+esc(g.protocol)+'">'+esc(g.protocol==='legacy'?'历史口径':g.protocol==='mc-skin-eval-benchmark-7cat-40m'?'7类 · 40m':g.protocol)+'<small>'+esc((g.steps??'—')+'步 · P40 '+(g.p40??'—')+' · CFG '+(g.cfg??'—'))+'</small><small>'+esc(same)+'</small></td><td>'+ (galleryIndex[n.key]?'<button class="chip" data-compare-ref="'+esc(r.code)+'">设为采样参考</button>':'未公开')+'</td></tr>'
  }).join('')+'</tbody></table></div>'+(all.length?'':'<p class="empty">没有该精确步骤、权重和筛选条件的真实评分。</p>');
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
  $('cmpSamples').innerHTML='<div class="bar"><h2>同提示词采样对照</h2><small>参考 '+esc(C.ref)+' · '+C.step+' / '+esc(weight(C.variant))+'</small></div><p class="sub">点击任一参考样图，分页查看各模型同 suite / prompt ID / 完整提示词 / 已知臂型和种子的生成结果。未记载的字段明确标注；不匹配不会展示替代图。</p><nav class="tabs">'+Object.entries(sets).map(([k,v])=>'<button class="'+(C.suite===k?'on':'')+'" data-cmp-suite="'+k+'">'+esc(v)+'</button>').join('')+'</nav><div class="bar"><input id="cmpSampleQuery" aria-label="搜索采样提示词" placeholder="搜索采样提示词或编号" value="'+esc(C.sampleQuery)+'"><nav>'+['card','skin','raw'].map((v,i)=>'<button class="'+(C.view===v?'on':'')+'" data-cmp-view="'+v+'">'+['3D 正背面','UV皮肤','原始输出'][i]+'</button>').join('')+'</nav></div><div id="cmpCards" class="grid"></div><div class="bar tabs" id="cmpSamplePages"></div>';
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
 C.renderModal=async()=>{
  if(!C.selected)return;closeModalImages();const token=++C.modalGeneration,ref=C.selected,base=reference(),models=visibleRows(),pages=Math.max(1,Math.ceil(models.length/C.pageSize)),box=$('modal');C.imagePage=Math.max(0,Math.min(C.imagePage,pages-1));
  const rows=models.slice(C.imagePage*C.pageSize,C.imagePage*C.pageSize+C.pageSize);
  box.classList.add('cmp-modal');box.innerHTML='<div class="bar"><h2>同提示词 · '+esc(ref.id)+'</h2><button id="cmpClose">关闭 ×</button></div><div class="cmp-modal-head"><small>'+esc(sets[C.suite])+' · '+C.step+' 步 · '+esc(weight(C.variant))+' · '+esc(C.ref)+'</small><p>'+esc(ref.prompt)+'</p><div class="bar"><button id="cmpCopyPrompt">复制提示词</button><nav>'+['card','skin','raw'].map((v,i)=>'<button class="'+(C.view===v?'on':'')+'" data-cmp-modal-view="'+v+'">'+['3D 正背面','UV皮肤','原始输出'][i]+'</button>').join('')+'</nav></div><p class="sub">此页只读取 '+rows.length+' 个节点；每页 '+C.pageSize+' 个，按当前模型筛选和排序。不同提示词、已知臂型或种子不匹配只显示原因。</p></div><div id="cmpModalCards" class="grid cmp-modal-grid">'+rows.map((o,i)=>'<article class="card"><div class="copy"><b>'+esc(o.r.code)+'</b><small>'+esc(base?strictProtocol(o,base):'')+'</small><p id="cmpCardStatus'+i+'">等待按需读取…</p><div id="cmpCardMedia'+i+'"></div></div></article>').join('')+'</div><div class="bar cmp-pager"><button id="cmpModalPrev" '+(C.imagePage===0?'disabled':'')+'>← 上一页</button><span>'+(C.imagePage+1)+' / '+pages+' · '+models.length+' 个精确节点</span><button id="cmpModalNext" '+(C.imagePage===pages-1?'disabled':'')+'>下一页 →</button></div>';
  if(!box.open)box.showModal();
  $('cmpClose').onclick=()=>box.close();$('cmpCopyPrompt').onclick=async e=>{try{await navigator.clipboard.writeText(ref.prompt);e.target.textContent='已复制'}catch{e.target.textContent='选择文字复制'}};
  $('cmpModalPrev').onclick=()=>{C.imagePage--;C.renderModal()};$('cmpModalNext').onclick=()=>{C.imagePage++;C.renderModal()};
  for(const el of box.querySelectorAll('[data-cmp-modal-view]'))el.onclick=()=>{C.view=el.dataset.cmpModalView;C.renderModal()};
  // Sequential downloads, not one bulk request per model; decoded PNGs limited to a single page.
  for(let i=0;i<rows.length;i++){
   if(C.modalGeneration!==token||!box.open)return;
   const o=rows[i],status=$('cmpCardStatus'+i),media=$('cmpCardMedia'+i);status.textContent='读取该模型真实评测样本…';
   try{
    const {d,images}=o.r.code===C.ref&&C.refData?.key===o.n.key?{d:C.refData,images:C.refImages}:await galleryFor(o.n);
    if(C.modalGeneration!==token||!box.open)return;
    const a=match(ref,d.sets[C.suite]);if(!a.x){status.textContent=a.reason+' · 不展示替代图片';continue}
    status.textContent='同提示词 / 同原始ID · '+a.note;media.innerHTML=preview(a.x,images,C.view,true)+(Number.isFinite(a.x.score)?'<small>该图片美学分 '+fmt(a.x.score)+'</small>':'');
   }catch(e){if(C.modalGeneration!==token||!box.open)return;status.textContent=e.message+' · 未展示图片'}
  }
 };
 $('modal').addEventListener('close',()=>{if(!$('modal').classList.contains('cmp-modal'))return;C.modalGeneration++;closeModalImages();$('modal').classList.remove('cmp-modal');if(C.active&&C.refData)C.paintSamples()});
 C.onGalleryUpdate=()=>{if(!C.active||$('modal').open)return;C.paintTable();const o=reference();if(o&&galleryIndex[o.n.key]&&!C.refData&&!C.refAttempt?.loading&&(!C.refAttempt?.known||Date.now()-C.refAttempt.at>60000))C.loadReference()};
 C.match=match;C.strictProtocol=strictProtocol;window.flashCompare=C;
})();
