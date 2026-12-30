'use strict';
const $=id=>document.getElementById(id), el=(n,t,cl)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;if(cl)e.className=cl;return e;};
const q=new URLSearchParams(location.search), cats=['全部','Flagship','Flash','FlashLite','历史 V'];
const feed='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/dashboard-live/unified/status.json';
const rawBase='https://raw.githubusercontent.com/Justcnds/skin-dit-dashboard/';
const key=r=>r.id, num=x=>Number.isFinite(x), score=x=>num(x)?x.toFixed(3):'—', byStep=(a,b)=>a.s-b.s||a.v.localeCompare(b.v);
const labels={ema:'EMA',ema_mid:'EMA Mid',phema_075:'PhEMA .75',phema_085:'PhEMA .85',swa:'SWA',legacy:'历史权重',raw:'Raw'};
const seriesColors=['#72e6ba','#88b9ff','#f1c57e','#dca6ef'];
let history=[],live={},map=new Map(),gallery={},family=cats.includes(q.get('family'))?q.get('family'):'全部',selected=q.get('id')||'',picked=q.get('run')||'',comparison='',refreshing=false,lastGood='';
const runEl=r=>r.code+' · '+r.device+(r.family==='Flash'?' · '+r.id.split('-').slice(-1)[0]:'');
const fNum=x=>Number.isFinite(x)?x.toLocaleString('zh-CN'):'—';
// Preserve the existing public Flagship + Flash live stream without copying its prompts, logs or images.
const oldAlias = {"54cc749e091c": "flash-1", "ac9cbf16f558": "flash-2", "e5f9cd9bb908": "flash-3", "5ea63b521be3": "flash-4", "99fdb9546f19": "flash-5", "3478d2353d2d": "flash-6"};
let upstream={},upstreamAt=0;
async function shortId(v){const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));return [...digest].slice(0,6).map(n=>n.toString(16).padStart(2,'0')).join('');}
const bounded=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max?v:null;
function shortNodes(list){const arr=[];for(const m of Array.isArray(list)?list:[]){const s=m?.step,p=bounded(m?.aesthetic_avg,10),x=bounded(m?.mixed20_avg,10);if(!Number.isInteger(s)||s<=0||s>1e7||(p==null&&x==null))continue;arr.push({s,v:m.is_swa?'swa':/ema/i.test(m.name||'')?'ema':'legacy',p,m:x,h:null,protocol:'legacy',images:null});}return arr;}
async function refreshOld(){if(Date.now()-upstreamAt<120000)return;upstreamAt=Date.now();try{const u=(await get(rawBase+'dashboard-live/live-status.json?v='+Math.floor(Date.now()/120000),11000)).obj;const source=[[u,false],...(Array.isArray(u.flash_runs)?u.flash_runs.slice(0,200).map(r=>[r,true]):[])],out={};
 for(const[r,flash]of source){const m=(flash?/^af(\d{1,3})_[A-Za-z0-9_-]+$/:/^a(\d{2,3})_[A-Za-z0-9_-]+$/).exec(String(r?.name||''));if(!m||!Number.isInteger(r.step)||r.step<0||!Number.isInteger(r.max_steps)||r.max_steps<r.step)continue;
 const sh=await shortId(r.name),id=flash?(oldAlias[sh]||'flash-x'+sh):'flag-'+m[1];out[id]={id,code:(flash?'A-F':'A0.')+m[1].padStart(2,'0'),family:flash?'Flash':'Flagship',device:flash?'历史本机':'历史云端',status:({stopped:'已结束',complete:'已完成',done:'已完成',training:'训练中',scoring:'评测中'}[r.phase]||'快照'),step:r.step,target:r.max_steps,nodes:shortNodes(r.eval_metrics)};
 }upstream=out;combine();
 }catch(_){/* Keep the already-verified snapshot if the original public source is unavailable. */}}

function changeURL(){const u=new URL(location.href);u.searchParams.set('family',family);if(selected)u.searchParams.set('id',selected);u.searchParams.delete('run');window.history.replaceState(null,'',u)}
function safe(o){if(!o||o.schema!==1||!Array.isArray(o.runs))throw Error('索引格式错误');return o.runs.filter(r=>r&&typeof r.id==='string'&&/^[a-z0-9-]{2,40}$/.test(r.id)&&cats.includes(r.family)&&Array.isArray(r.nodes));}
function combine(){
 map=new Map(history.map(r=>[key(r),r]));for(const r of [...Object.values(upstream),...Object.values(live)]){const old=map.get(r.id);if(!old){if(upstream[r.id])map.set(r.id,r);continue;}if(old.code!==r.code||old.family!==r.family)continue;
  const nodes=new Map(old.nodes.map(n=>[n.s+':'+n.v,n]));for(const x of r.nodes)nodes.set(x.s+':'+x.v,x);
  const newer=(r.step||0)>=(old.step||0);map.set(r.id,{...(newer?r:old),nodes:[...nodes.values()].sort(byStep)});}
 const a=[...map.values()];$('tRuns').textContent=fNum(a.length);$('tVersions').textContent=fNum(new Set(a.filter(r=>r.family==='FlashLite').map(r=>r.code)).size);
 $('tNodes').textContent=fNum(a.reduce((s,r)=>s+r.nodes.length,0));
 if(!selected||!map.has(selected)){const exact=picked&&a.find(r=>r.code.toLowerCase()===picked.toLowerCase()&&(!q.get('device')||r.device===q.get('device'))); const scoped=a.filter(r=>family==='全部'||r.family===family);selected=exact?.id||scoped.find(r=>r.status==='训练中')?.id||scoped[0]?.id||'';}
 renderList(false);detail(false);
}
function rank(r){const order={'训练中':0,'评测中':1,'等待重试':2,'已完成':3,'等待云端':4,'排队':5,'已结束':6,'快照':7,'历史记录':8,'仅短测':9};return order[r.status]??8}
function rows(){const f=$('q').value.trim().toLowerCase(),s=$('state').value;return [...map.values()].filter(r=>(family==='全部'||r.family===family)&&(!f||[r.code,r.family,r.id,r.device].join(' ').toLowerCase().includes(f))&&
 (s==='all'||(s==='scored'&&r.nodes.length)||(s==='pending'&&/等待|排队/.test(r.status))||(s==='active'&&/训练中|评测中/.test(r.status))||(s==='finished'&&/已完成|已结束/.test(r.status))||(s==='probe'&&r.status==='仅短测'))).sort((a,b)=>rank(a)-rank(b)||b.code.localeCompare(a.code,undefined,{numeric:true})||a.id.localeCompare(b.id))}
function renderList(adjust=true){const a=rows(),root=$('list'),scroll=root.scrollTop;
 if(adjust&&a.length&&!a.some(x=>x.id===selected)){selected=a[0].id;comparison='';}
 $('found').textContent=a.length+' 条';const ff=$('families');ff.replaceChildren(...cats.map(c=>{const b=el('button',c);b.setAttribute('aria-pressed',c===family);b.onclick=()=>{family=c;renderList();detail();changeURL()};return b;}));
 root.replaceChildren(...a.map(r=>{const b=el('button',null,'run');b.dataset.id=r.id;b.setAttribute('aria-pressed',r.id===selected);b.append(el('strong',r.code),el('small',(r.family==='Flash'?'记录 '+r.id.split('-').slice(-1)[0]+' · ':'')+r.device+' · '+r.status+' · '+fNum(r.step)+' 步'));b.onclick=()=>{selected=r.id;comparison='';$('weight').value='all';changeURL();renderList(false);detail();if(matchMedia('(max-width:620px)').matches)$('detail').scrollIntoView({block:'start'})};return b;}));if(!a.length)root.append(el('div','没有匹配的实验。','empty'));root.scrollTop=scroll;
}
function variantPoints(r){const primary=r.nodes.filter(n=>n.v==='ema');return(primary.length?primary:r.nodes.filter(n=>n.v==='legacy')).sort(byStep);}
function match(a,b){const bidx=new Map(variantPoints(b).map(n=>[n.s+':'+n.v+':'+n.protocol,n]));const pairs=[];for(const n of variantPoints(a)){if(n.protocol==='legacy'||!n.images)continue;const m=bidx.get(n.s+':'+n.v+':'+n.protocol);if(m&&n.images===m.images)pairs.push([n,m]);}return pairs;}
function svgplot(lines){const root=$('chart');root.replaceChildren();const data=lines.flatMap(line=>line.values);if(!data.length){root.append(el('div','还没有可绘制的评分。','empty'));return;}const NS='http://www.w3.org/2000/svg',add=(p,n,attrs,txt)=>{const x=document.createElementNS(NS,n);for(const[k,v]of Object.entries(attrs))x.setAttribute(k,String(v));if(txt)x.textContent=txt;p.append(x);return x;};
 const svg=add(root,'svg',{viewBox:'0 0 640 196',role:'img','aria-label':'按训练步数显示实际自动评测分数'}), xmax=Math.max(...data.map(o=>o[0])),xmin=Math.min(...data.map(o=>o[0])),ys=data.map(o=>o[1]);const ymin=Math.max(0,Math.floor(Math.min(...ys)-0.15)),ymax=Math.min(10,Math.max(ymin+1,Math.ceil(Math.max(...ys)+.15))),X=x=>45+(xmin===xmax?.5:(x-xmin)/(xmax-xmin))*560,Y=y=>161-(y-ymin)/(ymax-ymin)*142;
 for(let i=0;i<5;i++){const y=ymin+(ymax-ymin)*i/4,cy=Y(y);add(svg,'line',{x1:45,x2:605,y1:cy,y2:cy,stroke:'#354352'});add(svg,'text',{x:30,y:cy+4,fill:'#a2b2c4','font-size':10,'text-anchor':'end'},y.toFixed(1));}
 for(const v of new Set([xmin,xmax]))add(svg,'text',{x:X(v),y:184,fill:'#a2b2c4','font-size':11,'text-anchor':'middle'},v+' 步');
 for(const line of lines){const pts=line.values;add(svg,'polyline',{points:pts.map(([x,y])=>X(x)+','+Y(y)).join(' '),fill:'none',stroke:line.color,'stroke-width':2.7,'stroke-dasharray':line.dash?'5 3':''});for(const[x,y]of pts){const c=add(svg,'circle',{cx:X(x),cy:Y(y),r:3,fill:line.color});add(c,'title',{},line.name+' · '+x+' 步：'+score(y));}}}
function chart(r){const other=map.get(comparison);let a=variantPoints(r),b=[];if(other){const pairs=match(r,other);a=pairs.map(x=>x[0]);b=pairs.map(x=>x[1]);$('compareNote').textContent='重合的同协议节点：'+pairs.length+' 个。本图不把不同评测协议或权重混在一起。';}
 else $('compareNote').textContent=r.nodes.some(n=>n.protocol==='legacy')?'历史节点缺少可核对的完整协议，不作为跨模型同分基准。':'横轴为实测节点的训练步数，纵轴为自动评分（满分 10）。';
 const make=(group,run,base)=>['p','m'].map((m,i)=>({name:(other?run.code+' ':'')+(i?'Mixed20':'P105'),color:seriesColors[base+i],dash:base>0,values:group.filter(n=>num(n[m])).map(n=>[n.s,n[m]])}));
 const ls=[...make(a,r,0),...(other?make(b,other,2):[])];$('legend').replaceChildren(...ls.map(x=>{let v=el('span'),sq=el('i');sq.style.background=x.color;v.append(sq,document.createTextNode(x.name));return v}));svgplot(ls);}
function galleryLink(id,s){const p=gallery[id]?.[String(s)];if(!p||!['main','dashboard-live'].includes(p[0])||!p[1]||p[1].includes('..')||!/^(web_samples|flash_samples|live_samples|flashlite_samples)\/[A-Za-z0-9_.\/-]+\.png$/.test(p[1]))return null;
 return p[0]==='main'?new URL('../'+p[1],location.href).href:rawBase+'dashboard-live/'+p[1];}
function detail(reset=true){const r=map.get(selected);if(!r)return;$('selName').textContent=r.code;$('selStatus').textContent=r.status;$('selMeta').textContent=r.family+' / '+r.device+(r.family==='Flash'?' / 记录 '+r.id.split('-').slice(-1)[0]:'');$('steps').textContent=fNum(r.step)+' / '+fNum(r.target);
 let x=r.nodes.filter(n=>n.v==='ema').sort(byStep).at(-1);$('latest').textContent=x?score(x.p)+' / '+score(x.m)+'（'+fNum(x.s)+' 步）':'—';
 $('bar').style.width=(r.target?Math.min(100,(r.step||0)*100/r.target):0)+'%';const sel=$('compare'),choices=[...map.values()].filter(o=>o.id!==r.id&&r.nodes.length&&o.nodes.length&&match(r,o).length);choices.sort((a,b)=>b.code.localeCompare(a.code,undefined,{numeric:true}));sel.replaceChildren(new Option('不对比',''),...choices.map(t=>new Option(runEl(t),t.id)));if(!choices.some(t=>t.id===comparison))comparison='';sel.value=comparison;sel.disabled=!choices.length;chart(r);
 const list=r.nodes.filter(n=>$('weight').value==='all'||n.v===$('weight').value).sort((a,b)=>b.s-a.s||a.v.localeCompare(b.v));const tr=list.map(n=>{const row=el('tr');[fNum(n.s),labels[n.v]||n.v,score(n.p),score(n.m)].forEach(x=>row.append(el('td',x)));const cell=el('td'),url=galleryLink(r.id,n.s);if(url){const a=el('a','查看 3D');a.href=url;a.target='_blank';a.rel='noopener noreferrer';cell.append(a)}else{cell.textContent='—'}row.append(cell);return row;});if(!tr.length){const row=el('tr'),td=el('td','暂无此类已完成评测');td.colSpan=5;row.append(td);tr.push(row);}$('nodeRows').replaceChildren(...tr);
 const has=!!gallery[r.id];$('sourceNote').textContent=(has?'「查看 3D」沿用原站已公开的图。':'此版本没有可链接的既有公开图。')+(r.status==='仅短测'?' 仅做速度探测，没有正式训练权重。':'');}
async function get(url,timeout){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const r=await fetch(url,{cache:'no-store',signal:controller.signal,referrerPolicy:'no-referrer'});if(!r.ok)throw Error(r.status);return{obj:await r.json(),at:r.headers.get('last-modified')};}finally{clearTimeout(timer);}}
async function refresh(){if(refreshing)return;refreshing=true;$('refresh').disabled=true;
 try{if(!history.length){const b=await get('./history.json',10000);history=safe(b.obj);combine();$('fresh').textContent='历史已载入';get('./existing-gallery.json',8000).then(x=>{gallery=x.obj;detail(false)}).catch(()=>{});}
 refreshOld();const at=new Date();const fetched=await get(feed+'?v='+Math.floor(at.getTime()/30000),8500);for(const r of safe(fetched.obj))live[r.id]=r;combine();lastGood=at.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});$('fresh').textContent='已检查 '+lastGood;
 }catch(err){$('fresh').textContent=history.length?(lastGood?'保留 '+lastGood+' 的数据':'已载入历史，实时源暂未连接'):'未能载入，点刷新重试';}finally{refreshing=false;$('refresh').disabled=false;}}
$('refresh').onclick=refresh;$('q').oninput=()=>{renderList();detail();};$('state').onchange=()=>{renderList();detail();};$('compare').onchange=e=>{comparison=e.target.value;detail(false)};$('weight').onchange=()=>detail(false);refresh();setInterval(()=>{if(!document.hidden)refresh()},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
