'use strict';
window.flashReady=true;window.flashStepsV2=true;
const $=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const fmt=(n,p=3)=>Number.isFinite(n)?n.toFixed(p):'—', best=(r,k)=>{const a=r.nodes.map(n=>n[k]).filter(Number.isFinite);return a.length?Math.max(...a):null};
const weight=v=>({ema:'EMA',ema_mid:'EMA Mid',phema_075:'PhEMA .075',phema_085:'PhEMA .085'}[v]||v);
let db,run,chosen,detail,tab='mixed',revealed='',view='card',page='list',query='',order='id',filter='all',focusKey='',scrollY0=0,sampleQuery='',modalIndex=0;
const sets={mixed:'Mixed20',p105:'P105',pa:'PA-12',cfg1:'P40 · CFG 1.0',cfg25:'P40 · CFG 2.5'};
const isActive=r=>!!(r&&r.active===true&&Number.isFinite(r.active_at)&&Date.now()/1000-r.active_at<180&&Date.now()/1000-r.active_at>=-60&&['训练中','评测中'].includes(r.status));
const shownState=r=>!isActive(r)&&['训练中','评测中'].includes(r.status)?(r.status==='评测中'?'评测快照':'训练快照'):r.status;
const label=r=>`<span class="tag ${isActive(r)||r.status==='完成'?'live':r.status==='待重试'?'hot':''}">${esc(shownState(r))}</span>`;
const btn=(text,act,sel=false)=>`<button data-act="${act}" class="${sel?'on ':''}chip">${esc(text)}</button>`;
function link(r,t){return `<a href="#${r.code}">${esc(t)}</a>`}
function loadJS(path){const s=document.createElement('script');s.src=path;s.onload=()=>s.remove();s.onerror=()=>{s.remove();$('stamp').textContent='数据未更新，请检查本地看板服务'};document.head.append(s)}
function telemetry(r){
 const d=window.scaleData||{},t=d.by?.[r.code]||{},parts=[];
 if(d.probe===r.code && d.phase==='capacity_probe')parts.push('正在逐档短测 '+d.probe+'，每档 8 步');
 if(d.active===r.code && d.phase==='disk_wait')parts.push('等待磁盘空间，需 '+fmt(d.need/2**30,1)+' GiB');
 if(r.status==='评测中'&&r.verified_steps)parts.push('训练已完成并校验'+(r.scoring_step?'，正在评测第 '+r.scoring_step.toLocaleString()+' 步的 '+weight(r.scoring_variant)+' 权重':'，正在汇总评分'));
 if(t.tps)parts.push('纯训练 '+fmt(t.tps,2)+' 步/秒','含启动与保存 '+fmt(t.wall,2)+' 步/秒');
 if(t.live)parts.push('当前 '+fmt(t.live,2)+' 步/秒');
 if(t.loss!=null)parts.push('损失 '+fmt(t.loss,4));
 if(t.queued_weights)parts.push('G 权重确认 '+t.verified_weights+'/'+t.queued_weights+' · 评测归档 '+t.verified_eval_nodes+'/'+t.queued_eval_nodes+(t.mounted_pending?' · '+t.mounted_pending+' 件等待服务器校验':''));
 if(t.peak)parts.push('峰值预留 '+fmt(t.peak,0)+' MiB');
 if(t.short)parts.push('8 步短测 '+fmt(t.short,1)+' 步/秒，峰值预留 '+fmt(t.mib,0)+' MiB · '+(r.device||'RTX 4060'));
 if(t.fit===false)parts.push(t.oom?'短测显存不足':'短测未通过，请核对日志');
 return parts.length?'<p class="sub">'+esc(parts.join('　·　'))+'</p>':''
}
function capacityOverview(data){
 const all=data.runs.filter(x=>x.base==='scale10k'),d=window.scaleData||{};
 if(!all.length)return '';
 const cells=all.map(r=>{
   const t=d.by?.[r.code]||{},mid=r.nodes.find(x=>x.step===5000&&x.variant==='ema'),end=r.nodes.find(x=>x.step===10000&&x.variant==='ema');
   let state=t.fit===false?(t.oom?'显存不足':'未通过'):t.short?fmt(t.short,2):'—';
   return `<tr><td>${link(r,r.code)}</td><td>${fmt(r.parameters/1e6,2)} M</td><td>${esc(r.status)}</td><td>${state}</td><td>${fmt(t.mib,0)}</td><td>${fmt(t.tps||t.live,2)}</td><td>${fmt(t.wall,2)}</td><td>${fmt(mid?.p)} → ${fmt(end?.p)}</td><td>${fmt(mid?.m)} → ${fmt(end?.m)}</td></tr>`
 }).join('');
 return `<h2>参数量实测</h2><p class="sub">短测 8 步，速度取后 6 步耗时中位数的倒数。显存为 PyTorch 迭代峰值预留。训练中显示最近速度，完成后显示全程均速。两列评分均取普通 EMA 的 5000 → 10000 步。</p><div class="scroll"><table><thead><tr><th>实验</th><th>参数量</th><th>状态</th><th>短测 步/秒</th><th>短测 MiB</th><th>纯训练 步/秒</th><th>含保存 步/秒</th><th>P105</th><th>Mixed20</th></tr></thead><tbody>${cells}</tbody></table></div>`
}
function receive(data){
 db=data;$('stamp').textContent=db.stamp;
 let code=location.hash.slice(1).split('/')[0],next=db.runs.find(r=>r.code===code);
 if(window.flashCompare?.active&&next){run=next;if(!$('modal').open)window.flashCompare.paintTable();return}
 if(!run&&!next){if(!$('rows'))home();else updateHome();return}
 if(run&&next&&run.code===next.code&&run.nodes.length===next.nodes.length&&next.status===run.status){
 run=next;if($('measure'))$('measure').innerHTML=telemetry(run);if($('trainProgress'))$('trainProgress').value=run.steps;if($('runStep'))$('runStep').textContent=steps(run);return}
 route()
}
const steps=r=>r.inference_only?'复用 '+(r.source_code||'FL16')+' · 5,000':r.steps.toLocaleString()+' / '+(r.status==='历史'?r.steps.toLocaleString():(r.target_steps||5000).toLocaleString());
function route(){
 if(!db)return;
 if($('modal').open)$('modal').close();
 const [code,key,suite]=location.hash.slice(1).split('/');
 let next=db.runs.find(r=>r.code===code);
 if(!next){window.flashCompare?.leave();const back=!!run;revokeGallery();run=chosen=detail=null;revealed='';home();if(back)scrollTo(0,scrollY0);return}
 if(!run)scrollY0=scrollY;
 const change=!run||next.code!==run.code;
 if(change){sampleQuery='';revealed='';view='card';revokeGallery()}
 run=next;chosen=run.nodes.find(n=>n.key===key)||(run.inference_only&&run.nodes.find(n=>n.variant==='phema_075'))||run.nodes.find(n=>n.p===best(run,'p'))||null;
 tab=sets[suite]?suite:'mixed';showRun();if(change)scrollTo(0,0)
}
window.addEventListener('hashchange',route);
function home(){
 $('app').innerHTML=`<div id="hero"></div><div class="bar tools"><nav>${btn('训练记录','list',page==='list')}${btn('参数档位','matrix',page==='matrix')}${btn('候选池','reserve',page==='reserve')}</nav>
 <div class="row"><input placeholder="编号、改动或参数" id="search" aria-label="搜索实验" value="${esc(query)}">
 ${page==='list'?'<select id="filter" aria-label="筛选"><option value="all">全部状态</option><option value="scored">已有评分</option><option value="new">新增实验</option><option value="wait">排队</option><option value="past">历史对照</option></select><select id="sort" aria-label="排序"><option value="id">编号顺序</option><option value="new">最新编号</option><option value="p">P105 最高</option><option value="m">Mixed20 最高</option></select>':''}</div></div><div id="rows"></div>`;
 $('search').oninput=e=>{query=e.target.value;listing()};
 if($('sort')){$('sort').value=order;$('filter').value=filter;$('sort').onchange=e=>{order=e.target.value;listing()};$('filter').onchange=e=>{filter=e.target.value;listing()}}
 updateHome()
}
function updateHome(){
 const all=db.runs.filter(r=>r.status!=='历史'&&r.status!=='历史记录'&&!r.comparison_excluded),r=all.find(r=>r.device==='RTX 4060'&&isActive(r))||all.find(isActive)||all.filter(r=>r.steps>0&&r.status!=='完成').sort((a,b)=>(b.active_at||0)-(a.active_at||0)||b.number-a.number)[0]||all.find(r=>r.status==='云端待分配')||all.find(r=>r.status==='排队')||all.at(-1);
 const scored=all.filter(x=>x.nodes.length),top=scored.slice().sort((a,b)=>best(b,'p')-best(a,'p'))[0];
 const n=all.reduce((a,r)=>a+r.nodes.length,0),complete=all.filter(r=>r.status==='完成').length,eligible=all.flatMap(r=>r.nodes).filter(x=>Math.max(x.p,x.m)>=6).length;
 $('hero').innerHTML=`<div class="hero"><section class="panel"><div class="bar"><span>${label(r)}　${link(r,r.code)}</span><small>${esc(r.device||"RTX 4060")}${all.some(x=>x.code!==r.code&&isActive(x))?'　/　并行':''}</small></div><h1>${esc(r.title)}</h1>
 <progress max="1" value="${r.status==='评测中'?r.nodes.length/(r.eval_count||13):r.steps/(r.target_steps||5000)}"></progress><div class="bar"><span>${r.inference_only?'':r.verified_steps?'训练完成 ':'训练 '}${steps(r)} 步　·　评分 ${r.nodes.length} / ${r.eval_count||13}</span>${link(r,'查看本组 →')}</div>${telemetry(r)}${all.filter(x=>x.code!==r.code&&isActive(x)).map(x=>`<p class="sub">并行 · ${link(x,x.code)}　${label(x)}　${x.steps.toLocaleString()} / ${x.target_steps?.toLocaleString()} 步</p>`).join('')}${all.filter(x=>x.code!==r.code&&!isActive(x)&&x.device==='Colab GPU'&&x.steps>0&&x.status!=='完成').map(x=>`<p class="sub">云端最近确认 · ${link(x,x.code)}　${esc(shownState(x))}　${x.steps.toLocaleString()} 步</p>`).join('')}</section>
 <section class="panel"><div class="bar"><small>当前最高 P105 均分</small>${top?link(top,top.code+' ↗'):''}</div>
 <h1 class="mint">${top?fmt(best(top,'p')):'—'}</h1><p>${esc(top?.title)}　·　${top?.nodes.find(n=>n.p===best(top,'p'))?.step} 步</p>
 <div class="bar"><small>已编号至 ${all.at(-1).code}</small><button class="link" data-act="matrix">查看多档对照 →</button></div></section></div>
 ${stats([['已完成实验',complete+' / '+all.length],['已评测权重',n.toLocaleString()],['已生成皮肤',(n*192).toLocaleString()],['达到 6 分',eligible],['候选参数',db.extra.length]])}`;
 listing()
}
function stats(items){return `<div class="stats">${items.map(([name,val])=>`<div><small>${name}</small><b class="val">${val}</b></div>`).join('')}</div>`}
function listing(){
 const search=x=>x.toLowerCase().includes(query.trim().toLowerCase());
 const target=$('rows');
 if(page==='reserve'){
 target.innerHTML=`<p>候选尚未训练。队列即将用完时，按已完成对照的表现分批分配编号。</p><div class="grid">${db.extra.filter(r=>search(r.key+r.title)).map(r=>`<div class="item"><small>${esc(r.base)} · 待排期</small><h3>${esc(r.title)}</h3><p>对照 ${esc(r.control)}</p></div>`).join('')}</div>`;return}
 if(page==='matrix'){
 let lookup=new Map(db.runs.filter(x=>x.key).map(x=>[x.key,x]));
 target.innerHTML=capacityOverview(db)+`<p class="sub">同一行只调一个参数。新路线按末步 PhEMA 0.075 比较 P105 / Mixed20，其余显示各自最高均分。</p><div class="scroll"><table class="matrix"><thead><tr><th>实验变量</th><th>档位 · 从低到高</th></tr></thead><tbody>${Object.entries(db.axes).map(([key,v])=>{
 let pts=[...db.runs,...db.extra].filter(r=>r.base===key);
 if(v.reference_key&&lookup.get(v.reference_key))pts.push({...lookup.get(v.reference_key),value:v.reference,ref:true});
 if(v.original!=null)pts.push({...lookup.get(key),value:v.original});
 if(!search(key+v.title+pts.map(x=>x.code+' '+x.value).join(' ')))return '';
 return `<tr><td>${esc(v.title)}</td><td><div class="row">${pts.sort((a,b)=>a.value-b.value).map(x=>{
 const n=x.nodes?.find(t=>t.variant==='phema_075'),scores=v.reference_key?(n?fmt(n.p)+' / '+fmt(n.m):null):x.nodes?.length?fmt(best(x,'p'))+' / '+fmt(best(x,'m')):null;
 const value=['capacity','scale10k'].includes(key)?(x.value/1e6).toFixed(2)+'M':Number(x.value).toLocaleString();
 return `<div style="min-width:126px;padding:6px 10px;background:#19232f;border-radius:8px"><b>${value}</b>　${x.code?link(x,x.code):'候选'}<small>${x.ref?'基线 · ':''}${scores||x.status||'待排期'}</small></div>`}).join('')}</div></td></tr>`}).join('')}</tbody></table></div>`;return}
 let rows=db.runs.filter(r=>search(r.code+r.title+r.key)&&({all:true,scored:r.nodes.length,new:r.number>=34,wait:['排队','云端待分配'].includes(r.status),past:r.status==='历史'}[filter]));
 if(order==='new')rows.reverse();else if(order!=='id')rows.sort((a,b)=>Number(!!a.comparison_excluded)-Number(!!b.comparison_excluded)||(best(b,order)??-1)-(best(a,order)??-1));
 const body=rows.map(r=>`<tr data-code="${r.code}" class="${isActive(r)?'active':''}"><td>${link(r,r.code)}${r.inference_only?'<small>仅采样</small>':r.category?'<small>'+esc(r.category)+'</small>':r.number?'<small>参数扩展</small>':''}</td><td>${esc(r.title)}</td><td>${label(r)}</td><td>${r.inference_only?'复用 '+(r.source_code||'FL16'):r.steps.toLocaleString()}</td><td>${r.nodes.length} / ${r.status==='历史'?r.nodes.length:(r.eval_count||13)}${r.status==='评测中'&&r.scoring_step?'<small>第 '+r.scoring_step.toLocaleString()+' 步权重</small>':''}</td><td class="mint">${fmt(best(r,'p'))}</td><td class="blue">${fmt(best(r,'m'))}</td><td class="archiveSummary">${archiveRow(r)}</td><td>${link(r,r.nodes.length?'评分与采样 →':'实验详情 →')}</td></tr>`).join('');
 target.innerHTML=`<p class="sub">点进实验，按步数查看评分和采样。最高均分按两套提示词分别统计，顶部进度不含历史对照。</p><div class="scroll"><table><thead><tr><th>编号</th><th>单项改动</th><th>状态</th><th>已训练步数</th><th>评测进度</th><th>P105 ↑</th><th>Mixed20 ↑</th><th>归档核验</th><th>详情</th></tr></thead><tbody>${body}</tbody></table>${body?'':'<div class="empty">未找到匹配实验</div>'}</div>`;
}

function graph(){
 let a=run.nodes.filter(n=>n.variant==='ema'&&Number.isFinite(n.p)&&Number.isFinite(n.m)),max=Math.max(1000,run.status==='历史'?run.steps:(run.target_steps||5000));
 let w=520,h=140,xx=t=>33+(t-500)/(max-500)*463,yy=y=>110-(y-2)*100/Math.max(5,Math.ceil(Math.max(...a.map(x=>Math.max(x.p,x.m))))-2);
 return `<div id="plot"><svg role="img" aria-label="普通 EMA 的美学分趋势" viewBox="0 0 520 140">${[2,3,4,5,6,7].map(y=>`<path d="M30 ${yy(y)}H505" stroke="${y===6?'#907553':'#344150'}" stroke-dasharray="3 3"/><text x="8" y="${yy(y)+4}" fill="#a2b1c5" font-size="12">${y}</text>`).join('')}
 ${a.filter(n=>max<=5000||n.step%1000===0).map(n=>`<text x="${xx(n.step)}" y="132" text-anchor="middle" fill="#a2b1c5" font-size="11">${n.step}</text>`).join('')}
 ${['p','m'].map((k,i)=>{let color=i?'#8db9ff':'#68e6bd';return `<polyline stroke="${color}" stroke-width="2.4" fill="none" points="${a.map(n=>xx(n.step)+','+yy(n[k])).join(' ')}"/>${a.map(n=>`<circle data-node="${n.key}" style="cursor:pointer" cx="${xx(n.step)}" cy="${yy(n[k])}" r="${chosen.step===n.step?5:3}" fill="${color}"><title>${n.step} 步 · ${fmt(n[k])}</title></circle>`).join('')}`}).join('')}</svg></div>`
}
let archiveData={schema:1,runs:[]};
const archiveFeed='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/archive-status.json';
const archiveRank={future:0,unknown:0,pending:1,temporary:1,not_separate:1,reused:1,packed:2,verified:3,released:3};
const archiveText={verified:'已核验',packed:'整包已核验',pending:'待归档',temporary:'仅临时，不长期归档',released:'临时已回收，不可续训',reused:'复用既有权重',not_separate:'旧版未独立保留',unknown:'未见核验证据',future:'尚未生成'};
const arGood=x=>x==='verified'||x==='packed';
function archiveBadge(x){return `<span class="tag ${arGood(x)?'live':x==='pending'?'hot':''}">${esc(archiveText[x]||'未见核验证据')}</span>`}
function archiveMerge(a,b){
 const rows=new Map((a?.runs||[]).map(r=>[r.code,r]));
 for(const r of b?.runs||[]){
  if(!/^A-FL\d{2,3}(?:-CPU|-R1)?$/.test(r.code))continue;
  const prev=rows.get(r.code)||{},nod=new Map((prev.nodes||[]).map(n=>[n.s,n]));
  for(const q of r.nodes||[]){
   const old=nod.get(q.s),n={...q};
   if(old){
    for(const k of ['full','logs'])if((archiveRank[old[k]]||0)>(archiveRank[q[k]]||0)||k==='full'&&arGood(old[k])&&!arGood(q[k]))n[k]=old[k];
    const v=new Map((old.variants||[]).map(t=>[t.v,t]));
    for(const t of q.variants||[]){const p=v.get(t.v)||{},y={...t};for(const k of ['inference','sample'])if((archiveRank[p[k]]||0)>(archiveRank[t[k]]||0))y[k]=p[k];if(!y.precision)y.precision=p.precision;v.set(t.v,y)}
    n.variants=[...v.values()]
   }nod.set(q.s,n)
  }
  const historical=[...nod.values()].filter(n=>arGood(n.full)).map(n=>n.s);
  rows.set(r.code,{...prev,...r,plan_confirmed:r.plan_confirmed||prev.plan_confirmed&&JSON.stringify(prev.full_plan)===JSON.stringify(r.full_plan),full_plan:[...new Set([...(r.full_plan||[]),...historical])].sort((a,b)=>a-b),nodes:[...nod.values()].sort((a,b)=>a.s-b.s)})
 }return {schema:1,runs:[...rows.values()]}
}
function archiveOf(r){return archiveData.runs.find(x=>x.code===r.code)}
function archiveCounts(r){
 const a=archiveOf(r);if(!a)return null;
 const nodes=a.nodes||[],full=nodes.filter(n=>arGood(n.full)).length,inf=nodes.flatMap(n=>n.variants||[]).filter(n=>arGood(n.inference)).length,sample=nodes.flatMap(n=>n.variants||[]).filter(n=>arGood(n.sample)).length;
 const totalInf=(a.inference_plan||[]).reduce((sum,s)=>sum+((s===r.target_steps||r.target_steps===10000&&s===5000)?4:1),0);
 return {a,full,inf,sample,totalInf}
}
function archiveRow(r){
 const c=archiveCounts(r);if(!c)return '<small>未见归档证明</small>';
 const {a,full,inf,sample,totalInf}=c;
 if(a.mode==='historical')return '<small>历史 · 未见独立归档证明</small>';
 const f=a.mode==='reused'?'完整：复用':'完整 '+full+'/'+a.full_plan.length;
 return `<span class="${full?'mint':'mut'}">${f}</span><small>${a.inference_plan.length?'推理 '+inf+'/'+totalInf+' · ':''}评测 ${sample}/${a.score_variants}</small>`;
}
function archivePlan(r){
 const c=archiveCounts(r);if(!c)return '<p class="mut sub">本组尚未读取独立归档证明。</p>';
 const {a,full,inf,sample,totalInf}=c;
 const mode={legacy:'旧策略：每500步保留完整可续训检查点',mixed:'混合策略：旧完整检查点保留，新阶段只每2500步长期归档',v2:'新策略：每2500步保留完整可续训检查点；每500步保留被评精确推理权重',planned_v2:'计划采用新策略；实际正式归档尚待对应证据',reused:'仅采样：复用来源权重，无新增完整可续训检查点',historical:'历史记录：归档证明不完整，未将评测等同归档'}[a.mode]||'归档规则待确认';
 return `<section class="panel"><div class="bar"><h2>权重与归档</h2><small>${a.plan_confirmed?'规则已确认':'计划 / 证明待齐'}</small></div><p class="sub">${esc(mode)}</p>
 <div class="row"><span class="tag ${full?'live':''}">完整续训　${full} / ${a.full_plan.length} 已核验</span>${a.inference_plan.length?`<span class="tag ${inf?'live':''}">精确推理　${inf} / ${totalInf} 组已核验</span>`:''}<span class="tag ${sample?'live':''}">评测采样　${sample} / ${a.score_variants} 组已核验</span></div>
 <p class="sub">完整长期节点：${a.full_plan.length?a.full_plan.map(n=>n.toLocaleString('zh-CN')).join('、'):'—'}${a.inference_plan.length?'；独立推理节点 '+a.inference_plan.length+' 个':''}。正式评测仍为 ${a.score_nodes} 个步数节点、${a.score_variants} 组真实评分，每组 192 张。评分完成并不代表归档完成。</p></section>`;
}
function archiveNodeFields(r,n){
 const a=archiveOf(r),step=a?.nodes?.find(q=>q.s===n.step),v=step?.variants?.find(x=>x.v===n.variant);
 return {f:step?.full||(a?.mode==='reused'?'reused':'unknown'),i:v?.inference||'unknown',e:v?.sample||'unknown',l:step?.logs||'unknown',p:v?.precision};
}
function archiveNode(r,n){
 const {f,i,e,l,p}=archiveNodeFields(r,n);
 return `<div class="note"><b>本节点的存档类型</b>　完整续训检查点：${archiveBadge(f)}　独立精确推理权重：${archiveBadge(i)}${p?'（'+esc(p==='exact'?'原评测精度':p)+'）':''}　评测采样：${archiveBadge(e)}　训练日志：${archiveBadge(l)}<br><small>独立推理权重不含优化器，不能当作完整续训检查点；公共看板不提供私有权重或云盘下载地址。</small></div>`;
}
function paintArchive(){
 if(!db)return;
 if(run){
  if($('archivePlan'))$('archivePlan').innerHTML=archivePlan(run);
  if(chosen&&$('archiveNode'))$('archiveNode').innerHTML=archiveNode(run,chosen);
  for(const row of document.querySelectorAll('tr[data-node]')){
   const n=run.nodes.find(x=>x.key===row.dataset.node);if(!n)continue;const f=archiveNodeFields(run,n);
   const cols=['archFull','archInference','archSample'],keys=['f','i','e'];
   for(let i=0;i<cols.length;i++){const el=row.querySelector('.'+cols[i]);if(el)el.innerHTML=archiveBadge(f[keys[i]])}
  }
 }else if($('rows')&&page==='list'){
  for(const row of document.querySelectorAll('tr[data-code]')){const r=db.runs.find(x=>x.code===row.dataset.code),el=row.querySelector('.archiveSummary');if(r&&el)el.innerHTML=archiveRow(r)}
 }
}
function showRun(){
 if(window.flashCompare?.active){window.flashCompare.render();return}
 let ctrl=db.runs.find(r=>r.key===run.control||r.code==='A-'+run.control);
 let top=`<div class="bar"><button data-act="back">← 全部实验</button><select id="switch" aria-label="切换实验">${db.runs.map(r=>`<option value="${r.code}" ${run===r?'selected':''}>${r.code} · ${esc(r.title)}</option>`).join('')}</select></div>
 <div class="tools">${label(run)}　${run.code}　<span id="runStep">${steps(run)}</span> 步　${ctrl?'对照 '+link(ctrl,ctrl.code):''}<h1>${esc(run.title)}</h1>${run.description?'<p class="sub">'+esc(run.description)+'</p>':''}</div>`;
 top+='<div class="row tabs"><button class="on">单模型</button><button id="enterCompare" data-act="enterCompare">横向对比 ↗</button></div>';
 top+='<div id="measure">'+telemetry(run)+'</div>'+ '<div id="archivePlan" class="sub">'+archivePlan(run)+'</div>';
 if(run.target_steps===10000){
  const a=run.nodes.find(x=>x.step===5000&&x.variant==='ema'),b=run.nodes.find(x=>x.step===10000&&x.variant==='ema');
  const diff=k=>fmt(a?.[k])+' → '+fmt(b?.[k])+(a&&b?' ('+(b[k]>=a[k]?'+':'')+fmt(b[k]-a[k])+')':'');
  top+='<div class="note">普通 EMA · 5000 → 10000 步　　P105 '+diff('p')+'　　Mixed20 '+diff('m')+'</div>'
 }
 if(run.inference_only){
  const ref=ctrl?.nodes.find(n=>n.variant==='phema_075'),now=run.nodes.find(n=>n.variant==='phema_075');
  top+=`<div class="note">仅采样评测 · 复用 ${run.source_code||'FL16'} 的 13 组权重，新增训练 0 步。P105、Mixed20、PA-12 使用 ${run.sample_steps} 步和 CFG ${run.cfg_scale}，P40 保留原双档对照。验证误差沿用来源记录。<br>主要对照 · 5000 步 PhEMA 0.075　基线 ${fmt(ref?.p)} / ${fmt(ref?.m)}　${now?'本档 '+fmt(now.p)+' / '+fmt(now.m):'本档待评测'}</div>`
 }else if(run.rows){
  top+=`<div class="note">${ctrl?.code||'FL16'} 对照 · ${run.parameters.toLocaleString()} 参数　·　${run.rows.toLocaleString()} 张训练素材　·　固定 512 张验证素材　·　独立训练 ${run.target_steps||5000} 步</div>`
 }
 if(!chosen&&run.inference_only){$('app').innerHTML=top+'<p>等待调度，轮到本档时将自动生成样本并评分。</p>';return}
 if(!chosen){
 $('app').innerHTML=top+`<section class="panel"><p>${run.periodic?'每500步进行正式评分并核验归档，当前尚无已完成评测节点。':'当前尚无已完成评测节点。'}</p><progress id="trainProgress" value="${run.steps}" max="${run.target_steps||5000}"></progress>每 500 步评测 · ${run.target_steps===10000?'20 个 EMA 节点 · 5000 和 10000 步各另测 3 种权重':'10 个 EMA 节点 · 末步另测 3 种权重'}</section>`;return}
 let n=chosen;
 $('app').innerHTML=top+`<div class="hero"><div class="panel"><div class="bar"><h2>评分趋势</h2><small>普通 EMA　<span class="mint">● P105</span>　<span class="blue">● Mixed20</span></small></div>${graph()}</div>
 <div class="panel"><div class="bar"><h2>选择采样节点</h2><small>${run.nodes.length} 组可用</small></div><div class="row tabs">${run.nodes.filter(x=>x.variant==='ema').map(x=>btn(x.step,'node:'+x.key,n.key===x.key)).join('')}</div><small>其他权重</small><div class="row tabs">${run.nodes.filter(x=>x.variant!=='ema').map(x=>btn((run.target_steps===10000?x.step+' · ':'')+weight(x.variant),'node:'+x.key,n.key===x.key)).join('')||'尚未完成'}</div></div></div>
 <div class="bar tools"><h2>${n.step} 步 · ${weight(n.variant)}</h2><button class="link" data-act="runCSV">本组评分 CSV ↓</button></div>
 ${stats([['P105 均分',fmt(n.p)],['Mixed20 均分',fmt(n.m)],['验证 MSE',fmt(n.x,5)],['跨面色差',fmt(n.cut,2)],['对称差',fmt(n.sym,4)],['HSV 区域检查',Number.isFinite(n.hsv)?fmt(n.hsv,1)+'%':'—']])}
 <div id="archiveNode">${archiveNode(run,n)}</div><details><summary style="cursor:pointer">查看全部节点分数及归档 · 点击任意一行切换</summary><div class="scroll tabs"><table><thead><tr><th>步数</th><th>权重</th><th>P105</th><th>Mixed20</th><th>MSE</th><th>跨面色差</th><th>对称差</th><th>HSV</th><th>完整续训</th><th>独立推理</th><th>评测归档</th></tr></thead><tbody>${run.nodes.map(x=>`<tr style="cursor:pointer" data-node="${x.key}" class="${n.key===x.key?'open':''}"><td>${x.step}</td><td>${weight(x.variant)}</td><td class="mint">${fmt(x.p)}</td><td class="blue">${fmt(x.m)}</td><td>${fmt(x.x,5)}</td><td>${fmt(x.cut,2)}</td><td>${fmt(x.sym,4)}</td><td>${Number.isFinite(x.hsv)?fmt(x.hsv,1)+'%':'—'}</td><td class="archFull">${archiveBadge(archiveNodeFields(run,x).f)}</td><td class="archInference">${archiveBadge(archiveNodeFields(run,x).i)}</td><td class="archSample">${archiveBadge(archiveNodeFields(run,x).e)}</td></tr>`).join('')}</tbody></table></div></details>
 <section id="samples" class="tools">正在读取提示词…</section>`;
 loadGallery(n)
}


let galleryIndex={},galleryImages=null,galleryBlobs=new Map(),loadingGallery='',galleryLoadedKey='',galleryWanted='';
const galleryManifestURL='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/gallery-index.json';
function revokeGallery(){
 for(const x of galleryBlobs.values())URL.revokeObjectURL(x);
 galleryBlobs.clear();galleryImages=null;galleryLoadedKey='';
}
function galleryPending(n,msg='此节点评测已核验，公开生成样本正在回填。'){
 if($('samples'))$('samples').innerHTML=`<div class="bar"><h2>采样效果与提示词</h2><small>${n.images?n.images+' 张 / 节点':'历史评测'}</small></div><p class="note">${msg}</p><button data-act="retryGallery" class="chip">刷新采样记录</button>`
}
function loadGallery(n){
 if(!n||!$('samples'))return;
 const key=n.key;galleryWanted=key;
 if(galleryLoadedKey===key&&detail?.key===key&&galleryImages){showSamples(detail);return}
 if(galleryLoadedKey!==key)revokeGallery();
 const rec=galleryIndex[key];
 if(!rec){galleryPending(n);return;}
 if(loadingGallery===key){galleryPending(n,'正在读取已核验的公开采样原图…');return}
 if(!/^A-FL\d{2,3}(?:-R1)?_\d{6}_(ema|ema_mid|phema_075|phema_085)$/.test(key)||!/^flashlite-samples-(01-40|41-80|81-up)$/.test(rec.tag)){galleryPending(n,'公开采样索引校验失败。');return}
 loadingGallery=key;galleryPending(n,'正在读取本节点的 192 组真实采样（首次打开需下载一次，后续浏览由缓存完成）…');
 const s=document.createElement('script');s.async=true;s.src='https://github.com/Justcnds/skin-dit-dashboard/releases/download/'+rec.tag+'/'+key+'.js';
 s.onload=()=>{s.remove();if(loadingGallery===key)loadingGallery=''};
 s.onerror=()=>{s.remove();if(loadingGallery===key)loadingGallery='';if(chosen?.key===key)galleryPending(n,'公开采样暂未读取成功。可重试。')};
 document.head.append(s);
}
window.flashGalleryReady=(d,images)=>{
 if(!chosen||chosen.key!==d?.key||galleryWanted!==d.key||!images||typeof images!=='object')return;
 const count=Object.keys(images).length,rec=galleryIndex[d.key];
 if(!rec||count!==rec.pngs||Object.values(d.sets||{}).map(x=>x.length).join(',')!=='20,80,12,40,40'){galleryPending(chosen,'公开采样校验失败。');return}
 revokeGallery();galleryImages=images;galleryLoadedKey=d.key;loadingGallery='';detail=d;showSamples(d);
};
async function refreshGallery(){
 try{
 const r=await fetch(galleryManifestURL+'?t='+Math.floor(Date.now()/30000),{cache:'no-store'});
 if(r.ok){const v=await r.json();if(v.schema===1&&v.assets)galleryIndex={...galleryIndex,...v.assets}}
 }catch(e){}
 window.flashCompare?.onGalleryUpdate();
 const live=Object.keys(galleryIndex).length;
 const progress=$('galleryProgress');if(progress)progress.textContent='公开采样 '+live.toLocaleString()+' / '+(db?.runs.flatMap(x=>x.nodes).filter(n=>/^A-FL\d{2,3}(?:-R1)?_\d{6}_/.test(n.key)).length||'—').toLocaleString();
 if(!window.flashCompare?.active&&chosen&&galleryIndex[chosen.key]&&galleryLoadedKey!==chosen.key&&loadingGallery!==chosen.key)loadGallery(chosen);
}
function showSamples(d){
 if(!chosen||d.key!==chosen.key)return;detail=d;
 const low=Math.max(chosen.p,chosen.m)<6;
 const scores=d.metrics,clean=tab==='mixed'?scores.mixed20_cleanliness:tab==='p105'?scores.p105_cleanliness:tab==='pa'?null:scores.p40_cleanliness[tab==='cfg1'?'cfg1_0':'rescaled_cfg2_5_gi'];
 let desc=tab==='mixed'?'每张显示自动美学分。'+Object.entries(scores.mixed20_tiers).map(([k,v])=>k+' '+fmt(v)).join('　'):tab==='p105'?'40 对成组提示词，显示组均分和每对的观察重点。归档无单张美学分。':tab==='pa'?'12 条提示词，共 36 项 HSV 区域诊断。颜色命中不能直接代表语义准确度。':'同一组 40 条提示词，采样 20 步，随机种子 2026。可切换两种引导强度，未做人工评分。';
 $('samples').innerHTML=`<div class="bar"><h2>采样效果与提示词</h2><small>192 张 / 节点</small></div>
 <nav class="tabs">${Object.entries(sets).map(([k,v])=>btn(v+' · '+d.sets[k].length,'suite:'+k,k===tab)).join('')}</nav>
 <p>${desc}</p>${clean?`<p>黑块 ${fmt(clean.blk_pct)}%　白块 ${fmt(clean.wht_pct)}%　高饱和 ${fmt(clean.high_sat_pct)}%　TV ${fmt(clean.tv,4)}</p>`:''}
 <div class="bar note"><div>${low?'此节点两项美学均分都低于 6 分。':'此节点已达到复核门槛。'}${visible()?'点击样图可放大。':'当前仅展示文字和分数。'}</div><button data-act="reveal" class="cta">${visible()?'收起样图':'展开本组样图'}</button></div>
 <div class="bar"><input id="sq" aria-label="搜索提示词" placeholder="搜索提示词、编号、类别" value="${esc(sampleQuery)}"><nav>${btn('3D 正背面','view:card',view==='card')}${btn('UV 皮肤','view:skin',view==='skin')}${btn('原始输出','view:raw',view==='raw')}</nav></div>
 <div id="mediaError" class="gold"></div><div class="grid" id="cards"></div>`;
 $('sq').oninput=e=>{sampleQuery=e.target.value;cards()};cards()
}
function visible(){return revealed===run.code||(revealed!=='hide'&&Math.max(chosen.p,chosen.m)>=6)}
function url(x){
 const name=x[view];if(!galleryImages||!galleryImages[name])return '';
 if(!galleryBlobs.has(name)){
  const bin=atob(galleryImages[name]),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
  galleryBlobs.set(name,URL.createObjectURL(new Blob([a],{type:'image/png'})));
 }return galleryBlobs.get(name)
}
function image(x,i,zoom){
 let style='',c=x.crop;
 if(c&&view==='card')style=`width:${100*c[0]/c[3]}%;left:${-100*c[1]/c[3]}%;top:${-100*c[2]/(c[3]*.75)}%`;
 return `<button class="preview ${view!=='card'?'flat':''}" ${zoom?'disabled':'data-zoom="'+i+'"'}><img loading="${zoom?'eager':'lazy'}" alt="${esc(x.id)} · ${view==='card'?'正背面':'皮肤贴图'}" style="${style}" referrerpolicy="no-referrer" src="${url(x)}"></button>`
}
function copy(x,i){
 return `<div class="copy"><div class="bar"><b>${esc(x.id)}</b>${Number.isFinite(x.score)?`<span class="tag ${x.score>=6?'live':''}">美学 ${fmt(x.score)}</span>`:''}</div><small>${esc([x.label,x.arm,x.seed?'种子 '+x.seed:''].filter(Boolean).join(' · '))}</small>
 <p>${esc(x.prompt)}</p>${x.focus?`<small>观察重点　${esc(x.focus)}</small>`:''}
 ${x.checks?`<div class="check">${x.checks.map(c=>`<span class="${c.passed?'mint':'gold'}">${c.passed?'✓':'×'} ${esc(c.desc)}　${fmt(c.target_ratio*100,1)}%</span>`).join('')}</div>`:''}
 <div class="row">${btn('复制提示词','copy:'+i)}${visible()?`<a target="_blank" rel="noopener noreferrer" href="${url(x)}">${view==='card'&&x.crop?'查看整张图集':'打开原图'} ↗</a>`:''}</div></div>`
}
function cards(){
 const s=sampleQuery.toLowerCase().trim();
 $('cards').innerHTML=detail.sets[tab].map((x,i)=>[x.id,x.prompt,x.label,x.focus].join(' ').toLowerCase().includes(s)?`<article class="card">${visible()?image(x,i,false):''}${copy(x,i)}</article>`:'').join('')||'<p>没有匹配的提示词</p>'
}
function zoom(i){
 const a=detail.sets[tab];modalIndex=(i+a.length)%a.length;const x=a[modalIndex],box=$('modal');
 box.innerHTML=`<div class="bar"><button data-act="prev">← 上一张</button>${modalIndex+1} / ${a.length}<button data-act="next">下一张 →</button><button data-act="close">关闭 ×</button></div>`+image(x,modalIndex,true)+copy(x,modalIndex);if(!box.open)box.showModal()
}
document.addEventListener('error',e=>{if(e.target.tagName==='IMG'&&$('mediaError'))$('mediaError').textContent='图像读取失败。请重新选择本节点或刷新网页。。'},true);
document.addEventListener('keydown',e=>{if($('modal').open&&!window.flashCompare?.active&&['ArrowLeft','ArrowRight'].includes(e.key))zoom(modalIndex+(e.key==='ArrowRight'?1:-1))});
document.onchange=e=>{if(e.target.id==='switch')location.hash=e.target.value};
document.onclick=async e=>{
 const t=e.target.closest('[data-act],[data-node],[data-code],[data-zoom],#csvLink');if(!t)return;if(t.id==='csvLink'){if(db){e.preventDefault();downloadCSV()}return}if(e.target.closest('a'))return;
 if(t.dataset.code){location.hash=t.dataset.code;return}
 if(t.dataset.zoom!=null){zoom(+t.dataset.zoom);return}
 let [op,x]=(t.dataset.act||'node:'+t.dataset.node).split(':');
 if(op==='enterCompare'){window.flashCompare?.toggle()}
 else if(op==='node'||op==='suite'){sampleQuery='';location.hash=[run.code,op==='node'?x:chosen.key,op==='suite'?x:tab].join('/')}
 else if(op==='runCSV'){downloadCSV(run?.code)}
 else if(op==='retryGallery'){if(chosen){loadingGallery='';refreshGallery();loadGallery(chosen)}}
 else if(op==='view'){view=x;showSamples(detail)}
 else if(op==='reveal'){revealed=visible()?'hide':run.code;showSamples(detail)}
 else if(op==='back')location.hash='';
 else if(['list','matrix','reserve'].includes(op)){page=op;query='';if(run){location.hash='';return}home()}
 else if(op==='copy'){try{await navigator.clipboard.writeText(detail.sets[tab][+x].prompt);t.textContent='已复制'}catch{t.textContent='请选中文字复制'}}
 else if(op==='close')$('modal').close();
 else if(op==='prev'||op==='next')zoom(modalIndex+(op==='prev'?-1:1))
};
let gallery={}, staticData, pending=false, liveRev=null;
const rawFeed='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/status.json';
const catalogFeed='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/catalog.json';
let liveCatalog={schema:1,records:[]},liveScores={schema:1,runs:[]},pinnedRevision='';
const publicHead='https://api.github.com/repos/Justcnds/skin-dit-dashboard/git/ref/heads/dashboard-live';
const pinnedBase='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/';
function mergeScores(a,b){
 const r=new Map((a?.runs||[]).map(x=>[x.id,x]));
 for(const row of b?.runs||[]){
  if(row.family!=='FlashLite')continue;
  const old=r.get(row.id);
  if(!old){r.set(row.id,row);continue}
  const n=new Map(old.nodes.map(x=>[x.s+':'+x.v,x]));
  for(const x of row.nodes){const k=x.s+':'+x.v;if(!n.has(k))n.set(k,x)}
  const state=(row.code==='A-FL130'&&row.status==='历史记录')?row:(old.step>row.step||['已完成','已结束','用户停止','历史记录'].includes(old.status))?old:row;
  r.set(row.id,{...state,nodes:[...n.values()].sort((x,y)=>x.s-y.s||x.v.localeCompare(y.v))});
 }return {schema:1,runs:[...r.values()]}
}
function mergeCatalog(a,b){
 const r=new Map((a?.records||[]).map(x=>[x.id,x]));
 for(const x of b?.records||[]){const old=r.get(x.id)||{},n=new Map((old.node_stats||[]).map(v=>[v.s+':'+v.v,v]));for(const v of x.node_stats||[])n.set(v.s+':'+v.v,v);const v={...old,...x,node_stats:[...n.values()]};if((old.activity_checked_at||0)>(x.activity_checked_at||0))for(const k of ['active','active_at','activity_checked_at'])v[k]=old[k];r.set(x.id,v)}
 return {schema:1,records:[...r.values()]}
}
async function readHead(){
 // The raw branch CDN may cache up to 5 minutes. Use an exact immutable commit when the public API permits.
 // At most one unauthenticated request per browser origin per 90 seconds; no token in the webpage.
 try{
  let cached;try{cached=JSON.parse(localStorage.getItem('flashlitePublicHead')||'null')}catch{}
  if(cached&&Date.now()-cached.at<90000)return cached.sha||null;
  try{localStorage.setItem('flashlitePublicHead',JSON.stringify({at:Date.now(),sha:cached?.sha||null}))}catch{}
  const res=await fetch(publicHead,{cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(res.ok){const j=await res.json(),sha=j.object?.sha;if(/^[a-f0-9]{40}$/.test(sha)){try{localStorage.setItem('flashlitePublicHead',JSON.stringify({at:Date.now(),sha}))}catch{}return sha}}
 }catch{}return null
}
const statusMap={'用户停止':'用户停止','已完成':'完成','已结束':'已停止','历史记录':'历史','已归档':'已归档','等待云端':'云端待分配','计划未启动':'准备中','等待重试':'待重试','排队':'云端待分配','快照':'训练快照','评测中':'评测中','训练中':'训练中','其他':'训练快照'};
function localizedMeta(d){
 const no=Number(d.code?.match(/^A-FL(\d+)/)?.[1]||0);
 if(no<93||d.category&&/[\u3400-\u9fff]/.test(d.title||''))return d;
 const base=d.base||'',parts=[];
 if(Number.isFinite(d.parameters))parts.push('参数'+(d.parameters/1e6).toFixed(2)+'M');
 if(Number.isFinite(d.rows))parts.push('训练集'+d.rows.toLocaleString('en-US')+'张');
 if(Number.isFinite(d.target_steps))parts.push(d.target_steps.toLocaleString('en-US')+'步');
 let category='独立研究',title='';
 if(base==='research_data'){category='数据规模';title=parts.join(' · ')}
 else if(base==='rare_semantic_sampler'){category='数据采样';const m=(d.title||'').match(/(\d+(?:\.\d+)?)%/);title=(m?m[1]+'%':'')+'稀有语义样本定向采样'}
 else if(base==='countertext_region_margin'){category='文本对齐';title='同部位反义文本对比监督'}
 else if(base==='clean_uv_alignment'){category='结构监督';title='有效UV结构特征对齐'}
 else if(base==='cfg_dropout'){category='文本条件';title=Number.isFinite(d.value)?'CFG文本条件丢弃率'+(d.value*100).toFixed(3).replace(/\.?0+$/,'')+'%':'CFG文本条件丢弃率'}
 else if(/(^|_)(dataset|data|samples)(_|$)/.test(base))category='数据规模';
 else if(/sampler|sampling/.test(base))category='数据采样';
 else if(/countertext|text_alignment|contrastive_text/.test(base))category='文本对齐';
 else if(/uv|structure|seam|shape/.test(base))category='结构监督';
 else if(/cfg|condition|dropout/.test(base))category='文本条件';
 else if(/capacity|width|parameter/.test(base))category='模型规模';
 return {...d,category,title:title||(/[\u3400-\u9fff]/.test(d.title||'')?d.title:category+(parts.length?' · '+parts.join(' · '):' · '+(d.device==='Colab GPU'?'云端训练':'本机训练')))}
}
function merged(data,feed,registry=liveCatalog){
 let fresh=structuredClone(data);fresh.runs=fresh.runs.map(localizedMeta);
 const by=new Map(fresh.runs.map(r=>[r.code,r])),meta=new Map((registry?.records||[]).filter(x=>/^fl\d{2,3}-(?:(?:gpu|colab)(?:-r1)?|r1-gpu)$/.test(x.id)).map(x=>[x.id,localizedMeta(x)]));
 // Registration is itself verified by the public relay. Never hide a brand-new run while its score feed is still cached.
 for(const d of meta.values())if(/^A-FL\d{2,3}(?:-R1)?$/.test(d.code)&&!by.has(d.code)){
  const device=d.device==='本机 GPU'?'RTX 4060':d.device;
  const item={...d,code:d.code,id:d.id,title:d.title||d.code,device,steps:0,status:'等待实时同步',nodes:[],periodic:true};
  by.set(item.code,item);fresh.runs.push(item);
  if(d.key)fresh.extra=fresh.extra.filter(x=>x.key!==d.key);
  if(d.base&&Number.isFinite(d.value)&&!fresh.axes[d.base])fresh.axes[d.base]={title:d.base==='research_data'?'训练集规模（独立研究）':d.base,points:[]};
 }

 for(const row of feed?.runs||[]){
   if(row.family!=='FlashLite'||!/^fl\d{2,3}-(?:(?:gpu|colab)(?:-r1)?|r1-gpu)$/.test(row.id)||!/^A-FL\d{2,3}(?:-R1)?$/.test(row.code)||Number(row.code.match(/^A-FL(\d+)/)?.[1])!==Number(row.id.match(/^fl(\d+)/)[1]))continue;
   const d=meta.get(row.id), device=row.device==='本机 GPU'?'RTX 4060':row.device;
   let r=by.get(row.code);
   if(!r){
      // A newly registered real run appears immediately, even before any scoring nodes.
      r={code:row.code,id:row.id,title:d?.title||row.code+' · '+device,number:Number(row.code.match(/^A-FL(\d+)/)?.[1]),status:'排队',steps:0,target_steps:row.target||0,nodes:[],periodic:true,device};
      by.set(row.code,r);fresh.runs.push(r);
   }
   if(r.id&&r.id!==row.id&&r.device!==device)continue; // never mix two different devices' results under one node ID
   if(d){
    for(const k of ['title','category','description','active','active_at','activity_checked_at','key','base','control','number','parameters','width','rows','value','eval_count','target_steps','sample_steps','cfg_scale','periodic','inference_only','comparison_excluded','source_code'])if(d[k]!==undefined)r[k]=d[k];
    if(d.key)fresh.extra=fresh.extra.filter(x=>x.key!==d.key);
    if(d.base&&Number.isFinite(d.value)&&!fresh.axes[d.base])fresh.axes[d.base]={title:d.base==='research_data'?'训练集规模（独立研究）':d.base==='research_capacity'?'参数量（独立研究）':d.base,points:[]};
   }
   r.id=row.id;r.device=device;
   const states={...statusMap,'排队':device==='Colab GPU'?'云端待分配':'排队'};
   let nmap=new Map(r.nodes.map(n=>[n.step+':'+n.variant,n])),metrics=new Map((d?.node_stats||[]).map(x=>[x.s+':'+x.v,x]));
   for(const n of row.nodes){
      const key=n.s+':'+n.v,old=nmap.get(key),m=metrics.get(key)||{};
      if(old&&(old.p!==n.p||old.m!==n.m))continue;
      nmap.set(key,{...old,...Object.fromEntries(['x','cut','sym'].filter(k=>Number.isFinite(m[k])).map(k=>[k,m[k]])),key:r.code+'_'+String(n.s).padStart(6,'0')+'_'+n.v,step:n.s,variant:n.v,p:n.p,m:n.m,hsv:n.h,protocol:n.protocol,images:n.images});
   }
   r.nodes=[...nmap.values()].sort((a,b)=>a.step-b.step||a.variant.localeCompare(b.variant));
   if(row.step>=r.steps||r.code==='A-FL130'&&d?.comparison_excluded===true&&row.status==='历史记录'){r.steps=row.step;r.status=states[row.status]||r.status;}
   r.periodic=true;
 }
 // A verified, separately stopped recovery row makes the predecessor permanently historical, even if an older CDN snapshot arrives.
 const old89=by.get('A-FL89'),recovery89=by.get('A-FL89-R1');
 if(old89&&recovery89?.status==='用户停止'&&recovery89.nodes.some(n=>n.step===8500)){old89.status='历史记录';old89.title='原运行历史 · 最后9500步';old89.category='历史分支';old89.active=false;old89.active_at=0;}
 fresh.runs.sort((a,b)=>Number(a.code.match(/A-FL(\d+)/)?.[1]||0)-Number(b.code.match(/A-FL(\d+)/)?.[1]||0)||a.code.localeCompare(b.code));
 fresh.stamp=feed?'已同步 · '+new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()):'历史快照 '+data.stamp;
 return fresh;
}
function downloadCSV(code){
 if(!db)return;
 const rows=[['run','step','variant','P105','Mixed20','HSV','MSE','color','symmetry','protocol']];
 for(const r of db.runs.filter(r=>!code||r.code===code))for(const n of r.nodes)rows.push([r.code,n.step,n.variant,n.p,n.m,n.hsv,n.x,n.cut,n.sym,n.protocol]);
 const csv=rows.map(row=>row.map(x=>x??'').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));a.download=code?code+'-scores.csv':'flashlite-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function refresh(){
 if(pending)return;pending=true;
 try{
  const suffix='?flashlite='+Math.floor(Date.now()/30000);
  const get=async u=>{try{const r=await fetch(u,{cache:'no-store',signal:AbortSignal.timeout(10000)});return r.ok?await r.json():null}catch{return null}};
  const [branch,reg,arc,sha]=await Promise.all([get(rawFeed+suffix),get(catalogFeed+suffix),get(archiveFeed+suffix),readHead()]);
  if(arc?.schema===1&&Array.isArray(arc.runs))archiveData=archiveMerge(archiveData,arc);
  if(branch?.schema===1)liveScores=mergeScores(liveScores,branch);
  if(reg?.schema===1&&Array.isArray(reg.records))liveCatalog=mergeCatalog(liveCatalog,reg);
  if(sha&&sha!==pinnedRevision){
    const [a,b,c,g]=await Promise.all([get(pinnedBase+sha+'/unified/status.json'),get(pinnedBase+sha+'/unified/catalog.json'),get(pinnedBase+sha+'/unified/archive-status.json'),get(pinnedBase+sha+'/unified/gallery-index.json')]);
     if(g?.schema===1&&g.assets)galleryIndex={...galleryIndex,...g.assets};
    if(c?.schema===1&&Array.isArray(c.runs))archiveData=archiveMerge(archiveData,c);
    if(a?.schema===1){liveScores=mergeScores(liveScores,a);pinnedRevision=sha;window.flashCompare?.update(sha)}
    if(b?.schema===1&&Array.isArray(b.records))liveCatalog=mergeCatalog(liveCatalog,b);
  }
  const snapshots=liveCatalog.records.filter(r=>Number.isInteger(r.step)&&typeof r.status==='string'&&Array.isArray(r.summary_nodes)).map(r=>({id:r.id,code:r.code,family:'FlashLite',device:r.device,status:r.status,step:r.step,target:r.target_steps,nodes:r.summary_nodes}));
  if(snapshots.length)liveScores=mergeScores(liveScores,{schema:1,runs:snapshots});
  if(!liveScores.runs.length&&!liveCatalog.records.length)throw Error('feed');
  receive(merged(staticData,liveScores,liveCatalog));paintArchive();refreshGallery();
 }catch(e){if(!db)receive(merged(staticData,null));$('stamp').textContent='历史评分可用 · 实时同步暂未连接';}
 finally{pending=false}
}
const BUILD='202612310840';
async function checkBuild(){
 try{
  const suffix='?t='+Math.floor(Date.now()/30000);
  const responses=await Promise.allSettled([fetch('version.json'+suffix,{cache:'no-store',signal:AbortSignal.timeout(5000)}),fetch('https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/main/lab/version.json'+suffix,{cache:'no-store',signal:AbortSignal.timeout(5000)})]);
  const versions=[];
  for(const x of responses)if(x.status==='fulfilled'&&x.value.ok){try{const j=await x.value.json();if(/^\d{12}$/.test(j.build))versions.push(j.build)}catch{}}
  const latest=versions.sort().at(-1);
  if(latest&&latest>BUILD){
   const u=new URL(location.href);if(u.searchParams.get('v')===latest&&sessionStorage.getItem('flashliteReloaded')===latest)return;
   sessionStorage.setItem('flashliteReloaded',latest);u.searchParams.set('v',latest);location.replace(u.href)
  }
 }catch{}
}
async function init(){
 let params=new URLSearchParams(location.search),id=params.get('run')||''; const fromOld= /^fl(\d+)-(gpu|cpu|probe|colab)$/.exec(id);
 if(!location.hash&&fromOld)location.hash='A-FL'+fromOld[1]+(fromOld[2]==='cpu'&&fromOld[1]==='03'?'-CPU':'');
 else if(!location.hash&&/^A-FL\d{2,3}(?:-CPU|-R1)?$/.test(id))location.hash=id;
 try{
   const result=await Promise.all(['data.json','scale.json','gallery-index.json','archive-status.json'].map(path=>fetch('view/'+path+'?v=202612310840').then(r=>{if(!r.ok)throw Error(path);return r.json()})));
   [staticData,window.scaleData]=result;galleryIndex=result[2]?.assets||{};archiveData=result[3]?.schema===1?result[3]:{schema:1,runs:[]};
   receive(merged(staticData,null));refreshGallery();refresh();checkBuild();setInterval(refresh,30000);setInterval(checkBuild,60000);
 }catch(e){$('stamp').textContent='读取失败，请刷新';$('app').textContent='暂时无法加载评分。'}
}
init();
