import {readRuns} from './run-data.mjs?rev=5';

// Read-only access to a local tracking server. No credentials, remote hosts,
// dynamic API paths or result data in URLs other than an explicit Run ID.
const origins = ['http://127.0.0.1:5000','http://127.0.0.1:5505'];
const maxBytes = 4*1024*1024;
const isNum=Number.isFinite;
const fmt=(v,n=2)=>isNum(v)?v.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n}):'—';
const idOK=x=>/^[a-f0-9]{32}$/.test(x);
const expOK=x=>/^\d{1,32}$/.test(x);
const sourceKey=r=>r.runId?'r:'+r.runId:'j:'+r.params.profile+':'+r.job;
const stateLabel={recorded:'기록 완료',not_configured:'저장 미설정',failed:'기록 실패',disabled:'기록 안 함',unknown:'상태 미제공',imported:'MLflow 기록'};
const metrics=[
 ['output_tps','출력 처리량','tok/s',2],
 ['ttft_p95_s','첫 토큰 지연 p95','초',3],['itl_p95_ms','토큰 간격 p95','ms',2],
 ['e2el_p95_s','전체 응답 p95','초',3],['gpu_j_per_output_token','GPU 에너지','J/token',3],
 ['output_tps_per_gpu','GPU당 처리량','tok/s',2],['tpot_p95_ms','출력 토큰당 시간 p95','ms',2],
 ['ttft_ms_p99','첫 토큰 지연 p99','ms',1],['e2el_ms_p99','전체 응답 p99','ms',1],
 ...['A','B'].flatMap(n=>[['power_w','평균 GPU 전력','W',2],['hbm_peak_gib','최대 HBM','GiB',2],['cpu_cores','평균 CPU','코어',2]].map(([k,t,...rest])=>['summary/'+n+'/'+k,n+' 노드 '+t,...rest])),
 ['requests','성공 요청','건',0],['errors','오류','건',0],['measured_s','측정 시간','초',2]
];
const publicMetrics=[metrics[0],['p90_ttft','첫 토큰 지연 p90','ms',2],['p90_tpot','출력 토큰당 시간 p90','ms',2],['p90_e2el','전체 응답 p90','초',3],['mean_qps','평균 요청 처리량','req/s',3]];
function publicRows(db){
 const priority=[450337,448172];
 const rank=r=>priority.includes(r.id)?priority.indexOf(r.id):2;
 return [...db.runs].sort((a,b)=>rank(a)-rank(b)||a.model.localeCompare(b.model)).map(r=>{
  const id=r.id,s=db.scores[id];
  if(!r||!s?.metrics)return null;
  const m=Object.fromEntries(s.metrics.map(x=>[x.key,Number(String(x.value).replaceAll(',',''))]));
  return {...r,source:'public',name:r.engine+' / '+r.model+' / '+r.gpu+' #'+id,metrics:{...m,output_tps:m.output_tput_tps},
   params:{clients:r.clients,nodes:r.nodes,precision:r.precision,host:r.host,transfer:r.transfer,dataset:r.dataset}};
 }).filter(Boolean);
}
const paths={trend:'M3 18V5m0 13h18M6 14l5-5 4 3 6-7M17 5h4v4',db:'M4 6c0-4 16-4 16 0S4 10 4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',files:'M4 15v5h16v-5M12 15V3m-5 5 5-5 5 5',swap:'M3 7h17l-4-4M21 17H4l4 4',lock:'M6 10H4v11h16V10H6m1 0V7a5 5 0 1 1 10 0v3m-5 4v3'};
export const glyph=k=>`<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${paths[k]}"/></svg></span>`;
async function readServer(base,query){
 if(!origins.includes(base)||(!idOK(query)&&!expOK(query)))throw Error();
 const single=idOK(query);
 const res=await fetch(base+'/api/2.0/mlflow/runs/'+(single?'get?run_id='+query:'search'),{
   method:single?'GET':'POST',mode:'cors',cache:'no-store',credentials:'omit',redirect:'error',
   referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),
   ...(single?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify({
     experiment_ids:[query],filter:"attributes.status = 'FINISHED'",order_by:['attributes.start_time DESC'],max_results:50})})
 });
 if(!res.ok||!res.body||Number(res.headers.get('content-length'))>maxBytes)throw Error();
 const reader=res.body.getReader(), decoder=new TextDecoder();
 let raw='',size=0;
 for(;;){
   const chunk=await reader.read();
   if(chunk.done)break;
   if((size+=chunk.value.byteLength)>maxBytes){await reader.cancel();throw Error()}
   raw+=decoder.decode(chunk.value,{stream:true});
 }
 const rows=readRuns(JSON.parse(raw+decoder.decode()));
 return rows.filter(r=>r.source==='mlflow'&&(single?r.runId===query:r.experimentId===query)).map(r=>({...r,base}));
}
export function trackingView({esc,btn,modal,toast,header,go,getDB,redraw}){
 let rows=[],left=0,right=1,showPublic=true,selectedBase=origins[0],epoch=0;
 const button=(a,t,v='',c='btn sm')=>btn('mf-'+a,t,v,c);
 function merge(list){
   for(const row of list.slice(0,50).reverse()){
     const key=sourceKey(row), old=rows.find(x=>sourceKey(x)===key);
     const keep=old?.base&&!row.base?old:row;
     rows=[keep,...rows.filter(x=>sourceKey(x)!==key)].slice(0,50);
   }
   showPublic=false;left=0;right=1;
 }
 function takeResult(data){
   const list=readRuns(data);
   if(!list.length){toast('완료된 성능 측정 결과만 비교할 수 있습니다.');return}
   merge(list);go('mlflow');
 }
 function loadModal(runId=''){
   const byId=idOK(runId);
   modal('MLflow에서 불러오기',`<div class="mf-connect">
    <p>이 PC에서 접근할 수 있는 MLflow를 조회합니다. 서버에 새 실험을 기록하지 않습니다.</p>
    <label class="field"><span>로컬 Tracking Server</span><select id="mf-host">${origins.map(s=>`<option ${selectedBase===s?'selected':''}>${s}</option>`).join('')}</select></label>
    <label class="field"><span>Experiment ID 또는 Run ID</span><input autocomplete="off" id="mf-id" placeholder="Experiment ID 또는 32자리 Run ID" maxlength="32" value="${byId?runId:''}"></label>
    <p class="mini">Experiment ID로 최근 완료된 실행을 최대 50건 조회합니다. 32자리 Run ID를 넣으면 한 건만 조회합니다.</p>
    <p id="mf-response" role="status" class="mf-feedback"></p>
    <div class="actions">${button('query','실험 조회','','btn primary')}${button('files','JSON으로 열기','','btn')}</div>
    <details class="mf-help"><summary>접속이 어려운 경우</summary><p>러너의 저장 설정과 이 PC의 조회 경로는 별개입니다. 로컬 포트 연결, 브라우저의 로컬 네트워크 권한과 서버에서 허용한 출처를 확인하세요. 이 페이지의 출처는 <code>${esc(location.origin)}</code>입니다.</p>
    <p>인증이 필요한 서버는 기존 MLflow에서 결과를 확인하거나 승인된 집계 JSON을 여세요. 이 화면은 토큰과 쿠키를 보내지 않습니다.</p></details></div>`);
   document.getElementById('mf-id').focus()
 }
 async function query(b){
   const host=document.getElementById('mf-host').value;
   const id=document.getElementById('mf-id').value.trim().toLowerCase();
   const msg=document.getElementById('mf-response'),dialog=document.getElementById('dialog');
   if(!expOK(id)&&!idOK(id)){msg.textContent='숫자 Experiment ID 또는 32자리 16진수 Run ID를 입력하세요.';return}
   b.disabled=true;msg.textContent='조회 중…';
   const stamp=++epoch;
   try{
     const list=await readServer(host,id);
     if(stamp!==epoch||!dialog.open||!b.isConnected)return;
     if(!list.length){msg.textContent='지원하는 추론 지표가 있는 완료 기록을 찾지 못했습니다.';return}
     selectedBase=host;merge(list);go('mlflow');toast('MLflow에서 '+list.length+'건을 불러왔습니다.');
   }catch{msg.textContent='조회할 수 없습니다. ID와 로컬 포트 연결을 확인하거나 JSON 파일을 열어 주세요.'}
   finally{b.disabled=false}
 }
 async function loadFiles(files){
   if(!files?.length)return;
   if(files.length>50||Array.from(files).reduce((s,f)=>s+f.size,0)>maxBytes){
     toast('한 번에 최대 50개, 합계 4 MB까지 선택하세요.');return
   }
   const list=[],stamp=++epoch;let ignored=0;
   for(const file of files){
     try{const runs=readRuns(JSON.parse(await file.text()));if(!runs.length)ignored++;list.push(...runs.slice(0,50))}
     catch{ignored++}
   }
   if(stamp!==epoch)return;
   if(!list.length){toast('성공한 AgentX 집계 또는 추론 지표가 있는 MLflow JSON을 선택하세요.');return}
   merge(list);go('mlflow');
   toast('현재 탭에 '+rows.length+'건'+(ignored?' · 지원하지 않는 파일 '+ignored+'개 제외':'')+(list.length>50?' · 첫 50건만 사용':''));
 }
 function card(r,i,pool){
   const pub=r.source==='public';
   const title=`<select id="mf-pick-${i}" aria-label="${i?'비교':'기준'} 실험">${pool.map((x,n)=>`<option value="${n}" ${x===r?'selected':''}>${esc(x.name)}${x.runId?' / '+x.runId.slice(0,8):''}</option>`).join('')}</select>`;
   const id=r.runId;
   const details=[r.workload,pub?r.precision:r.model,pub?r.activeGpus+' GPU':r.gpu,pub?'동시성 '+fmt(r.clients,0):r.engine,r.duration?r.duration+'초':''].filter(Boolean).map(esc).join(' · ');
   const mlLink=origins.includes(r.base)&&idOK(id)&&expOK(r.experimentId)?
     `<a href="${r.base}/#/experiments/${r.experimentId}/runs/${id}" target="_blank" rel="noopener noreferrer">MLflow 열기 ↗</a>`:'';
   const info=pub?`<span>#${r.id} · ${esc(r.date)}</span>${btn('pick','실측 설정 보기 ›',r.id,'textbtn','data-group="runs"')}`:
    `<span>${r.job?'Slurm #'+r.job+' · ':''}${stateLabel[r.status]||'상태 미제공'}</span>
    ${id?button('copy','Run ID 복사',id,'textbtn'):''}${mlLink|| (id?button('connect','Run 조회',id,'textbtn'):'')}`;
   return `<div class="mf-card mf-${i}"><div class="mf-selected"><span>${i?'B':'A'}</span>${title}</div><p>${details||'실행 설정 미제공'}</p><div class="mf-links">${info}</div></div>`
 }
 function report(a,b){
   const pub=a.source==='public', active=(pub?publicMetrics:metrics).filter(([k])=>[a,b].some(x=>isNum(x?.metrics[k])));
   const keys=[['workload','벤치마크'],['model','모델'],['gpu','GPU'],['activeGpus','사용 GPU 수'],['engine','엔진'],['precision','정밀도'],['nodes','노드'],['router','라우터'],['host','호스트 KV'],['transfer','전송'],['dataset','데이터셋'],['clients','동시성'],['tp','TP'],['ep','EP'],['duration','요청 전송 시간(초)'],['variant','계측 모드'],['date','공개 실측일'],['agentx','AgentX 버전']];
   const fields=keys.map(([k,t])=>[t,a[k]||a.params[k],b?.[k]||b?.params[k]]).filter(([,l,r])=>l||r);
   const diff=fields.filter(([,l,r])=>b&&l&&r&&String(l)!==String(r));
   const warning=pub?'공개 실측입니다. '+(diff.length?'비교 조건 중 '+diff.map(([k])=>k).join(', ')+' 항목이 다릅니다. ':'')+'단일 요인의 효과로 해석하지 마세요.':
    b?(diff.length?'설정 차이 · '+diff.map(([k])=>k).join(', '):'표시된 항목에서 확인된 차이가 없습니다. 부하와 이미지 버전은 원본에서 대조하세요.'):'두 번째 결과를 불러오면 변화율을 볼 수 있습니다.';
   const lines=active.map(([k,title,unit,d])=>{
    const l=a.metrics[k],r=b?.metrics[k],base=Math.max(l||0,r||0),delta=isNum(l)&&isNum(r)&&l>0?(r/l-1)*100:null;
    const bar=(v,n)=>`<div class="mf-bar mf-${n}">${isNum(v)?`<i style="width:${base?Math.max(0,Math.min(100,v/base*100)):0}%"></i>`:''}</div>`;
    const change=isNum(delta)?(delta>0?'+':'')+fmt(delta,1)+'%':'—';
    return `<div class="mf-data"><span>${title} <small>${unit}</small></span><b>${fmt(l,d)}</b><div class="mf-bars" aria-hidden="true">${bar(l,0)}${bar(r,1)}</div><b>${fmt(r,d)}</b><strong>${change}</strong></div>`;
   }).join('');
   return `<p class="mf-caution">${esc(warning)}</p>
     <div class="mf-list"><div class="mf-data mf-colhead"><span>지표</span><b>기준 A</b><span class="mf-bars">항목별 상대 크기</span><b>비교 B</b><strong>B의 변화율</strong></div>${lines}</div>
     <p class="mini mf-note">변화율은 (B − A) / A입니다. 각 행의 긴 막대가 두 값 중 큰 값입니다. 누락값은 — 로 표시합니다.</p>
     <details class="mf-settings" ${pub||diff.length?'open':''}><summary>실험 설정 대조</summary><div class="mf-settingslist"><div><span>항목</span><b>기준 A</b><b>비교 B</b></div>
     ${fields.map(([t,l,r])=>`<div class="${l&&r&&String(l)!==String(r)?'mf-diff':''}"><span>${t}</span><b>${esc(l||'—')}</b><b>${esc(r||'—')}</b></div>`).join('')}</div></details>`
 }
 function render(){
   const pool=showPublic?publicRows(getDB()):rows;
   const a=pool[left],b=pool[right];
   const top=header('실험 결과','실행 조건과 처리량, 지연, 메모리 사용량을 비교합니다.',
     `<div class="actions">${btn('ax-target','실행 설정','','btn')}${button('files',glyph('files')+'JSON 열기','','btn')}${button('connect',glyph('db')+'MLflow에서 불러오기','','btn primary')}</div>`);
   const tabs=`<div class="mf-switch"><div>${button('mine','내 실험 ('+rows.length+')','',showPublic?'':'active') }${button('public','공개 실측 ('+getDB().runs.length+')','',showPublic?'active':'')}</div>
     <div class="mf-links">${glyph('lock')}현재 탭에서만 보관 ${rows.length?button('clear','비우기','','textbtn'):''}</div></div>`;
   const content=!a?`<div class="mf-empty">${glyph('db')}<h2>비교할 실험을 불러오세요</h2><p>MLflow에서 실행을 조회하거나 집계 JSON을 선택하세요.<br>GH200 실행이 끝나면 결과의 ‘실험 비교에 추가’를 사용할 수 있습니다.</p>${button('public','공개 예시로 비교하기','','btn')}</div>`:
    `<div class="mf-pair">${card(a,0,pool)}${b?button('swap',glyph('swap')+'<span>기준 바꾸기</span>','','mf-swap'):'<span></span>'}
      ${b?card(b,1,pool):`<div class="mf-add">${button('files','+ 비교할 결과 열기','','btn')}</div>`}</div>${report(a,b)}`;
   document.getElementById('main').innerHTML=top+`<section class="mf panel">${tabs}${content}</section>
   <details class="mf-help panel"><summary>MLflow 기록 방식과 지원하는 파일</summary>
   <p>등록된 AgentX 프로필에서 Telemetry로 측정하면 러너에 설정된 서버로만 결과가 전송됩니다. Vanilla와 환경 점검은 기록하지 않습니다. 저장 상태는 실행 결과에 표시됩니다.</p>
   <p>이 탭에서는 성공한 AgentX의 <code>result.json</code>과 MLflow REST API의 <code>runs/get</code>, <code>runs/search</code> JSON을 읽습니다. 완료된 실험 중 지원하는 성능 지표가 있는 실행만 표시합니다. 파일은 총 4 MB, 목록은 50건까지입니다.</p>
   <p>전력과 HBM은 요약값이 있을 때만 표시합니다. 구간별 추이는 AgentX 실행 화면에서 집계 파일을 열거나 MLflow에서 확인하세요. 공개 실측과 내 실험은 서로 섞이지 않습니다.</p></details>`;
 }
 function handle(a,v,b){
  if(a==='files'){
    const el=document.createElement('input');el.type='file';el.accept='.json,application/json';el.multiple=true;
    el.onchange=()=>loadFiles(el.files);el.click();return
  }
  if(a==='connect'){loadModal(v);return}
  if(a==='query'){query(b);return}
  if(a==='copy'&&idOK(v)){
    if(!navigator.clipboard){modal('MLflow Run ID','<pre>'+v+'</pre>');return}
    navigator.clipboard.writeText(v).then(()=>toast('Run ID를 복사했습니다.')).catch(()=>modal('MLflow Run ID','<pre>'+v+'</pre>'));return
  }
  if(a==='baseline'){
    const pool=publicRows(getDB()), idx=pool.findIndex(r=>r.id===Number(v));
    if(idx<0)return;
    const base=pool[idx];
    const score=x=>(x.model===base.model?100:0)+(x.gpu===base.gpu?30:0)+(x.clients===base.clients?15:0)+(x.activeGpus===base.activeGpus?8:0)+(x.precision===base.precision?4:0)+(x.engine===base.engine?2:0);
    const candidates=pool.map((r,i)=>({i,r})).filter(x=>x.i!==idx&&x.r.model===base.model).sort((x,y)=>score(y.r)-score(x.r));
    showPublic=true;left=idx;right=candidates[0]?.i??(idx===0?1:0);
    go('mlflow');return
  }
  if(a==='clear'){
    modal('내 실험 목록 비우기','<p>현재 탭에서 불러온 결과만 비웁니다. MLflow와 파일은 그대로 유지됩니다.</p><div class="actions">'+btn('close','취소')+button('confirm','비우기','','btn danger')+'</div>');return
  }
  if(a==='confirm'){epoch++;rows=[];showPublic=false;document.getElementById('dialog').close()}
  if(a==='swap')[left,right]=[right,left];
  else{left=0;right=1}
  if(a==='mine'||a==='public')showPublic=a==='public';
  redraw()
 }
 document.addEventListener('change',e=>{
  const k=e.target.id;if(k!=='mf-pick-0'&&k!=='mf-pick-1')return;
  const i=Number(e.target.value);if(!(showPublic?getDB().runs:rows)[i])return;
  if(k==='mf-pick-0'){if(i===right)right=left;left=i}
  else{if(i===left)left=right;right=i}
  redraw();document.getElementById(k)?.focus({preventScroll:true})
 });
 return {handle,render,takeResult}
}
