// Public catalogs are read-only. Only explicit, authorized AgentX requests use the loopback broker.
import { PROFILE as AX, targetConfig, matchProfile } from './agentx-profile.mjs?rev=5';
import { labUI, openTarget } from './agentx-ui.mjs?rev=5';
import { assess } from './feasibility.mjs';
import { fixedChoices, extraChoices, summaryRows } from './choices.mjs';
import {trackingView,glyph} from './tracking.mjs?rev=5';
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ix='https://github.com/SemiAnalysisAI/InferenceX',al='https://github.com/ArtificialAnalysis/aa-agentperf-local',aa='https://artificialanalysis.ai/hardware-inference-stack/configs',method='https://inferencex.semianalysis.com/infx/agentx/methodology';
const label={yaml:'AgentX',text:'InferenceX Text',local:'AA-AgentPerf-Local',aa:'AA-AgentPerf',runs:'AgentX 공개 실측'};
const lab={model:'모델',gpu:'장치',precision:'정밀도',engine:'서빙 엔진',mode:'서빙 방식',nodes:'노드 수',gpusPerNode:'노드당 장치 수',deploy:'배포 환경',runtime:'실행 환경',router:'요청 라우터',host:'KV 오프로딩',transfer:'P/D 전송',store:'공유 저장소',ssd:'SSD 오프로딩',clients:'동시성',workload:'벤치마크',fabric:'노드 간 통신',p:'Prefill 워커',d:'Decode 워커',pw:'Prefill 장치/워커',dw:'Decode 장치/워커',agg:'통합 워커',aw:'통합 장치/워커',pTp:'Prefill TP',pEp:'Prefill EP',pPp:'Prefill PP',dTp:'Decode TP',dEp:'Decode EP',dPp:'Decode PP',tp:'TP',ep:'EP',pp:'PP',otel:'OpenTelemetry',dcgm:'DCGM Exporter',prom:'Prometheus',grafana:'Grafana',runai:'Run:ai'};
const baseKeys=['model','gpu','precision','engine','mode'],workerKeys=x=>x.mode==='pd'?['p','pw','d','dw']:x.mode==='agg'?['agg','aw']:[],parallelKeys=x=>x.mode==='pd'?['pTp','pEp','pPp','dTp','dEp','dPp']:x.mode==='agg'?['tp','ep','pp']:[];
const runKeys=x=>[...baseKeys,'nodes','gpusPerNode','deploy','router','host','transfer','store','ssd','workload','clients',...workerKeys(x)];
const extra=['runtime','fabric','runai','otel','dcgm','prom','grafana'], allKeys=x=>[...runKeys(x),...parallelKeys(x),...extra];
const isNumber=new Set(['nodes','gpusPerNode','clients','p','pw','d','dw','agg','aw','pTp','pEp','pPp','dTp','dEp','dPp','tp','ep','pp']),isCheck=new Set(['runai','otel','dcgm','prom','grafana']);
const empty=()=>Object.fromEntries(Object.keys(lab).map(k=>[k,isCheck.has(k)?false:'']));
const known=v=>v!=null&&v!=='', uniq=a=>[...new Set(a.filter(known))],fmt=n=>Number(n).toLocaleString('en-US');
const nice=v=>!known(v)?'미지정':v===true?'사용':v===false?'미사용':v==='agg'?'통합':v==='pd'?'P/D 분리':v==='none'?'사용 안 함':v;
const eq=(x,y)=>String(x??'').trim().toLowerCase()===String(y??'').trim().toLowerCase(), same=(x,y,ks)=>ks.every(k=>known(x[k])&&known(y[k])&&eq(x[k],y[k]));
const used=x=>workerKeys(x).length&&workerKeys(x).every(k=>x[k]>0)?(x.mode==='pd'?x.p*x.pw+x.d*x.dw:x.agg*x.aw):0,capacity=x=>(x.nodes||0)*(x.gpusPerNode||0);
const icon=(name)=>'<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="'+({layers:'M12 2 2 7l10 5 10-5L12 2ZM2 12l10 5 10-5M2 17l10 5 10-5',arrow:'M3 12h17m-6-6 6 6-6 6',refresh:'M3 10a9 9 0 1 1 3 9M3 4v6h6',save:'M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-7h8v7',download:'M12 3v13m-5-5 5 5 5-5M4 15v6h16v-6',x:'M6 6l12 12M6 18 18 6',source:'M5 3h10l4 4v14H5zM8 12h8M8 16h6M14 3v5h5',check:'M4 11l5 5L20 5'})[name]+'"/></svg></span>';
const btn=(a,t,v='',cls='btn',other='')=>'<button type="button" class="'+cls+'" data-act="'+a+'" data-v="'+esc(v)+'" '+other+'>'+t+'</button>',tb=(a,t,v='')=>btn(a,t,v,'textbtn');
const badge=(t,k='')=>'<span class="state '+k+'">'+esc(t)+'</span>',actions=html=>'<div class="actions">'+html+'</div>',fact=t=>'<span class="fact">'+esc(t)+'</span>';
function link(url,t){try{const u=new URL(url);if(u.protocol==='https:'&&['github.com','inferencex.semianalysis.com','artificialanalysis.ai','hub.docker.com','catalog.ngc.nvidia.com'].includes(u.hostname)&&!u.username&&!u.password)return '<a target="_blank" rel="noopener noreferrer" href="'+esc(u.href)+'">'+esc(t)+' ↗</a>'}catch{}return ''}
const row=(arr,cl='')=>'<tr class="'+cl+'">'+arr.map(s=>'<td>'+s+'</td>').join('')+'</tr>';
const table=(head,rows,cl='')=>'<div class="tablewrap '+cl+'"><table><thead><tr>'+head.map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
function modal(title,body){$('dialog').innerHTML='<div class="between dialoghead"><h2 id="modalName">'+esc(title)+'</h2>'+btn('close',icon('x'),'','btn flat square','aria-label="닫기"')+'</div><div class="dialogcontent">'+body+'</div>';if(!$('dialog').open)$('dialog').showModal();$('dialog').scrollTop=0}
let timer;function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3500)}
function options(list,sel){return list.map(z=>{const [v,t]=Array.isArray(z)?z:[z,nice(z)];return '<option value="'+esc(v)+'"'+(String(sel)===String(v)?' selected':'')+'>'+esc(t)+'</option>'}).join('')}
const field=(s,h,cl='')=>'<label class="field '+cl+'"><span>'+esc(s)+'</span>'+h+'</label>';
const select=(s,id,vals,sel,def='전체')=>field(s,'<select id="'+id+'">'+options(def===null?vals:[['',def],...vals],sel)+'</select>');
const section=(n,title,sub,body)=>'<section class="panel section"><div class="title"><span class="num">0'+n+'</span><h2>'+title+'</h2><span class="mini">'+sub+'</span></div>'+body+'</section>';
let db, tab='recipes', c=empty(), origin=null, dirty=false, direct=new Set(),saved=[],f={group:'yaml',model:'',gpu:'',engine:'',mode:'',precision:'',query:''},pick='',variant=0,concurrency='', status='내장 자료', busy=false;
// Never pass the editable draft, a public YAML, or a loaded JSON into the dispatch panel.
let detail=null, selectedVariant='telemetry', draftVariant='vanilla';
const inLab=()=>tab==='recipes'&&detail?.type==='lab';
const tracking=trackingView({esc,btn,modal,toast,header,go,getDB:()=>db,redraw:draw});
const ax=labUI({
 takeResult:tracking.takeResult,
 getConfig:()=>inLab()?detail.config:empty(),canSubmit:inLab,open:openLab,
 getVariant:()=>selectedVariant,
 setVariant:v=>{if(inLab()&&['vanilla','telemetry'].includes(v)){selectedVariant=v;draw()}},
 esc,lab,nice,link,btn,badge,modal
});
const saveKey='arch-v1:'+location.pathname;
function sanitize(o){
 const x=empty();for(const k in x){
 const v=o?.[k]; if(!known(v))continue;
 if(isNumber.has(k)){if(Number.isInteger(v)&&v>0&&v<1e8)x[k]=v}
 else if(isCheck.has(k)||k==='ssd'){if(typeof v==='boolean')x[k]=v}
 else if(typeof v==='string'&&v.length<180)x[k]=v;
 } if(x.mode==='agg')x.transfer='none';return x
}
function choose(ca,from,measurement='vanilla'){
 c=sanitize(ca);origin=from;dirty=false;direct.clear();
 draftVariant=measurement==='telemetry'?'telemetry':'vanilla';
 go('edit')
}
const sourceRows=()=>[...db.yaml,...db.text,...db.local],variants=r=>db.variants[r.url]||[];
const recipeId=r=>r.url.split('/').slice(6).join('/'),id=r=>r.id?String(r.id):recipeId(r);
const lookup=(group,key)=>db[group]?.find(r=>id(r)===key);
const totalVariants=()=>db.yaml.reduce((a,r)=>a+variants(r).length,0);
const kindName=r=>r.profile==='8k1k'?'8K/1K':r.profile==='1k1k'?'1K/1K':r.mode?nice(r.mode):'Local';
function desc(x){return x.mode==='pd'?x.p+'P × '+x.pw+' + '+x.d+'D × '+x.dw:x.agg+' 워커 × '+x.aw}
function built(r,group,vi=0,conc=''){
 if(group==='runs')return sanitize(r);
 const x=empty();for(const k of baseKeys)x[k]=r[k]??'';
 x.workload=group==='yaml'?'AgentX':group==='text'?'InferenceX '+kindName(r):'AA-AgentPerf-Local';
 if(group!=='local')x.deploy='Slurm';
 const v=variants(r)[vi];
 if(v){for(const k in lab)if(known(v[k])&&k!=='clients')x[k]=v[k];
 x.clients=v.clients?.includes(+conc)?+conc:v.clients?.[0]||'';}
 return sanitize(x)
}
const getMatch=x=>{
 const y=db.yaml.filter(r=>same(x,r,baseKeys)),t=db.text.filter(r=>same(x,r,baseKeys)),l=db.local.filter(r=>same(x,r,['model','engine']));
 const rs=db.runs.filter(r=>same(x,r,runKeys(x)));
 const near=db.runs.filter(r=>same(x,r,['model'])).sort((a,b)=>[a,b].map(r=>runKeys(x).reduce((acc,k)=>acc+(known(x[k])&&!eq(x[k],r[k])?(baseKeys.includes(k)?50:1):0),0)).reduce((z,s)=>z-s));
 return {yaml:y,text:t,local:l,runs:rs,near:rs[0]||near[0]}
};
function matched(r,k,x){
 if(k==='local')return same(x,r,['engine','model']);
 return same(x,r,k==='runs'?runKeys(x):baseKeys)
}
function nav(){
 $('navbar').innerHTML='<div class="brand">'+icon('layers')+'Reference Architecture</div><nav class="nav">'+[['recipes','Predefined Recipes'],['edit','Custom 조합'],['mlflow','MLflow 실험'],['runs','공개 실측'],['saved','내 조합 <span class="count">'+saved.length+'</span>']].map(([k,name])=>btn('tab',name,k,'tab'+(tab===k?' on':''),tab===k?'aria-current="page"':'')).join('')+'</nav><div class="actions"><span class="statusline" id="status" role="status">'+esc(status)+'</span>'+tb('source','데이터 출처')+'</div>'
}
function header(t,s,actions=''){return '<div class="header"><div class="grow"><h1>'+esc(t)+'</h1><p class="muted">'+esc(s)+'</p></div>'+actions+'</div>'}
function facts(o){return '<div class="facts">'+o.filter(known).map(fact).join('')+'</div>'}
function bench(x,scope){
 const m=getMatch(x);
 return '<div class="banner"><h2>벤치마크별 레시피</h2>'+tb('rules','판정 기준')+'<div class="grow"></div><span class="mini">'+(scope?'선택한 레시피 기준':'현재 조합 기준')+'</span></div><div class="benchgrid">'+['yaml','text','local','aa'].map(k=>{
 if(k==='yaml'&&matchProfile(x).ok)return '<div class="panel bench"><h3>AgentX</h3><p class="mini">공개 H200 레시피의 GH200 이식판</p><div class="between">'+badge('실행 조합 1건','ok')+link(AX.yaml,'원본 YAML')+'</div></div>';
 const manual=k==='aa',count=m[k]?.length||0,partial=(k==='yaml'||k==='text')&&x.deploy!=='Slurm',knownAll=(k==='local'?['model','engine']:baseKeys).every(s=>known(x[s]));
 const name=manual?'직접 확인':!knownAll?'조건 미완성':count?(partial?'참고용 · ':k==='local'?'후보 ':'있음 · ')+count+'건':'목록 내 없음';
 return '<div class="panel bench"><h3>'+label[k]+'</h3><p class="mini">'+({yaml:'Slurm YAML · 기본 조건 5개',text:'고정 길이 입력·출력 · 조건 5개',local:'로컬 환경 · 모델과 엔진',aa:'데이터센터용 · 자동 비교 미연동'})[k]+'</p><div class="between">'+badge(name,manual?'blue':count?partial||k==='local'?'warn':'ok':'')+(manual?link(aa,'공식 구성'):tb('other',count?'일치 항목 ›':'목록 보기 ›',k))+'</div></div>'}).join('')+'</div>'
}
function imgRefs(r){if(!r)return [];return r.id?db.images[r.id]||[]:db.recipeImages[r.url]||[]}
function related(x){if(matchProfile(x).ok)return [{ref:AX.image, source:AX.source, url:'https://hub.docker.com/r/lmsysorg/sglang'}];let m=getMatch(x);return [...m.runs,...m.yaml,...m.text].flatMap(imgRefs).filter((a,i,arr)=>arr.findIndex(o=>o.ref===a.ref)===i)}
function images(x,ref){
 const items=ref?imgRefs(ref):related(x),a=items[0];
 return '<div class="panel artifacts"><div><div class="between"><h3>서빙 이미지</h3>'+(a?tb('image','이미지 및 명령 보기 ›'):badge('미등록'))+'</div><p class="mini imageRef">'+(a?esc(a.ref.split('@')[0]):'공개 이미지 선언을 확인하지 못했습니다.')+'</p></div><div><div class="between"><h3>실행과 계측</h3>'+tb('architecture','저장 구조 보기')+'</div><p class="mini">Telemetry도 같은 이미지를 쓰고 실행기에서 지표를 추가로 처리합니다.</p></div></div>'
}
function imageDialog(){
 const list=inLab()?related(detail.config):detail?imgRefs(detail.record):tab==='edit'?related(c):imgRefs(lookup(f.group,pick));
 modal('기본 서빙 이미지',list.map((img,i)=>'<div class="imgblock"><div class="between"><b>이미지 '+(i+1)+'</b><span class="mini">'+link(img.source,'원본 설정')+' '+link(img.url,'레지스트리')+'</span></div><pre id="cmd'+i+'" class="cmd">'+esc((/^[a-z0-9./_-]+:[a-zA-Z0-9_.-]+(@sha256:[a-f0-9]{64})?$/.test(img.ref)?'docker pull ':'')+img.ref)+'</pre>'+tb('copy','복사',i)+'</div>').join('')+'<p>공개 설정의 참조값입니다. 레지스트리 권한과 태그의 현재 상태를 확인하세요. 모델 가중치와 외부 서비스는 별도로 준비해야 합니다.</p>')
}
function metrics(r,n=2){return '<div class="metric">'+(db.scores[r.id]?.metrics||[]).slice(0,n).map(m=>'<div class="tile"><span class="mini">'+esc(m.label)+'</span><b>'+esc(m.value)+'</b><small>'+esc(m.unit)+'</small></div>').join('')+'</div>'}
function sourceLink(r){return link(r.url,r.id?'실행 #'+r.id:'원본 YAML')}
function refsFor(r,x){return '<div class="mini source-note">'+sourceLink(r)+' '+(r.id?link(db.scores[r.id]?.url,'성능 원본'):imgRefs(r).length?link(imgRefs(r)[0].source,'실행 설정'):'')+'</div>'}
function recipeShort(r){return r.id?'#'+r.id+' · '+r.date:r.name}
const miniPick=(r,k)=>k==='runs'?'<small>'+esc(desc(r))+' · 동시성 '+fmt(r.clients)+'</small>':'<small>'+esc(r.name)+'</small>';
function files(group,rows,current){
 if(!rows.length)return '<div class="empty"><h3>일치하는 항목이 없습니다.</h3><p class="muted">다른 필터를 선택하거나 조건을 초기화하세요.</p>'+btn('clear','전체 보기')+'</div>';
 return table(['모델','장치','엔진','방식',''],rows.map(r=>row(['<b>'+esc(r.model)+'</b><br>'+miniPick(r,group),esc(r.gpu)+'<br><small>'+esc(r.precision)+'</small>',esc(r.engine),esc(kindName(r))+'<br><small>'+(r.id?'#'+r.id:variants(r).length?variants(r).length+'개 설정':'')+'</small>',btn('pick',current===id(r)?'선택됨':'선택',id(r),'btn sm '+(current===id(r)?'subtle':''),'data-group="'+group+'"')],current===id(r)?'active':'')),'results')
}


function filtered(through='all'){
 let arr=db[f.group]||[];
 for(const key of ['model','gpu','engine','mode','precision']){
   if(key===through)break;
   if(f[key])arr=arr.filter(r=>r[key]===f[key])
 }
 return arr
}
function resetFilter(group,model=''){
 f={group,model,gpu:'',engine:'',mode:'',precision:''};pick='';variant=0;concurrency=''
}
function current(){let r=lookup(f.group,pick);return r?built(r,f.group,variant,concurrency):empty()}
function preview(r){
 if(!r)return '<div class="panel empty">조건에 맞는 레시피를 선택하세요.</div>';
 const vs=variants(r),x=current(),v=vs[variant],isRun=!!r.id;
 const head='<div class="between"><h2>'+(isRun?'선택한 공개 실행':'적용할 설정')+'</h2>'+badge(isRun?'실측':v?'원본 설정':'기본 정보',isRun?'ok':'blue')+'</div>';
 const item=(k,v)=>'<li><span>'+esc(k)+'</span><b>'+esc(nice(v))+'</b></li>';
 const worker=used(x)?desc(x)+' · '+used(x)+'장':'미지정';
 const parallel=parallelKeys(x).filter(k=>x[k]).map(k=>lab[k]+' '+x[k]).join(' · ');
 return '<section class="panel result checkpanel" id="active">'+head+'<h3 class="detail-note">'+esc(r.model)+'</h3>'+facts([r.gpu,r.engine,r.precision,kindName(r)])+
 (isRun?metrics(r,4)+'<div class="mini">SemiAnalysis InferenceX · '+esc(r.date)+' · #'+r.id+'</div>':'')+
 (v?'<div class="variantBox">'+select('세부 설정 · '+vs.length+'개','variant',vs.map((a,i)=>[i,desc({...a,mode:r.mode})+'  /  '+a.name]),variant,null)+'<div class="smallarea">'+(v.clients?.length?select('동시성 · 클라이언트 수','concurrency',v.clients.map(n=>[n,fmt(n)]),x.clients,null):'')+'</div></div>':'')+
 '<div class="smallarea">'+btn('inspect','구성 요약과 실행 옵션 '+icon('arrow'),'','btn primary wide bigBtn')+btn('apply','Custom으로 복사','','btn flat wide')+'</div><div class="sep"></div><ul class="hints">'+item('배포 환경',x.deploy)+item('워커 배치',worker)+item('라우터',x.router)+item('KV 오프로딩',x.host)+item('공유 저장소',x.store)+item('P/D 전송',x.transfer)+(isRun?item('동시성',fmt(x.clients)):'')+'</ul>'+
 (parallel?'<p class="fine">'+esc(parallel)+'</p>':'')+
 '<p class="fine">'+(isRun?'공개 측정값과 구성값을 함께 확인할 수 있습니다.':'원본에서 확인된 항목만 채웁니다. 누락된 항목과 노드 수는 직접 설정할 수 있습니다.')+'</p>'+refsFor(r,x)+(isRun?'<div class="smallarea">'+tb('compare','지표 전체 보기',r.id)+btn('mf-baseline','이 실측을 기준으로 비교',r.id,'btn sm')+'</div>':'')+'</section>'
}
// Reference runs stay pinned while the searchable recipe catalog follows upstream.
const reference=(key)=>db.featured?.find(s=>String(s.runId)===String(key));
function recommended(){
 const cards=(db.featured||[]).map(s=>{
   const key=String(s.runId),r=lookup('runs',key);
   if(!r)return '';
   const host=r.store==='Mooncake Store'?'Linker + Mooncake Store':r.host==='vLLM CPU'?'vLLM CPU offload':r.host;
   const part=(title,count,width,role)=>'<div class="stage '+role+'"><span>'+title+'</span><b>'+count+' × '+width+'</b><div class="segments" aria-hidden="true">'+Array.from({length:count},()=>'<i></i>').join('')+'</div></div>';
   return '<article class="panel sample"><div class="between"><span class="engine">'+esc(r.engine)+'</span><span class="sample-id">'+link(r.url,'#'+key)+'</span></div>'+
     '<h3>'+esc(r.model)+'</h3><p class="sample-meta">'+esc(r.gpu)+' × '+r.activeGpus+' · '+esc(r.precision)+' · 동시성 '+fmt(r.clients)+'</p>'+
     '<div class="stages" aria-label="워커 수와 워커당 장치 수">'+part('Prefill',r.p,r.pw,'pre')+part('Decode',r.d,r.dw,'dec')+'</div>'+
     '<div class="stack-pair"><div><span>캐시</span><b>'+esc(host)+'</b></div><div><span>전송</span><b>'+esc(r.transfer)+'</b></div></div>'+
     '<div class="between card-actions">'+tb('showReference','실측 보기',key)+btn('preset','구성 보기 '+icon('arrow'),key,'btn sm subtle','aria-label="'+esc(r.model+' '+r.engine+' 구성 보기')+'"')+'</div></article>';
 }).join('');
 if(!cards)return '';
 return '<section aria-labelledby="ref-title" class="recommended"><div class="between toolbar"><h2 id="ref-title">추천 조합</h2><span class="mini">AgentX 공개 실행 · Slurm + Dynamo · 워커 수 × 워커당 장치 수</span></div><div class="sample-grid">'+cards+'</div></section>'
}
function copyReference(key,measure='vanilla'){
 const s=reference(key),r=lookup('runs',String(key));
 if(!s||!r)return;
 const x=sanitize({...r,...s.parallel});
 choose(x,{group:'runs',id:String(key),config:x,desc:'',preset:true},measure)
}
function referenceNote(s,r){
 const tip=r.engine==='vLLM'?'TP·EP는 레시피 표기입니다. 이 실행의 vLLM 프로세스는 TP 1과 Prefill DP 2, Decode DP 8을 사용했습니다.':'TP·EP는 연결된 원본 레시피의 설정입니다.';
 return '<div class="pinned"><div class="inline"><span id="origin">'+(dirty?'변경됨':'불러옴')+'</span> · AgentX '+sourceLink(r)+' · '+link(s.url,'고정 YAML')+'<code>'+esc(s.variant)+'</code>'+tb('restore','초기 설정 복원')+'</div><div class="fine">'+tip+'</div></div>'
}

function explorer(){
 if(detail && tab==='recipes')return recipeDetail();
 const isRun=tab==='runs',arr=filtered();
 const pickOpt=k=>uniq(filtered(k).map(r=>r[k])).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
 let r=arr.find(r=>id(r)===pick);
 if(!r&&arr.length){r=arr[0];pick=id(r);variant=0;concurrency=''}
 if(r&&variant>=variants(r).length){variant=0;concurrency=''}
 const selects=(isRun?'':select('벤치마크','group',[['yaml','AgentX'],['text','InferenceX Text'],['local','AA-AgentPerf-Local']],f.group,null))+select('모델','model',pickOpt('model'),f.model,'전체 모델')+select('장치','gpu',pickOpt('gpu'),f.gpu,'모든 장치')+select('서빙 엔진','engine',pickOpt('engine'),f.engine,'모든 엔진')+(isRun?select('서빙 방식','mode',pickOpt('mode'),f.mode):'');
 const count=isRun?arr.length+'건':arr.length+'개 파일'+(f.group==='yaml'?' · '+arr.reduce((n,r)=>n+variants(r).length,0)+'개 세부 설정':'');
 const sub=isRun?'공개 측정 표본 '+db.runs.length+'건에서 실행을 선택해 구성을 불러옵니다. 실측 자료 기준일은 '+db.asOf.slice(0,10)+'입니다.':'공개 레시피 '+fmt(sourceRows().length)+'개 · 실측 표본 '+db.runs.length+'건 · 자동 실행 프로필 1개';
 $('main').innerHTML=header(isRun?'AgentX 공개 실측':'Predefined Recipes',sub,actions(tb('rules','검증 범위')+btn('architecture','실행과 저장 구조')))+
 (isRun?'':launchBand()+recommended())+'<section class="panel opening"><div class="between toolbar"><h2>'+(isRun?'실측 검색':'레시피 검색')+'</h2>'+tb('clear','필터 초기화')+'</div><div class="filters">'+selects+'</div><div class="between"><b class="gray">'+esc(count)+'</b><div class="mini">'+(isRun?'실행 ID 기준':f.group==='yaml'?link(method,'AgentX 측정 방법'):f.group==='text'?link(ix,'InferenceX'):link(al,'공개 레시피'))+'</div></div></section>'+
 '<div class="layout"><div class="col"><section class="panel"><div class="between plain"><h2>'+(isRun?'공개 실행':'레시피 목록')+'</h2><span class="mini">행 또는 선택 버튼 클릭</span></div>'+files(f.group,arr,pick)+'</section>'+
 (r?'<div id="refs">'+images(current(),r)+bench(current(),true)+'</div>':'')+'</div><aside class="col side" id="side">'+preview(r)+'</aside></div>';
 const active=document.querySelector('.results tr.active');if(active){const wrap=active.closest('.results');wrap.scrollTop=Math.max(0,active.getBoundingClientRect().top-wrap.getBoundingClientRect().top-65)}
}
function editOptions(k){
 if(Object.hasOwn(fixedChoices,k))return fixedChoices[k];
 const list=baseKeys.includes(k)?sourceRows():Object.values(db.variants).flat();
 return uniq([...list.map(r=>r[k]),...db.runs.map(r=>r[k]),...(extraChoices[k]||[])]).sort((a,b)=>String(a).localeCompare(String(b),'en',{numeric:true}))
}
function sel(k,arr=editOptions(k),custom=false){
 let vals=uniq([...arr,c[k]]);if(custom)vals.push(['__other','직접 입력…']);
 const label=field(lab[k],'<select data-k="'+k+'">'+options([['','미지정'],...vals],direct.has(k)?'__other':c[k])+'</select>');
 return label+(direct.has(k)?field(lab[k]+' 직접 입력','<input data-k="'+k+'" type="text" maxlength="150" value="'+esc(c[k])+'">'):'')
}
const number=(k,name,ph='미지정')=>field(name||lab[k],'<input data-k="'+k+'" type="number" min="1" max="99999999" step="1" inputmode="numeric" placeholder="'+esc(ph)+'" value="'+esc(c[k])+'">');
const checks=arr=>'<div class="checkrow">'+arr.map(k=>'<label class="check"><input type="checkbox" data-k="'+k+'" '+(c[k]?'checked':'')+'>'+esc(lab[k])+'</label>').join('')+'</div>';
const group=(k,vs)=>'<div class="item"><span class="lab">'+lab[k]+'</span><div role="group" class="seg" aria-label="'+lab[k]+'">'+vs.map(v=>btn('set',esc(nice(v)),v,'opt'+(c[k]===v?' on':''),'aria-pressed="'+(v===c[k])+'" data-key="'+k+'"')).join('')+'</div></div>';
const grid=body=>'<div class="grid">'+body+'</div>';
function worker(t,n,w,keys){return '<div class="work"><h3>'+t+'</h3>'+grid(number(n,'워커 수')+number(w,'워커당 장치'))+'<div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">'+keys.map(k=>number(k,lab[k].split(' ').at(-1),'—')).join('')+'</div></div>'}
function compare(r,standalone=false){
 if(!r)return;
 const ks=uniq([...runKeys(c),...runKeys(r)]),isMatch=same(c,r,runKeys(c));
 modal('AgentX · 공개 실행 #'+r.id,'<h3>'+esc(r.model)+' · '+esc(r.gpu)+' · '+esc(r.engine)+'</h3><p>'+esc(r.date)+' · '+fmt(r.activeGpus)+'장 사용 · 동시성 '+fmt(r.clients)+(r.duration?' · '+fmt(r.duration)+'초':'')+'</p>'+
 (!standalone&&!isMatch?'<div class="notice">아래 수치는 이 공개 실행의 결과입니다. 현재 조합과 다른 항목을 표에 표시했습니다.</div>':'')+metrics(r,5)+'<p class="mini">SemiAnalysis InferenceX · '+esc(r.dataset||'데이터셋 미확인')+'</p>'+refsFor(r)+actions(btn('useRun','Custom으로 복사',r.id,'btn primary'))+
 table(standalone?['항목','공개 실행']:['항목','현재 조합','공개 실행'],ks.map(k=>row([lab[k],...(standalone?[]:[esc(nice(c[k]))]),esc(nice(r[k]))],standalone||eq(c[k],r[k])?'':'changed'))))
}
function capacityPanel(){
 const n=used(c),limit=capacity(c),guess=c.gpusPerNode&&n?Math.ceil(n/c.gpusPerNode):0,pct=100*(c.mode==='pd'?c.p*c.pw:n)/Math.max(n,limit,1),notes=[];
 if(n&&limit&&n>limit)notes.push('설치 수량보다 '+fmt(n-limit)+'장이 더 필요합니다.');
 if(c.gpusPerNode&&Math.max(c.pw||0,c.dw||0,c.aw||0)>c.gpusPerNode)notes.push('워커 하나에 여러 노드가 필요합니다. 노드 간 병렬화 설정을 확인하세요.');
 if(c.mode==='pd'&&c.transfer==='none')notes.push('분리한 워커 간 KV 전송 경로를 확인하세요.');
 if(c.host==='HiCache'&&c.engine!=='SGLang')notes.push('선택한 엔진이 HiCache를 지원하는지 확인하세요.');
 if(c.host==='vLLM CPU'&&c.engine!=='vLLM')notes.push('vLLM 내장 오프로딩과 엔진 선택을 확인하세요.');
 if(c.runai&&c.deploy==='Slurm')notes.push('Run:ai와 연동할 Kubernetes 배포 환경을 확인하세요.');
 return '<section class="panel result"><div class="between"><h2>장치 배정</h2>'+badge((n?fmt(n):'—')+' / '+(limit?fmt(limit):'—')+'장',n>limit&&limit?'fail':'blue')+'</div>'+
 (n?'<div class="bar"><i style="width:'+pct+'%"></i>'+(c.mode==='pd'?'<i style="width:'+100*c.d*c.dw/Math.max(n,limit,1)+'%"></i>':'')+'</div><b>'+esc(desc(c))+'</b>':'<p class="muted smallarea">워커 수와 워커당 장치 수를 입력하면 필요 수량을 계산합니다.</p>')+
 (guess?'<p class="fine">장치 합계 기준 최소 '+fmt(guess)+'노드'+(limit&&limit>=n?' · 여유 '+fmt(limit-n)+'장':'')+'</p>':'')+
 '<p class="fine">메모리 용량과 실제 워커 배치 가능 여부는 별도 검증이 필요합니다.</p>'+notes.map(t=>'<p class="notice">'+t+'</p>').join('')+'</section>'
}
function verdict(m){
 const r=m.near,exact=!!m.runs.length,ks=runKeys(c);
 let dif=r?ks.filter(k=>known(c[k])&&known(r[k])&&!eq(c[k],r[k])):[],unknown=r?ks.filter(k=>!known(c[k])||!known(r[k])):[];
 return '<section class="panel result checkpanel"><div class="between resulthead"><h2>AgentX 실측 비교</h2>'+tb('rules','판정 기준')+'</div>'+
 (r?'<div class="between"><b>'+(exact?'일치하는 실행':'참고 실행')+' #'+r.id+'</b>'+badge(exact?ks.length+'개 조건 일치':dif.length+'개 차이 · '+unknown.length+'개 미확인',exact?'ok':'warn')+'</div><p class="meta">'+esc(r.model)+' · '+esc(r.gpu)+' '+r.activeGpus+'장 · '+esc(r.date)+'</p>'+
 (exact?metrics(r):'<div class="hint">'+(dif.length?'<strong>서로 다른 항목</strong><br>'+dif.map(k=>lab[k]).join(' · ')+'<br>':'')+(unknown.length?'<strong>한쪽 이상 미지정</strong><br>'+unknown.map(k=>lab[k]).join(' · '):'')+'</div>')+
 actions(btn('compare',exact?'전체 지표와 출처':'참고값과 차이 보기',r.id,'btn sm subtle')+(!exact?btn('useRun','실측 설정 적용',r.id,'btn sm'):'')):'<p class="muted">선택한 모델의 실측 표본이 없습니다.</p>')+
 '<p class="fine">전체 '+db.runs.length+'건의 공개 표본과 대조합니다. 수량을 바꾼 구성의 성능은 추정하지 않습니다.</p></section>'
}
function summaryFor(x,isCustom){
 return summaryRows({x,lab,nice,esc,btn,optionsFor:editOptions,isCustom})
}
function assessment(){
 const {level,title,reasons}=assess(c,db);
 const code=level==='profile'?'ok':level==='conflict'?'fail':level==='observed'?'blue':'warn';
 const next=level==='profile'?btn('launch-profile','등록된 레시피에서 실행 '+icon('arrow'),'','btn sm primary'):'';
 return '<section data-level="'+level+'" class="panel assessment"><div class="grow"><div class="check-title"><strong>구성 판정</strong>'+badge(title,code)+'</div>'+
 reasons.map(t=>'<p>'+esc(t)+'</p>').join('')+'</div><div class="deploy-state"><b>'+(level==='profile'?'실행 프로필 일치':'자동 배포 미등록')+'</b>'+(next||'<p>Custom 설정은 서버로 전송하지 않습니다.</p>')+'</div></section>';
}
function update(){
 const m=getMatch(c);
 $('match').innerHTML=assessment()+bench(c,false)+images(c);
 $('side').innerHTML=summaryFor(c,true)+capacityPanel()+verdict(m);
 if($('origin'))$('origin').textContent=dirty?'변경됨':'불러옴';
}
function editor(){
 const original=origin&&lookup(origin.group,origin.id);
 const notice=original&&origin.preset?referenceNote(reference(origin.id),original):original?'<div class="matchline"><span id="origin">'+(dirty?'변경됨':'불러옴')+'</span> · '+esc(label[origin.group])+' · '+sourceLink(original)+' '+esc(origin.desc||'')+' &nbsp;'+tb('restore','초기 설정 복원')+'</div>':'';
 let a=section(1,'모델과 장치','기종 또는 직접 입력',grid(sel('model',editOptions('model'),true)+sel('precision',editOptions('precision'),true))+grid(sel('gpu',editOptions('gpu'),true)+sel('fabric',editOptions('fabric'),true))+grid(number('nodes')+number('gpusPerNode')));
 a+=section(2,'배포와 서빙','역할별 선택',grid(sel('deploy',editOptions('deploy'),true)+sel('runtime',editOptions('runtime'),true))+grid(sel('router',editOptions('router'),true)+sel('engine',editOptions('engine'),true))+checks(['runai']));
 a+=section(3,'워커와 병렬화','TP · EP · PP',group('mode',['pd','agg'])+
 (c.mode?'<div class="worker">'+(c.mode==='pd'?worker('Prefill','p','pw',['pTp','pEp','pPp'])+worker('Decode','d','dw',['dTp','dEp','dPp']):worker('Prefill + Decode','agg','aw',['tp','ep','pp']))+'</div>':'')+'<p class="fine">장치 수는 워커 수와 워커당 장치 수로 계산합니다. TP, EP, PP는 각각 텐서, 전문가, 파이프라인 병렬도입니다.</p>');
 a+=section(4,'KV 캐시와 전송','저장 위치와 전송 방식',grid(sel('host',editOptions('host'),true)+sel('store',editOptions('store'),true))+grid((c.mode!=='agg'?sel('transfer',editOptions('transfer'),true):'')+sel('ssd',[true,false]))+'<p class="fine">미지정은 원본에서 확인하지 못했거나 아직 선택하지 않은 항목입니다.</p>');
 a+=section(5,'부하와 추가 계측','계측 옵션은 실측 대조에서 제외',grid(sel('workload',editOptions('workload'),true)+number('clients'))+checks(['otel','dcgm','prom','grafana']));
 a+=section(6,'실험 결과 관리','저장할 실행 계획',modePicker(draftVariant,true)+'<p class="fine">선택한 계측 방식은 조합 JSON에 저장됩니다. '+tb('architecture','MLflow 저장 구조 보기')+'</p>');
 $('main').innerHTML=header('Custom 조합','직접 조합한 설정입니다. 공개 레시피와의 일치 여부와 자동 배포 지원을 따로 확인하세요.',actions(btn('blank','새 조합')+btn('json',icon('download')+' JSON')+btn('save',icon('save')+' 저장','','btn primary')))+notice+'<div id="match" aria-live="polite"></div><div class="layout"><div class="col editor">'+a+'</div><aside id="side" class="col side"></aside></div>';update()
}


function rules(){
 modal('비교 기준', '<h3>실행 범위와 검증 상태</h3><p>공개 실측은 원본 환경의 실행 기록입니다. 자동 배포는 별도로 등록한 고정 프로필에서만 가능합니다. GH200 이식판은 하드웨어와 실행 인자가 원본과 다릅니다. 어느 표시도 제3자 인증을 뜻하지 않습니다.</p><p>Custom 조합은 수량과 설정 충돌, 레시피 후보, 공개 기록을 순서대로 확인합니다. 미등록은 이 실행기에 배포 코드가 없다는 뜻입니다. 미확인은 해당 자료만으로 호환성을 판단할 수 없는 상태입니다.</p><h3>레시피와 실행 결과</h3><p>AgentX와 InferenceX Text는 모델, 장치, 정밀도, 엔진, 통합·분리 방식의 다섯 조건으로 Slurm용 파일을 찾습니다. 다른 배포 환경이면 참고용 후보로 표시합니다. 한 YAML에 여러 워커 설정과 동시성 값이 포함될 수 있습니다.</p><p>AA-AgentPerf-Local은 모델과 엔진만 비교합니다. 장치와 정밀도는 원본을 확인하세요. 데이터센터용 AA-AgentPerf는 '+link(aa,'공식 구성 목록')+'에서 확인할 수 있습니다.</p><h3>실측 대조</h3><p>공개 표본 '+db.runs.length+'건에서 통합 17개 또는 분리 19개 조건이 모두 알려져 있고 일치할 때만 성능을 바로 표시합니다. 그 외에는 같은 모델의 참고 실행과 차이를 표시합니다.</p><p>'+runKeys({mode:'pd'}).map(k=>lab[k]).join(' · ')+'. 통합 구성에서는 마지막 네 항목 대신 통합 워커 수와 워커당 장치 수를 비교합니다.</p><p>세부 병렬도, 커널, 모델·엔진 버전, 부하 데이터와 측정 시간, 네트워크 및 추가 계측은 비교에서 제외합니다. 결과 일치는 전체 동작 또는 재현성을 보장하지 않습니다.</p><h3>원본의 범위</h3><p>목록 내 없음은 현재 색인에서 일치하는 항목을 찾지 못했다는 뜻입니다. 세부 설정에 없는 항목을 임의로 채우지 않습니다. 동시성은 레시피가 제공한 값 중 첫 번째를 기본 선택합니다.</p>')
}
function dataInfo(){
 const d=o=>o?new Date(o).toLocaleString('ko-KR'):'기본 자료';
 modal('데이터 출처와 갱신','<p>공개 저장소를 열 때와 활성 탭에서 30분마다 확인합니다. 원본 응답이 불완전하면 해당 출처의 마지막 유효 자료를 유지합니다.</p><p><strong>'+esc(status)+'</strong></p>'+
 table(['출처','범위','확인 시각'],[row([link(ix+'/tree/'+db.sha+'/inferencex-e2e/benchmarks','InferenceX'), 'AgentX '+db.yaml.length+'개 파일 · '+totalVariants()+'개 설정<br>DeepSeek-R1 Text '+db.text.length+'개 파일',esc(d(db.recipeUpdatedAt))]),row([link(al+'/tree/'+db.localSha+'/recipes','AA-AgentPerf-Local'),db.local.length+'개 항목',esc(d(db.localUpdatedAt))]),row([link(method,'AgentX 실측'),db.runs.length+'건 고정 표본',esc(db.asOf.slice(0,10))]),row([link(aa,'AA-AgentPerf'),'공식 사이트에서 직접 확인','—'])])+
 '<p>성능값은 공개 실측 표본을 수록한 시점의 값입니다. 레시피 자동 갱신에 새 실측값은 포함되지 않습니다. 원본 데이터와 계측 방식은 '+link('https://inferencex.semianalysis.com/api','공개 API')+'를 확인하세요.</p><p>일반 탐색 시 조합은 브라우저에만 남습니다. PC 실행기로 연결한 탭은 비공개 실행 이력을 조회하며, 점검 또는 측정을 누르면 등록한 프로필 ID·실행 유형·시간·계측 방식을 보냅니다. 갱신할 때 두 공개 저장소의 메타데이터와 필요한 YAML만 요청합니다. GitHub와 원본 제공자는 일반 웹 요청에 따라 IP 등 접속 정보를 받을 수 있습니다.</p>'+actions(btn('refresh',icon('refresh')+' 지금 갱신','','btn primary',busy?'disabled':'')))
}
function savedTab(){
 $('main').innerHTML=header('내 조합','현재 브라우저에만 저장됩니다. JSON을 이용해 다른 기기로 옮길 수 있습니다.',actions(btn('import','JSON 열기')+btn('tab','Custom 조합','edit','btn primary')))+(saved.length?'<div class="savecards">'+saved.map(({name,config:x},i)=>'<div class="panel"><h3>'+esc(name)+'</h3>'+facts([x.model,x.engine,x.gpu,used(x)?used(x)+'장':''])+actions(btn('load','불러오기',i,'btn sm primary')+btn('download','JSON',i,'btn sm')+btn('remove','삭제',i,'btn sm flat danger'))+'</div>').join('')+'</div>':'<div class="panel empty"><h2>저장한 조합이 없습니다.</h2><p>레시피에서 시작하거나 계층별 설정을 직접 선택해 보세요.</p>'+btn('tab','Predefined Recipes','recipes','btn primary')+'</div>')
}
function report(){
 let m=getMatch(c);return '<h1>Reference Architecture</h1>'+facts([c.model,c.gpu,c.engine,used(c)?used(c)+'장':''])+'<p>AgentX '+m.yaml.length+'건 · InferenceX Text '+m.text.length+'건 · AA-AgentPerf-Local '+m.local.length+'건</p><p>실측 표본 중 조건 일치 '+m.runs.length+'건</p>'+table(['항목','선택','항목','선택'],allKeys(c).reduce((a,k,i)=>{if(!(i%2))a.push([]);a.at(-1).push(lab[k],esc(nice(c[k])));return a},[]).map(a=>row(a)))+'<p>미지정 항목의 실제 사용 여부는 원본에서 확인하세요. 구성표는 배포 파일이 아닙니다.</p>'
}
function draw(){
 nav();if(tab==='mlflow')tracking.render();else if(tab==='edit')editor();else if(tab==='saved')savedTab();else explorer();
 $('main').insertAdjacentHTML('beforeend','<footer class="bottom"><div class="appfoot"><span>비공식 공개 자료 비교 도구</span>'+link(ix,'SemiAnalysis InferenceX')+link(al,'Artificial Analysis')+tb('rules','판정 기준')+tb('source','갱신 상태')+'</div></footer>')
}
function go(t){
 $('dialog').close();detail=null;tab=t;
 setRoute(t==='edit'?'custom':t==='recipes'?'':t);if(tab==='runs'&&f.group!=='runs')resetFilter('runs');else if(tab==='recipes'&&f.group==='runs')resetFilter('yaml');draw();window.scrollTo(0,0)}
function selectFile(group,key){
 detail=null;setRoute(group==='runs'?'runs':'');
 let r=lookup(group,key);if(!r)return;
 if(!['runs','recipes'].includes(tab)||group!==f.group||!filtered().some(x=>id(x)===key))resetFilter(group,r.model);
 pick=key;variant=0;concurrency='';$('dialog').close();tab=group==='runs'?'runs':'recipes';
 const before=document.querySelector('.results')?.scrollTop||0;draw();
 const target=document.querySelector('.results');if(target&&before&&target.scrollHeight>before)target.scrollTop=before;
 if(innerWidth<=930)$('active')?.scrollIntoView({behavior:'instant',block:'start'});else if($('side').getBoundingClientRect().top<0||$('side').getBoundingClientRect().top>innerHeight/2)$('side').closest('.layout').scrollIntoView({block:'start'})
}
function use(r,group,vi=0,conc=''){
 if(group==='runs'&&reference(r.id))return copyReference(r.id);
 const x=built(r,group,vi,conc);
 choose(x,{group,id:id(r),config:x,desc:variants(r)[vi]?.name||recipeShort(r)})
}
function selectedRows(k){
 const x=tab==='edit'?c:current(),arr=getMatch(x)[k];if(!arr.length){resetFilter(k);go('recipes');return}
 modal(label[k]+' · '+arr.length+'개 항목','<p>'+esc(x.model)+' · '+esc(x.engine)+'</p>'+files(k,arr,'')+'<p>선택하면 해당 항목의 설정을 미리 확인할 수 있습니다.</p>')
}
function writeSaved(){try{localStorage.setItem(saveKey,JSON.stringify(saved));return true}catch{return false}}
function restoreConfig(config,ref,measurement){
 const s=reference(ref?.id);
 if(s&&s.url===ref.recipe&&s.variant===ref.variant){
   const x=sanitize(config),base=sanitize({...lookup('runs',String(s.runId)),...s.parallel});
   choose(x,{group:'runs',id:String(s.runId),config:base,desc:'',preset:true},measurement);
   dirty=Object.keys(base).some(k=>base[k]!==x[k]);update()
 }else choose(config,null,measurement)
}
function exportBase(){
 const preset=origin?.preset?reference(origin.id):null;
 return preset?{id:preset.runId,recipe:preset.url,variant:preset.variant,modified:dirty}:undefined
}
function download(x,referenceRun,measurement=draftVariant){
 const a=document.createElement('a');a.download='reference-architecture.json';
 a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'reference-architecture-v1',config:x,referenceRun,measurement},null,2)],{type:'application/json'}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function changed(k,v,drawAll=true){
 c[k]=v;dirty=true;
 if(k==='mode'){c.transfer=v==='agg'?'none':'';for(const key of ['p','pw','d','dw','agg','aw','tp','ep','pp','pTp','pEp','pPp','dTp','dEp','dPp'])c[key]=''}
 drawAll?draw():update()
}
function setRoute(route){
 const url=location.pathname+location.search+(route?'#'+route:'');
 if(location.pathname+location.search+location.hash!==url)history.replaceState(null,'',url)
}
function navigate(){
 const route=location.hash.slice(1);
 if(route==='agentx')return openLab();
 if(route.startsWith('recipe-')&&reference(route.slice(7)))return openPinned(route.slice(7));
 if(route==='custom')return go('edit');
 if(route==='saved'||route==='runs'||route==='mlflow')return go(route);
 go('recipes')
}
window.addEventListener('hashchange',()=>{if(db)navigate()});
function showDetail(data,route){
 $('dialog').close();
 detail=data;tab='recipes';
 setRoute(route);draw();window.scrollTo(0,0)
}
function openLab(){
 showDetail({type:'lab',config:targetConfig(),back:'recipes'},'agentx')
}
function openPinned(key){
 const s=reference(key),r=lookup('runs',String(key));
 if(!r||!s)return;
 const config=sanitize({...r,...s.parallel});
 showDetail({type:'pinned',measurement:'vanilla',back:'recipes',record:r,config,
   from:{group:'runs',id:String(key),config,desc:'',preset:true}},'recipe-'+s.runId)
}
function inspectSelected(){
 const r=lookup(f.group,pick);
 if(!r)return;
 if(reference(r.id))return openPinned(r.id);
 const config=current();
 showDetail({type:'file',record:r,back:tab,measurement:'vanilla',config,
   from:{group:f.group,id:pick,config,desc:variants(r)[variant]?.name||recipeShort(r)}},'')
}
function copyDetail(){
 if(!detail)return;
 choose(detail.config,detail.from||null,inLab()?selectedVariant:detail.measurement)
}
function applyAlternative(k,raw){
 if(!Object.hasOwn(lab,k)||(!detail&&tab!=='edit'))return;
 const value=editOptions(k).find(v=>String(v)===raw);
 if(value===undefined)return;
 const copied=!!detail;
 if(copied)copyDetail();
 direct.delete(k);changed(k,value);
 const target=document.querySelector('[data-k="'+k+'"],[data-key="'+k+'"].opt.on');
 if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'center'})}
 toast((copied?'Custom에 복사했습니다. ':'')+lab[k]+' → '+nice(value))
}
function launchBand(){
 return '<section class="panel launch-band" aria-label="등록된 실행과 실험 관리">'+
 '<div class="band-profile"><div class="band-title">'+badge('실행 등록','ok')+'<b>GH200 × 2</b><span>Qwen3.8-Flash-Next FP8</span></div>'+
 '<p>AgentX · SGLang · TP 2 / EP 2 · H200 #449931 이식판</p></div>'+
 '<div class="band-steps"><div>'+glyph('trend')+'<span><b>Vanilla / Telemetry</b><small>성능 측정 · 자원 시계열</small></span></div>'+
 '<div>'+glyph('db')+'<span><b>MLflow Tracking</b><small>러너에 설정 시 자동 기록</small></span></div></div>'+
 '<div class="actions">'+btn('ax-target','실행 설정 열기 '+icon('arrow'),'','btn primary')+btn('tab','결과 비교','mlflow','btn')+'</div></section>'
}
function modePicker(v,isCustom=false){
 const input=(key,title,desc)=>'<label><input type="radio" name="planning-mode" value="'+key+'" '+(v===key?'checked':'')+'><span><b>'+title+'</b><small>'+desc+'</small></span></label>';
 return '<div class="mode-pick" role="radiogroup" aria-label="계측 방식">'+input('vanilla','Vanilla','기본 부하 결과와 지연 지표')+input('telemetry','Telemetry','노드 지표와 지연 추이, 설정 시 MLflow 기록')+'</div>'+
 (isCustom?'':'<p class="fine">이 레시피는 자동 배포 미등록 상태입니다. 선택한 방식은 Custom으로 복사할 때 유지됩니다.</p>')
}
function fixedFacts(x){
 const parallel=parallelKeys(x).filter(k=>known(x[k])).map(k=>lab[k]+' '+x[k]).join(' · ');
 return '<section class="panel result footprint"><h2>배치와 병렬화</h2>'+
  '<div class="stages">'+(x.mode==='pd'?[['Prefill',x.p,x.pw],['Decode',x.d,x.dw]]:[['통합 워커',x.agg,x.aw]]).map(([name,count,w],i)=>
   '<div class="foot-stage '+(i?'dec':'')+'"><span>'+name+'</span><b>'+(count&&w?count+' × '+w+' GPU':'미지정')+'</b></div>').join('')+'</div>'+
  '<p class="muted">'+(x.nodes&&x.gpusPerNode?x.nodes+'노드 × '+x.gpusPerNode+'장':'노드 배치 미지정')+(used(x)?' · 워커에 '+used(x)+'장':'')+(x.clients?' · 동시성 '+fmt(x.clients):'')+'</p>'+
  (parallel?'<p class="muted">'+esc(parallel)+'</p>':'')+'</section>'
}
function recipeDetail(){
 const {config:x,record:r,from}=detail,labRun=inLab(),s=reference(r?.id);
 const kind=labRun?'서버 등록 · GH200 이식판':r.id?'공개 실측 #'+r.id:'공개 레시피';
 const desc=labRun?'공개 H200 실행을 두 노드에 맞춘 고정 구성입니다.':'원본을 유지합니다. 항목을 바꾸려면 Custom으로 복사하세요.';
 const intro='<div class="crumb">'+tb('return','‹ '+(detail.back==='runs'?'공개 실측':'Predefined Recipes'))+badge(kind,labRun?'ok':'blue')+'</div>'+
  header(x.model,desc,actions(btn('toCustom','Custom으로 복사')+btn('architecture','실행과 저장 구조')));
 let controls;
 if(labRun)controls=ax.panel(x);
 else controls='<section class="panel result plan"><div class="between"><h2>실행 방식</h2>'+badge('자동 배포 미등록','warn')+'</div>'+
   modePicker(detail.measurement)+btn('toCustom','선택한 방식으로 Custom 만들기','','btn primary wide')+'</section>';
 const source=labRun?
  '<h2>H200 공개 기준</h2><p>'+link(AX.source,'실행 #449931')+' · '+link(AX.yaml,'고정 YAML')+'</p><p>한 노드에서 GPU 두 장을 사용한 60분 결과입니다. GH200 이식판과 장치 및 연결 방식이 다릅니다.</p>'+
  '<p><b>'+fmt(AX.reference.outputTokS)+' tok/s</b> · TTFT p95 '+AX.reference.ttftP95S.toFixed(3)+'초</p>':
  '<h2>공개 출처</h2>'+refsFor(r,x)+(s?'<p>'+link(s.url,'고정 YAML')+' · '+esc(s.variant)+'</p>':'<p>'+esc(from.desc)+'</p>')+
  (r.id?metrics(r,4)+tb('showReference','전체 지표 보기',r.id)+btn('mf-baseline','이 실측을 기준으로 비교',r.id,'btn sm mf-start'):'')+
  (s?'<p class="fine">병렬도는 YAML 기준입니다.'+(r.engine==='vLLM'?' 공개 실행 프로세스는 TP 1과 Prefill DP 2, Decode DP 8을 사용했습니다.':'')+'</p>':'');
 $('main').innerHTML=intro+'<div class="preset-grid"><div class="col">'+controls+fixedFacts(x)+
  '<section class="panel result provenance">'+source+'</section>'+images(x,r)+'</div><aside class="col">'+summaryFor(x,false)+'</aside></div>';
}
function architecture(){
 modal('실행과 저장 구조','<h3>현재 등록된 실행 경로</h3><p>전용 탭 → PC의 GitHub CLI → 비공개 GitHub Actions → 서버 러너 → Slurm → Pyxis + Enroot → SGLang. AgentX가 요청을 전송하고 완료 후 결과를 반환합니다.</p>'+
 '<h3>Vanilla와 Telemetry</h3><p>서빙 이미지와 부하는 같습니다. Vanilla는 벤치마크 결과를 표시합니다. Telemetry는 기존 수집 기록에서 측정 구간의 전력, HBM, CPU 추이를 추가로 계산합니다. 서버의 상시 모니터링은 두 모드에서 유지됩니다.</p>'+
 '<h3>실험 결과</h3><p>비공개 Actions는 집계 파일을 14일간 보관합니다. Telemetry에서 러너에 MLflow가 설정된 경우에만 실험 조건과 측정값을 전송합니다. 저장 여부와 Run ID는 결과에서 확인합니다.</p>'+
 '<h3>MLflow 실험 비교</h3><p>실행 결과의 ‘실험 비교에 추가’를 누르거나 MLflow 실험 탭에서 JSON을 엽니다. 로컬 서버 조회는 사용자가 직접 요청할 때만 실행합니다. 비교 목록과 읽어온 내용은 현재 탭 메모리에만 남습니다.</p>'+
 '<p>공개 레시피나 Custom에서 편집한 값은 실행 명령으로 제출하지 않습니다.</p>')
}


document.addEventListener('click',async ev=>{
 const b=ev.target.closest('button[data-act]')||ev.target.closest('tr')?.querySelector('button[data-act=pick]');if(!b||ev.target.closest('a'))return;
 const a=b.dataset.act,v=b.dataset.v,k=b.dataset.key;
 if(a.startsWith('mf-')){tracking.handle(a.slice(3),v,b);return}
 if(a.startsWith('ax-')){ax.handle(a.slice(3));return}
 switch(a){
 case 'tab':go(v);break;
 case 'preset':openPinned(v);break;
 case 'launch-profile':if(tab==='edit'&&matchProfile(c).ok){selectedVariant=draftVariant;openLab()}break;
 case 'architecture':architecture();break;
 case 'inspect':inspectSelected();break;
 case 'toCustom':copyDetail();break;
 case 'alternative':applyAlternative(k,v);break;
 case 'return':go(detail?.back||'recipes');break;
 case 'showReference':compare(lookup('runs',v),true);break;
 case 'pick':selectFile(b.dataset.group,v);break;
 case 'apply':{const r=lookup(f.group,pick);if(r)use(r,f.group,variant,concurrency);break}
 case 'set':if(c[k]!==v)changed(k,v);break;
 case 'clear':resetFilter(f.group);draw();break;
 case 'restore':if(origin)choose(origin.config,origin,draftVariant);break;
 case 'close':$('dialog').close();break;
 case 'blank':choose(empty(),null);break;
 case 'rules':rules();break;
 case 'source':dataInfo();break;
 case 'other':selectedRows(v);break;
 case 'refresh':$('dialog').close();await refresh(true);break;
 case 'image':imageDialog();break;
 case 'copy':try{await navigator.clipboard.writeText($('cmd'+v).textContent);b.textContent='복사 완료'}catch{let s=window.getSelection();s.removeAllRanges();s.selectAllChildren($('cmd'+v));b.textContent='선택됨 · Ctrl+C'}break;
 case 'useRun':if(reference(v))copyReference(v);else use(lookup('runs',v),'runs');break;
 case 'compare':compare(lookup('runs',v),tab==='runs');break;
 case 'json':download(c,exportBase());break;
 case 'download':download(saved[+v].config,saved[+v].referenceRun,saved[+v].measurement||"vanilla");break;
 case 'load':restoreConfig(saved[+v].config,saved[+v].referenceRun,saved[+v].measurement||"vanilla");break;
 case 'import':$('importer').click();break;
 case 'report':modal('현재 조합',report()+actions(btn('print','인쇄 / PDF','','btn primary')));break;
 case 'print':$('dialog').close();$('paper').innerHTML=report();window.print();break;
 case 'save':modal('내 조합에 저장',field('이름','<input id="title" maxlength="100" value="'+esc([c.model,c.gpu,c.engine].filter(known).join(' · ')||'새 조합')+'">')+'<p>이 브라우저에만 저장합니다. 비밀번호, 내부 주소 등 민감한 값은 입력하지 마세요.</p>'+actions(btn('commit','저장','','btn primary')));$('title').select();break;
 case 'commit':{let name=$('title').value.trim();if(!name)return;saved.unshift({name,config:{...c},referenceRun:exportBase(),measurement:draftVariant});const ok=writeSaved();$('dialog').close();nav();toast(ok?'내 조합에 저장했습니다.':'브라우저 저장이 차단되었습니다. JSON 파일로 내보내세요.');break}
 case 'remove':modal('저장한 조합 삭제','<p>'+esc(saved[v].name)+'</p>'+actions(btn('close','취소')+btn('delete','삭제',v,'btn danger')));break;
 case 'delete':saved.splice(+v,1);writeSaved();go('saved');break
 }
});
document.addEventListener('change',async ev=>{
 const el=ev.target,v=el.value,k=el.dataset.k,n=el.id;
 if(el.name==='planning-mode'){
   if(tab==='edit')draftVariant=v;
   else if(detail){detail.measurement=v}
   return
 }
 if(n==='importer'){
 try{const file=el.files[0];if(!file||file.size>45000)throw Error();const ob=JSON.parse(await file.text());if(ob.format!=='reference-architecture-v1'||!ob.config||typeof ob.config.model!=='string')throw Error();restoreConfig(ob.config,ob.referenceRun,ob.measurement);toast('조합을 불러왔습니다.')}catch{toast('조합기에서 내보낸 JSON 파일인지 확인하세요.')}el.value='';return}
 if(k){
 if(el.type==='checkbox'){changed(k,el.checked,false);return}
 if(el.type==='number'){if(!el.validity.valid){el.value='';changed(k,'',false);toast('1 이상의 정수를 입력하세요.')}return}
 if(el.tagName==='SELECT'){
 if(v==='__other'){direct.add(k);changed(k,'');document.querySelector('input[data-k="'+k+'"]').focus()}else{direct.delete(k);changed(k,k==='ssd'&&v!==''?v==='true':v)}
 }return}
 if(n==='group'){resetFilter(v);draw();return}
 if(n==='variant'||n==='concurrency'){
 if(n==='variant'){variant=+v;concurrency=''}else concurrency=+v;
 $('side').innerHTML=preview(lookup(f.group,pick));return
 }
 const dims=['model','gpu','engine','mode','precision'];if(dims.includes(n)){f[n]=v;for(let key of dims.slice(dims.indexOf(n)+1))f[key]='';pick='';variant=0;concurrency='';draw()}
});
document.addEventListener('input',ev=>{
 const e=ev.target,k=e.dataset.k;if(!k||e.tagName!=='INPUT'||e.type==='checkbox')return;
 changed(k,e.type==='number'?e.validity.valid&&e.value!==''?Number(e.value):'':e.value.trim(),false)
});
$('dialog').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='title')$('dialog').querySelector('[data-act=commit]').click()});
window.addEventListener('beforeprint',()=>{$('paper').innerHTML=report()});
let lastCheck=0;
async function refresh(manual=false){
 if(busy)return;busy=true;lastCheck=Date.now();status='공개 원본 확인 중';if($('status'))$('status').textContent=status;
 try{
 const {syncCatalog,syncLocal}=await import('./live-catalog.js');
 const [a,b]=await Promise.allSettled([syncCatalog(db),syncLocal(db)]);
 const time=new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});
 const ok=a.status==='fulfilled',lok=b.status==='fulfilled';
 let changed=false;
 if(ok){const d=a.value;changed=db.sha!==d.sha;for(const key of ['yaml','text','recipeImages','variants','sha','recipeUpdatedAt'])db[key]=d[key]}
 if(lok){const d=b.value;changed=changed||db.localSha!==d.localSha;for(const key of ['local','localSha','localUpdatedAt'])db[key]=d[key]}
 status=ok&&lok?'원본 확인 · '+time:ok?'Local 갱신 보류':lok?'InferenceX 갱신 보류':'기본 자료 사용';
 if(changed){if(tab==='recipes'){let prev=pick;for(let key of ['model','gpu','engine','mode','precision'])if(f[key]&&!filtered(key).some(r=>r[key]===f[key]))f[key]='';if(!lookup(f.group,prev))pick='';variant=0;concurrency='';draw()}else if(tab==='edit')update();toast('공개 레시피 목록을 갱신했습니다. 기존 설계값은 유지됩니다.')}
 else if(manual)toast(status);
 }catch{status='기본 자료 사용';if(manual)toast('원본에 연결할 수 없어 기존 자료를 유지합니다.')}
 finally{busy=false;if($('status'))$('status').textContent=status}
}
async function main(){
 const r=await fetch('./catalog.json?rev=2',{credentials:'omit',cache:'no-cache'});if(!r.ok)throw Error('no data');db=await r.json();
 try{saved=JSON.parse(localStorage.getItem(saveKey)||'[]').map(s=>({name:String(s.name),config:sanitize(s.config),referenceRun:s.referenceRun,measurement:s.measurement==='telemetry'?'telemetry':'vanilla'}))}catch{}
 resetFilter('yaml',db.yaml.find(x=>x.model.startsWith('MiniMax-'))?.model||'');
 if(openTarget)openLab();else navigate();ax.init();refresh();setInterval(()=>{if(!document.hidden&&Date.now()-lastCheck>1799000)refresh()},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>1800000)refresh()})
}
main().catch(err=>{console.error(err);$('main').innerHTML='<section class="panel empty"><h2>자료를 열 수 없습니다.</h2><p>네트워크 연결 후 페이지를 새로고침하세요.</p></section>'})
