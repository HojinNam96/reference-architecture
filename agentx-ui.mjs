import {PROFILE as P,matchProfile} from './agentx-profile.mjs?rev=5';

const repo='https://github.com/HojinNam96/agentx-lab';
const hash=new URLSearchParams(location.hash.slice(1));
const session=/^[a-zA-Z0-9_-]{43}$/.test(hash.get('ax')) ? hash.get('ax') : '';
export const openTarget=!!session || location.hash==='#agentx';
if(hash.has('ax'))history.replaceState(null,'',location.pathname+location.search+'#agentx');
const connected=!!session;
const runUrl=id=>repo+'/actions/runs/'+Number(id);
const format=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';

const variants={vanilla:'Vanilla',telemetry:'Telemetry'};
const signals={
  power_w:['GPU 전력','W',1],
  hbm_gib:['HBM 사용량','GiB',1],
  cpu_cores:['Slurm CPU','코어',2],
  ttft_ms:['첫 토큰 지연','ms',1],
  e2el_ms:['전체 요청 지연','ms',1]
};
const sources=key=>['ttft_ms','e2el_ms'].includes(key)?['client']:['A','B'];
const elapsed=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const variantOf=(run,result)=>{
  const key=result?.variant||run.display_title?.trim().split('•').pop().trim();
  return Object.hasOwn(variants,key)?variants[key]:'기존 실행';
};
const statusOf=run=>run.status==='completed'?(run.conclusion==='success'?'완료':run.conclusion==='cancelled'?'취소':'실행 실패'):run.status==='in_progress'?'실행 중':'대기 중';
const modeOf=run=>run.display_title?.includes('check')?'환경 점검':'성능 측정';
const xAt=(times,i)=>times.length===1?150:300*(times[i]-times[0])/(times.at(-1)-times[0]);
function reading(series,key,i){
  const [,unit,digits]=signals[key];
  return '<b>'+elapsed(series.t_s[i])+'</b>'+sources(key).map(n=>
    '<span class="ax-'+n+'">'+(n==='client'?'요청':n)+' '+format(series[n]?.[key]?.[i],digits)+' '+unit+'</span>'
  ).join('');
}

// Only numeric series, never chart markup or URLs from an artifact.
function plot(series,key,index){
  const times=series?.t_s;
  if(!Array.isArray(times)||!times.length||times.length>90||!times.every((s,i)=>Number.isFinite(s)&&s>=0&&(!i||s>times[i-1])))return '';
  const keys=Object.keys(signals).filter(k=>sources(k).some(n=>Array.isArray(series[n]?.[k])&&times.some((_,i)=>Number.isFinite(series[n][k][i]))));
  if(!keys.length)return '';
  if(!keys.includes(key))key=keys[0];
  const nodes=sources(key);
  const [label,,digits]=signals[key];
  const samples=nodes.map(n=>times.map((_,i)=>series[n]?.[key]?.[i]));
  const values=samples.flat().filter(Number.isFinite);
  const low=Math.min(...values),high=Math.max(...values),pad=Math.max((high-low)*.12,10**-digits);
  const min=Math.max(0,low-pad),max=high+pad;
  const x=i=>xAt(times,i);
  const y=v=>80*(max-v)/(max-min);
  const lines=samples.map((vals,k)=>{
    let d='',dots='';
    vals.forEach((v,i)=>{
      if(!Number.isFinite(v))return;
      d+=(Number.isFinite(vals[i-1])?'L':'M')+x(i)+' '+y(v)+' ';
      if(!Number.isFinite(vals[i-1])&&!Number.isFinite(vals[i+1]))dots+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="2"/>';
    });
    return '<g class="ax-'+nodes[k]+'"><path vector-effect="non-scaling-stroke" fill="none" d="'+d+'"/>'+dots+'</g>';
  }).join('');
  const i=Math.max(0,Math.min(index??times.length-1,times.length-1));
  return '<div class="ax-chart"><div class="ax-line"><b>구간 평균</b><select id="ax-signal" aria-label="시계열 지표">'+keys.map(k=>'<option value="'+k+'" '+(k===key?'selected':'')+'>'+signals[k][0]+' ('+signals[k][1]+')</option>').join('')+'</select></div>'+
    '<div class="ax-chart-body"><small>'+format(max,digits)+'</small><small>'+format(min,digits)+'</small>'+
    '<svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="'+label+' 추이'+(nodes.length>1?', 노드 A 실선, 노드 B 점선':'')+'">'+lines+
    '<line id="ax-cursor" x1="'+x(i)+'" x2="'+x(i)+'" y1="0" y2="80"/></svg>'+
    '<input type="range" id="ax-sample" min="0" max="'+(times.length-1)+'" value="'+i+'" aria-label="경과 시간 (분:초)" aria-valuetext="'+elapsed(times[i])+'">'+
    '<small class="ax-line"><span>'+elapsed(times[0])+'</span><span>'+elapsed(times.at(-1))+'</span></small></div>'+
    '<output for="ax-sample" class="ax-line" id="ax-reading">'+reading(series,key,i)+'</output></div>';
}

export function labUI({takeResult,getConfig,open,esc,lab,nice,link,btn,badge,modal,getVariant=()=>'telemetry',setVariant,canSubmit=()=>false}){
  let duration='900',state='연결 전',pending=false,error='',active=null,result=null,history=[],timer,access='',ambiguous=false,retries=0,missing=0;
  let allowed=Object.keys(variants),legacy=false,signal='power_w',sample=null,offline=null;
  const enabled=()=>connected&&access==='online'&&canSubmit()&&allowed.includes(getVariant())&&!pending&&!ambiguous&&(!active||active.status==='completed')&&!history.some(a=>a.status!=='completed');
  const action=(name,text,disabled=false,cls='btn sm')=>btn('ax-'+name,text,'',cls,disabled?'disabled':'');
  const refresh=()=>{const el=document.getElementById('ax-panel');if(el)el.innerHTML=content(getConfig())};
  const info=()=>modal('AgentX 실행 조건',
    '<p><strong>공개 기준</strong> · '+link(P.source,'H200 #449931')+' · '+link(P.yaml,'고정 YAML')+'</p>'+
    '<p>Qwen3.8-Flash-Next FP8 · SGLang · TP 2 / EP 2 · 동시 1세션. 공개 실행의 출력은 시스템 전체 '+format(P.reference.outputTokS)+' tok/s입니다.</p>'+
    '<h3>GH200 두 노드로 이식한 범위</h3><ul>'+P.changes.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'+
    '<h3>실행기 연결</h3><p>'+link(repo,'비공개 실행 저장소')+' 소유자가 PC에서 <b>pc/Start-AgentX.cmd</b>를 열고 전용 탭의 로컬 네트워크 연결을 허용하면 GitHub CLI로 실행할 수 있습니다.</p>'+
    '<p>이 페이지는 등록된 프로필 ID와 작업 종류, 시간, 실행 모드만 PC 실행기에 보냅니다. GitHub 토큰이나 서버 비밀번호를 입력하지 마세요.</p>'+
    '<p>환경 점검은 GPU를 할당하지 않습니다. 성능 측정은 두 GPU를 할당해 이미지를 검증하고 Slurm으로 서버를 띄워 요청을 전송합니다. 측정이 끝나면 서버 프로세스를 종료합니다. 비공개 Actions의 집계 파일은 14일 동안 보관합니다.</p>');
  function telemetry(r){
    if(r.variant==='vanilla')return '<p class="mini">Vanilla 실행은 벤치마크 결과만 표시합니다.</p>';
    const head=Number.isFinite(r.metrics.gpu_j_per_output_token)?'<div class="ax-line"><span>출력 토큰당 GPU 에너지</span><b>'+format(r.metrics.gpu_j_per_output_token,3)+' J/token</b></div>':'';
    const table=['A','B'].map(k=>{
      const t=r.telemetry?.[k];
      return '<tr><th scope="row">'+k+'</th><td>'+format(t?.power_w,1)+'</td><td>'+format(t?.hbm_peak_gib,1)+'</td><td>'+format(t?.cpu_cores,2)+'</td></tr>';
    }).join('');
    const stats=r.telemetry?.A||r.telemetry?.B?'<table class="ax-table" aria-label="노드별 측정값"><thead><tr><th>노드</th><th>평균 GPU<br>전력 (W)</th><th>최대 HBM<br>사용량 (GiB)</th><th>평균 CPU<br>코어 수</th></tr></thead><tbody>'+table+'</tbody></table>':'<p class="mini">노드별 측정값이 없습니다.</p>';
    const note=r.series?'<p class="mini">측정 시작 후 경과 시간(분:초)별 평균입니다. 요청 지연은 요청 시작 시각으로 묶습니다. 5초를 넘는 수집 공백이 있는 노드 지표는 제외합니다.</p>':'';
    const tail=Number.isFinite(r.metrics.ttft_ms_p99)?'<p class="mini">TTFT p99 '+format(r.metrics.ttft_ms_p99,1)+' ms · 응답 지연 p99 '+format(r.metrics.e2el_ms_p99,1)+' ms</p>':'';
    return head+stats+tail+plot(r.series,signal,sample)+note;
  }
  function trackingStatus(r){
    const id=r.mlflow?.run_id,logged=r.mlflow?.status==='recorded'&&typeof id==='string'&&/^[a-f0-9]{32}$/i.test(id);
    const msg=logged?'기록 완료':r.variant==='vanilla'?'Vanilla · 미기록':r.mlflow?.status==='failed'?'기록 실패 · 집계 파일 보존':r.mlflow?.status==='not_configured'?'러너 저장 미설정':r.mlflow?.status==='disabled'?'기록 안 함':'기록 정보 없음';
    return '<div class="mf-status"><div class="ax-line"><b>MLflow</b>'+badge(msg,logged?'ok':r.mlflow?.status==='failed'?'warn':'')+'</div>'+
     (logged?'<div class="mf-run-ref"><code>'+esc(id)+'</code>'+btn('mf-copy','Run ID 복사',id.toLowerCase(),'textbtn')+'</div>':'')+
     '<div class="actions">'+action('compare','실험 비교에 추가',false,'btn sm')+
     (logged?btn('mf-connect','Run 조회',id.toLowerCase(),'textbtn'):'')+(offline?'':action('download','집계 JSON 저장',false,'textbtn'))+'</div></div>';
  }
  function summary(result){
    let x='';
    if(error)x+='<p class="ax-error" role="alert">'+esc(error)+'</p>';
    if(offline)x+='<div class="ax-line"><b>로컬 파일 · '+variantOf({},offline)+'</b>'+action('unload','파일 닫기',false,'textbtn')+'</div>';
    else if(active){
      if(history.length>1)x+='<label class="ax-history">실행 이력<select id="ax-history" '+(pending?'disabled':'')+'>'+history.map(h=>'<option value="'+Number(h.id)+'" '+(active.id===h.id?'selected':'')+'>#'+Number(h.run_number)+' · '+variantOf(h)+' · '+modeOf(h)+' · '+statusOf(h)+'</option>').join('')+'</select></label>';
      x+='<div class="ax-line"><b>'+variantOf(active,result)+' · '+modeOf(active)+' · '+statusOf(active)+'</b>'+link(runUrl(active.id),'Actions'+(active.run_number?' #'+Number(active.run_number):''))+'</div>';
      if(active.status==='completed'&&!result&&!pending)x+='<p class="mini">집계 파일이 없습니다. Actions 로그 또는 보관 기한을 확인하세요.</p>';
    }
    if(result?.status==='failed')x+='<p class="ax-error">'+esc(result.error||'검증 실패')+'</p>';
    if(result?.status==='checked')x+='<p class="ax-success">실행 환경과 노드 2대 등록 확인 · GPU 할당 없음 · MLflow 기록 점검 제외</p>';
    if(result?.status==='success'&&result.metrics&&(offline||active?.conclusion==='success')){
      const m=result.metrics;
      x+='<div class="ax-line"><b>Slurm #'+esc(result.job_id)+'</b><span>'+format(m.measured_s,1)+'초 · 성공 '+format(m.requests,0)+'건 · 오류 '+format(m.errors,0)+'건</span></div>'+
        '<div class="ax-metrics">'+[['시스템 출력',format(m.output_tps),'tok/s'],['TTFT p95',format(m.ttft_p95_s,3),'초'],['ITL p95',format(m.itl_p95_ms),'ms']].map(([t,v,u])=>'<div><small>'+t+'</small><b>'+v+'</b><small>'+u+'</small></div>').join('')+'</div>'+
        '<p class="mini">GPU당 '+format(m.output_tps_per_gpu)+' tok/s · TPOT p95 '+format(m.tpot_p95_ms)+' ms · 요청 지연 p95 '+format(m.e2el_p95_s,3)+'초</p>'+
        trackingStatus(result)+telemetry(result);
    }
    return x?'<div class="ax-out" aria-live="polite">'+x+'</div>':'';
  }
  function options(){
    const v=getVariant();
    const radios=Object.entries(variants).map(([key,name])=>
      '<label class="ax-mode"><input type="radio" name="ax-variant" value="'+key+'" '+(v===key?'checked ':'')+(!allowed.includes(key)||pending?'disabled':'')+'>'+name+'</label>').join('');
    const note=legacy?'이전 실행기는 Telemetry만 지원합니다. 두 모드를 모두 쓰려면 PC 실행기를 업데이트하세요.':
      !allowed.includes(v)?'이 실행기에서 지원하는 모드를 선택하세요.':
      v==='vanilla'?'기본 이미지로 처리량과 지연을 측정합니다. 노드별 지표는 결과에서 제외합니다.':
      'GPU 전력, HBM, CPU, 지연 추이를 집계합니다. MLflow가 러너에 설정되면 실험 조건과 측정값을 자동 기록합니다.';
    return '<fieldset class="ax-modes"><legend>실행 모드</legend><div>'+radios+'</div></fieldset><p class="mini">'+note+'</p>';
  }
  function content(c){
    const {ok,differences}=matchProfile(c);
    const top='<div class="between"><h2>AgentX 실행</h2>'+badge(ok?'등록된 조합':'조건 '+differences.length+'개 차이',ok?'ok':'warn')+'</div>';
    if(!ok)return top+'<p class="muted">현재 실행 가능한 대상은 Qwen3.8-Flash-Next FP8 · GH200 두 대입니다.</p>'+
      '<details><summary>다른 설정 보기</summary><ul>'+differences.map(({key,expected,actual})=>'<li><b>'+esc(lab[key]||key)+'</b> '+esc(nice(actual))+' → '+esc(nice(expected))+'</li>').join('')+'</ul></details>'+
      '<div class="actions">'+action('target','GH200 조합 열기')+action('run','배포 후 측정',true)+'</div>';
    return top+'<div class="ax-setup"><div class="ax-config"><p class="muted"><b>GH200 × 2 · SGLang FP8</b><br>통합 워커 1개 · TP 2 / EP 2 · 동시 1세션</p>'+
      '<p class="mini">H200 '+link(P.source,'#449931')+' 이식판 · '+action('info','변경점 보기',false,'textbtn')+'</p>'+options()+'</div>'+
      '<div class="ax-launch"><div class="ax-line">'+badge(connected?state:'조회 전용',!connected?'':access==='online'?'ok':'warn')+
      (connected?action('refresh','상태 갱신',pending,'textbtn'):action('info','실행기 연결 방법',false,'textbtn'))+'</div>'+
      '<div class="ax-controls"><select id="ax-duration" aria-label="측정 시간" '+(pending?'disabled':'')+'><option value="900" '+(duration==='900'?'selected':'')+'>15분 · 단축</option><option value="3600" '+(duration==='3600'?'selected':'')+'>60분 · 원본 시간</option></select>'+
      action('check','환경 점검',!enabled())+'</div>'+action('run','배포 후 성능 측정',!enabled(),'btn primary ax-go')+
      '<p class="mini">'+(connected?'GitHub Actions에서 GPU 2장을 사용합니다. 준비 시간과 마지막 응답 대기는 별도입니다.':'PC에서 Start-AgentX.cmd를 열면 전용 탭에서 실행할 수 있습니다.')+'</p></div></div>'+
      '<div class="ax-line ax-file">'+action('upload','저장한 결과 열기',pending,'textbtn')+btn('tab','MLflow 실험 보기 ›','mlflow','textbtn')+'</div>'+summary(offline||result);
  }
  async function api(route,body){
    let r;
    try{
      r=await fetch('http://127.0.0.1:17439/'+route,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-AgentX-Session':session},body:JSON.stringify(body),signal:AbortSignal.timeout(95000)});
    }catch{throw Error('PC 실행기와 연결할 수 없습니다. 실행기 창과 로컬 네트워크 권한을 확인하세요.')}
    const data=await r.json();
    if(!r.ok)throw Error(data.error||'연결 오류');
    return data;
  }
  async function update(mode='',id=0){
    if(!connected||pending)return;
    if(mode&&(!enabled()||!matchProfile(getConfig()).ok||!P.durations.includes(Number(duration))))return;
    const variant=getVariant();
    if(mode&&!Object.hasOwn(variants,variant))return;
    clearTimeout(timer);pending=true;error='';state=mode?'제출 중':'확인 중';refresh();
    try{
      if(mode){
        offline=null;
        ambiguous=true;
        const reply=await api('submit',{profile:P.id,mode,duration,...(legacy?{}:{variant})});
        id=reply.id;result=null;
        active={id,status:'queued',display_title:mode+' • '+variant,run_number:0};
        signal='power_w';sample=null;
      }
      const s=await api('state',{});
      history=s.runs;
      legacy=s.variants===undefined;
      allowed=legacy?['telemetry']:Object.keys(variants).filter(key=>Array.isArray(s.variants)&&s.variants.includes(key));
      if(legacy&&canSubmit()&&getVariant()!=='telemetry')setVariant?.('telemetry');
      access=s.runner;
      ambiguous=false;
      if(!id)id=(active&&active.status!=='completed'?active.id:0)||history.find(x=>x.status!=='completed')?.id||history[0]?.id;
      if(id){
        const d=await api('run',{id});
        if(active?.id!==id){signal='power_w';sample=null}
        active=d.run;result=d.result;
        history=[active,...history.filter(x=>x.id!==id)].sort((a,b)=>b.run_number-a.run_number);
      }
      retries=0;
      missing=active?.conclusion==='success'&&!result?missing+1:0;
      state=access==='online'?'Runner 온라인':access==='busy'?'Runner 사용 중':'Runner 오프라인';
    }catch(e){
      error=e.message+(ambiguous?' 중복 실행을 피하려면 상태를 갱신하세요.':'');
      access='';state='확인 필요';
    }finally{
      pending=false;refresh();
      if(error&&retries++<3)timer=setTimeout(()=>update('',id),15000);
      else if(!error&&(active&&active.status!=='completed'||access==='busy'||history.some(x=>x.status!=='completed')||(missing>0&&missing<=3)))timer=setTimeout(()=>update(),15000);
    }
  }
  const handle=a=>{
    if(a==='unload'){offline=null;signal='power_w';sample=null;refresh()}
    if(a==='upload'&&!pending){
      const el=document.createElement('input');el.type='file';el.accept='.json,application/json';
      el.onchange=async()=>{
        try{
          const f=el.files?.[0];if(!f)return;
          if(f.size>65536)throw Error();
          const obj=JSON.parse(await f.text());
          if(obj.schema!==1||obj.profile!==P.id||obj.reference!==P.runId||obj.status!=='success'||
            !Number.isFinite(obj.metrics?.output_tps)||!Number.isSafeInteger(obj.metrics?.requests)||
            !/^\d+$/.test(String(obj.job_id))||!canSubmit()||pending)throw Error();
          offline=obj;signal='power_w';sample=null;refresh();
        }catch{modal('집계 파일 확인','<p>이 프로필에서 저장한 성공한 실측의 집계 JSON을 선택하세요.</p>')}
      };
      el.click();
    }
    if(a==='compare')takeResult(offline||result);
    if(a==='target')open();
    if(a==='info')info();
    if(a==='refresh')update();
    if(a==='run'||a==='check')update(a);
    if(a==='download'&&result){
      const e=document.createElement('a');e.download='agentx-'+active.id+'.json';
      e.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));e.click();setTimeout(()=>URL.revokeObjectURL(e.href),1000);
    }
  };
  document.addEventListener('change',e=>{
    if(e.target.name==='ax-variant'&&e.target.checked&&e.target.closest('#ax-panel')&&allowed.includes(e.target.value)&&!pending){
      const v=e.target.value;
      setVariant?.(v);
      document.querySelector('#ax-panel input[name=ax-variant]:checked')?.focus({preventScroll:true});
    }
    if(e.target.id==='ax-signal'&&Object.hasOwn(signals,e.target.value)){
      signal=e.target.value;
      refresh();
      document.getElementById('ax-signal')?.focus({preventScroll:true});
    }
    if(e.target.id==='ax-duration')duration=e.target.value;
    if(e.target.id==='ax-history')update('',Number(e.target.value));
  });
  document.addEventListener('input',e=>{
    const series=(offline||result)?.series;
    if(e.target.id!=='ax-sample'||!series)return;
    sample=Number(e.target.value);
    const chart=e.target.closest('.ax-chart');
    if(!chart)return;
    const key=chart.querySelector('#ax-signal').value;
    const cursor=chart.querySelector('#ax-cursor');
    for(const attr of ['x1','x2'])cursor.setAttribute(attr,xAt(series.t_s,sample));
    chart.querySelector('#ax-reading').innerHTML=reading(series,key,sample);
    e.target.setAttribute('aria-valuetext',elapsed(series.t_s[sample]));
  });
  return {handle,init:()=>{if(connected)update()},panel:c=>'<section id="ax-panel" class="panel result">'+content(c)+'</section>'};
}
