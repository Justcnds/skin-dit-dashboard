'use strict';
window.flashReady=true;window.flashStepsV2=true;
const $=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const fmt=(n,p=3)=>Number.isFinite(n)?n.toFixed(p):'—', best=(r,k)=>{const a=r.nodes.map(n=>n[k]).filter(Number.isFinite);return a.length?Math.max(...a):null};
const weight=v=>({ema:'EMA',ema_mid:'EMA Mid',phema_075:'PhEMA .075',phema_085:'PhEMA .085'}[v]||v);
let db,run,chosen,detail,tab='mixed',revealed='',view='card',page='list',query='',order='id',filter='all',focusKey='',scrollY0=0,sampleQuery='',modalIndex=0;
const sets={mixed:'Mixed20',p105:'P105',pa:'PA-12',cfg1:'P40 · CFG 1.0',cfg25:'P40 · CFG 2.5'};
const label=s=>`<span class="tag ${/中|完成/.test(s)?'live':s==='待重试'?'hot':''}">${esc(s)}</span>`;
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
 if(!next){const back=!!run;run=chosen=detail=null;revealed='';home();if(back)scrollTo(0,scrollY0);return}
 if(!run)scrollY0=scrollY;
 const change=!run||next.code!==run.code;
 if(change){sampleQuery='';revealed='';view='card'}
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
 const all=db.runs.filter(r=>r.status!=='历史'),r=all.find(r=>r.status.endsWith('中'))||all.find(r=>r.status==='云端待分配')||all.find(r=>r.status==='排队')||all.at(-1);
 const scored=all.filter(x=>x.nodes.length),top=scored.slice().sort((a,b)=>best(b,'p')-best(a,'p'))[0];
 const n=all.reduce((a,r)=>a+r.nodes.length,0),complete=all.filter(r=>r.status==='完成').length,eligible=all.flatMap(r=>r.nodes).filter(x=>Math.max(x.p,x.m)>=6).length;
 $('hero').innerHTML=`<div class="hero"><section class="panel"><div class="bar"><span>${label(r.status)}　${link(r,r.code)}</span><small>${esc(r.device||"RTX 4060")}　/　串行</small></div><h1>${esc(r.title)}</h1>
 <progress max="1" value="${r.status==='评测中'?r.nodes.length/(r.eval_count||13):r.steps/(r.target_steps||5000)}"></progress><div class="bar"><span>${r.inference_only?'':r.verified_steps?'训练完成 ':'训练 '}${steps(r)} 步　·　评分 ${r.nodes.length} / ${r.eval_count||13}</span>${link(r,'查看本组 →')}</div>${telemetry(r)}</section>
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
 if(order==='new')rows.reverse();else if(order!=='id')rows.sort((a,b)=>(best(b,order)??-1)-(best(a,order)??-1));
 const body=rows.map(r=>`<tr data-code="${r.code}" class="${r.status.endsWith('中')?'active':''}"><td>${link(r,r.code)}${r.inference_only?'<small>仅采样</small>':r.number?'<small>参数扩展</small>':''}</td><td>${esc(r.title)}</td><td>${label(r.status)}</td><td>${r.inference_only?'复用 '+(r.source_code||'FL16'):r.steps.toLocaleString()}</td><td>${r.nodes.length} / ${r.status==='历史'?r.nodes.length:(r.eval_count||13)}${r.status==='评测中'&&r.scoring_step?'<small>第 '+r.scoring_step.toLocaleString()+' 步权重</small>':''}</td><td class="mint">${fmt(best(r,'p'))}</td><td class="blue">${fmt(best(r,'m'))}</td><td>${window.scaleData?.by?.[r.code]?.server_verified?'云端已核验':r.backup?'已回读':r.backup===null?'历史':'—'}</td><td>${link(r,r.nodes.length?'评分与采样 →':'实验详情 →')}</td></tr>`).join('');
 target.innerHTML=`<p class="sub">点进实验，按步数查看评分和采样。最高均分按两套提示词分别统计，顶部进度不含历史对照。</p><div class="scroll"><table><thead><tr><th>编号</th><th>单项改动</th><th>状态</th><th>已训练步数</th><th>评测进度</th><th>P105 ↑</th><th>Mixed20 ↑</th><th>备份</th><th>详情</th></tr></thead><tbody>${body}</tbody></table>${body?'':'<div class="empty">未找到匹配实验</div>'}</div>`;
}

function graph(){
 let a=run.nodes.filter(n=>n.variant==='ema'&&Number.isFinite(n.p)&&Number.isFinite(n.m)),max=Math.max(1000,run.status==='历史'?run.steps:(run.target_steps||5000));
 let w=520,h=140,xx=t=>33+(t-500)/(max-500)*463,yy=y=>110-(y-2)*100/Math.max(5,Math.ceil(Math.max(...a.map(x=>Math.max(x.p,x.m))))-2);
 return `<div id="plot"><svg role="img" aria-label="普通 EMA 的美学分趋势" viewBox="0 0 520 140">${[2,3,4,5,6,7].map(y=>`<path d="M30 ${yy(y)}H505" stroke="${y===6?'#907553':'#344150'}" stroke-dasharray="3 3"/><text x="8" y="${yy(y)+4}" fill="#a2b1c5" font-size="12">${y}</text>`).join('')}
 ${a.filter(n=>max<=5000||n.step%1000===0).map(n=>`<text x="${xx(n.step)}" y="132" text-anchor="middle" fill="#a2b1c5" font-size="11">${n.step}</text>`).join('')}
 ${['p','m'].map((k,i)=>{let color=i?'#8db9ff':'#68e6bd';return `<polyline stroke="${color}" stroke-width="2.4" fill="none" points="${a.map(n=>xx(n.step)+','+yy(n[k])).join(' ')}"/>${a.map(n=>`<circle data-node="${n.key}" style="cursor:pointer" cx="${xx(n.step)}" cy="${yy(n[k])}" r="${chosen.step===n.step?5:3}" fill="${color}"><title>${n.step} 步 · ${fmt(n[k])}</title></circle>`).join('')}`}).join('')}</svg></div>`
}
function showRun(){
 let ctrl=db.runs.find(r=>r.key===run.control||r.code==='A-'+run.control);
 let top=`<div class="bar"><button data-act="back">← 全部实验</button><select id="switch" aria-label="切换实验">${db.runs.map(r=>`<option value="${r.code}" ${run===r?'selected':''}>${r.code} · ${esc(r.title)}</option>`).join('')}</select></div>
 <div class="tools">${label(run.status)}　${run.code}　<span id="runStep">${steps(run)}</span> 步　${ctrl?'对照 '+link(ctrl,ctrl.code):''}<h1>${esc(run.title)}</h1></div>`;
 top+='<div id="measure">'+telemetry(run)+'</div>';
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
 $('app').innerHTML=top+`<section class="panel"><p>${run.periodic?'每500步保存后立即评分并同步云端，当前尚无已完成评测节点。':'当前尚无已完成评测节点。'}</p><progress id="trainProgress" value="${run.steps}" max="${run.target_steps||5000}"></progress>每 500 步保存 · ${run.target_steps===10000?'20 个 EMA 节点 · 5000 和 10000 步各另测 3 种权重':'10 个 EMA 节点 · 末步另测 3 种权重'}</section>`;return}
 let n=chosen;
 $('app').innerHTML=top+`<div class="hero"><div class="panel"><div class="bar"><h2>评分趋势</h2><small>普通 EMA　<span class="mint">● P105</span>　<span class="blue">● Mixed20</span></small></div>${graph()}</div>
 <div class="panel"><div class="bar"><h2>选择采样节点</h2><small>${run.nodes.length} 组可用</small></div><div class="row tabs">${run.nodes.filter(x=>x.variant==='ema').map(x=>btn(x.step,'node:'+x.key,n.key===x.key)).join('')}</div><small>其他权重</small><div class="row tabs">${run.nodes.filter(x=>x.variant!=='ema').map(x=>btn((run.target_steps===10000?x.step+' · ':'')+weight(x.variant),'node:'+x.key,n.key===x.key)).join('')||'尚未完成'}</div></div></div>
 <div class="bar tools"><h2>${n.step} 步 · ${weight(n.variant)}</h2></div>
 ${stats([['P105 均分',fmt(n.p)],['Mixed20 均分',fmt(n.m)],['验证 MSE',fmt(n.x,5)],['跨面色差',fmt(n.cut,2)],['对称差',fmt(n.sym,4)],['HSV 区域检查',Number.isFinite(n.hsv)?fmt(n.hsv,1)+'%':'—']])}
 <details><summary style="cursor:pointer">查看全部节点分数 · 点击任意一行切换</summary><div class="scroll tabs"><table><thead><tr><th>步数</th><th>权重</th><th>P105</th><th>Mixed20</th><th>MSE</th><th>跨面色差</th><th>对称差</th><th>HSV</th></tr></thead><tbody>${run.nodes.map(x=>`<tr style="cursor:pointer" data-node="${x.key}" class="${n.key===x.key?'open':''}"><td>${x.step}</td><td>${weight(x.variant)}</td><td class="mint">${fmt(x.p)}</td><td class="blue">${fmt(x.m)}</td><td>${fmt(x.x,5)}</td><td>${fmt(x.cut,2)}</td><td>${fmt(x.sym,4)}</td><td>${Number.isFinite(x.hsv)?fmt(x.hsv,1)+'%':'—'}</td></tr>`).join('')}</tbody></table></div></details>
 <section id="samples" class="tools">正在读取提示词…</section>`;
 showSamples(null)
}

function showSamples(d){
 const k=chosen?.step, g=gallery[run.id];
 let url=g?.[k];
 let snippet='';
 // Existing publicly published galleries only; a historical CPU thumbnail cannot represent local GPU runs or a different variant.
 if(url&&chosen.variant==='ema'){const src='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/'+url[0]+'/'+url[1];snippet=`<a class="btn" target="_blank" rel="noopener" href="${esc(src)}">打开既有公开图集 ↗</a>`;}
 $('samples').innerHTML=`<div class="bar"><h2>采样效果与提示词</h2><small>${chosen.images?chosen.images+' 张 / 节点':'历史评测'}</small></div><p class="note">公开版可查看实际评分与趋势。未公开的采样原图、完整提示词、权重和训练日志仅留在原私有档案。</p>${snippet}`;
}
let gallery={}, staticData, pending=false, liveRev=null;
const rawFeed='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/status.json';
const statusMap={'已完成':'完成','已结束':'已停止','历史记录':'历史','已归档':'已归档','等待云端':'云端待分配','等待重试':'待重试','排队':'云端待分配','快照':'训练快照','评测中':'评测中','训练中':'训练中','其他':'训练快照'};
function merged(data,feed){
 let fresh=structuredClone(data);
 const by=new Map(fresh.runs.map(r=>[r.code,r]));
 for(const row of feed?.runs||[]){
   if(row.family!=='FlashLite'||!/^fl(?:86-gpu|(?:8[789]|9[012])-colab)$/.test(row.id))continue;
   let r=by.get(row.code); if(!r)continue;
   let nmap=new Map(r.nodes.map(n=>[n.step+':'+n.variant,n]));
   for(const n of row.nodes){
      const key=n.s+':'+n.v,old=nmap.get(key);
      if(old&&(old.p!==n.p||old.m!==n.m))continue;
      nmap.set(key,{...old,key:r.code+'_'+String(n.s).padStart(6,'0')+'_'+n.v,step:n.s,variant:n.v,p:n.p,m:n.m,hsv:n.h,protocol:n.protocol,images:n.images});
   }
   r.nodes=[...nmap.values()].sort((a,b)=>a.step-b.step||a.variant.localeCompare(b.variant));
   if(row.step>=r.steps){r.steps=row.step;r.status=statusMap[row.status]||r.status;}
   if(row.device==='Colab GPU')r.device='Colab GPU';
   r.periodic=true;
 }
 fresh.stamp=feed?'已同步 · '+new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()):'历史快照 '+data.stamp;
 return fresh;
}
function downloadCSV(){
 if(!db)return;
 const rows=[['run','step','variant','P105','Mixed20','HSV','MSE','color','symmetry','protocol']];
 for(const r of db.runs)for(const n of r.nodes)rows.push([r.code,n.step,n.variant,n.p,n.m,n.hsv,n.x,n.cut,n.sym,n.protocol]);
 const csv=rows.map(row=>row.map(x=>x??'').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));a.download='flashlite-results.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
document.onchange=e=>{if(e.target.id==='switch')location.hash=e.target.value};
document.onclick=async e=>{
 const t=e.target.closest('[data-act],[data-node],[data-code],#csvLink');if(!t)return;
 if(t.id==='csvLink'){if(db){e.preventDefault();downloadCSV()}return}
 if(t.dataset.code){if(!e.target.closest('a'))location.hash=t.dataset.code;return}
 let [op,x]=(t.dataset.act||'node:'+t.dataset.node).split(':');
 if(op==='node'&&run&&x){location.hash=[run.code,x].join('/')}
 else if(op==='back')location.hash='';
 else if(['list','matrix','reserve'].includes(op)){e.preventDefault();page=op;query='';if(run){location.hash='';return}home()}
};
async function refresh(){
 if(pending)return;pending=true;
 try{
 const response=await fetch(rawFeed+'?flashlite='+Math.floor(Date.now()/30000),{cache:'no-store'});
 if(!response.ok)throw Error('feed');
 const feed=await response.json();if(feed.schema!==1)throw Error('schema');
 receive(merged(staticData,feed));
 }catch(e){if(!db)receive(merged(staticData,null));$('stamp').textContent='历史评分可用 · 实时同步暂未连接';}
 finally{pending=false}
}
async function init(){
 let params=new URLSearchParams(location.search),id=params.get('run')||''; const fromOld= /^fl(\d+)-(gpu|cpu|probe|colab)$/.exec(id);
 if(!location.hash&&fromOld)location.hash='A-FL'+fromOld[1]+(fromOld[2]==='cpu'&&fromOld[1]==='03'?'-CPU':'');
 else if(!location.hash&&/^A-FL\d{2,3}(?:-CPU)?$/.test(id))location.hash=id;
 try{
   const result=await Promise.all(['data.json','scale.json','gallery.json'].map(path=>fetch('view/'+path).then(r=>{if(!r.ok)throw Error(path);return r.json()})));
   [staticData,window.scaleData,gallery]=result;
   receive(merged(staticData,null));refresh();setInterval(refresh,30000);
 }catch(e){$('stamp').textContent='读取失败，请刷新';$('app').textContent='暂时无法加载评分。'}
}
init();
