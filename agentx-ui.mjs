import {PROFILE as P,matchProfile} from './agentx-profile.mjs';

const repo='https://github.com/HojinNam96/agentx-lab';
const hash=new URLSearchParams(location.hash.slice(1));
const session=/^[a-zA-Z0-9_-]{43}$/.test(hash.get('ax')) ? hash.get('ax') : '';
export const openTarget=!!session || location.hash==='#agentx';
if(hash.has('ax'))history.replaceState(null,'',location.pathname+location.search+'#agentx');
const connected=!!session;
const runUrl=id=>repo+'/actions/runs/'+Number(id);
const format=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';

export function labUI({getConfig,open,esc,lab,nice,link,btn,badge,modal}){
  let duration='900',state='연결 전',pending=false,error='',active=null,result=null,history=[],timer,access='',ambiguous=false,retries=0,missing=0;
  const enabled=()=>connected&&access==='online'&&!pending&&!ambiguous&&(!active||active.status==='completed')&&!history.some(a=>a.status!=='completed');
  const action=(name,text,disabled=false,cls='btn sm')=>btn('ax-'+name,text,'',cls,disabled?'disabled':'');
  const refresh=()=>{const el=document.getElementById('ax-panel');if(el)el.innerHTML=content(getConfig())};
  const info=()=>modal('AgentX 실행 조건',
    '<p><strong>공개 기준</strong> · '+link(P.source,'H200 #449931')+' · '+link(P.yaml,'고정 YAML')+'</p>'+
    '<p>Qwen3.8-Flash-Next FP8 · SGLang · TP 2 / EP 2 · 동시 1세션. 공개 실행의 출력은 시스템 전체 '+format(P.reference.outputTokS)+' tok/s입니다.</p>'+
    '<h3>GH200 두 노드로 이식한 범위</h3><ul>'+P.changes.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'+
    '<h3>실행 권한</h3><p>실행 저장소 소유자가 PC에서 <b>Start-AgentX.cmd</b>를 열고 전용 탭의 로컬 네트워크 연결을 허용하면 버튼이 활성화됩니다. '+link(repo,'비공개 실행 저장소')+'에서 실행기를 받을 수 있습니다.</p>'+
    '<p>실행기는 GitHub CLI를 사용합니다. 페이지는 고정 프로필 ID, 점검 또는 실측, 시간만 실행기에 보냅니다. GitHub 토큰이나 서버 비밀번호를 입력하지 마세요.</p>'+
    '<p>점검은 A의 환경과 Slurm 노드 목록을 확인합니다. 실측은 유휴 GPU 두 장을 할당해 이미지를 검증하고, 별도 Slurm 작업에서 모델을 띄워 요청을 전송합니다. 측정 후 서버 프로세스를 종료하고 집계만 비공개 저장소에 14일간 보관합니다.</p>');
  function summary(){
    let x='';
    if(error)x+='<p class="ax-error" role="alert">'+esc(error)+'</p>';
    if(active){
      const s=active.status==='completed'?(active.conclusion==='success'?'완료':active.conclusion==='cancelled'?'취소':'실행 실패'):active.status==='in_progress'?'실행 중':'대기 중';
      x+='<div class="ax-line"><b>'+esc(active.display_title?.includes('check')?'환경 점검':'성능 측정')+' · '+s+'</b>'+link(runUrl(active.id),'Actions #'+Number(active.run_number))+'</div>';
      if(active.status==='completed'&&!result&&!pending)x+='<p class="mini">집계 파일이 없습니다. Actions 로그 또는 보관 기한을 확인하세요.</p>';
    }
    if(result?.status==='failed')x+='<p class="ax-error">'+esc(result.error||'검증 실패')+'</p>';
    if(result?.status==='checked')x+='<p class="ax-success">A 실행 환경과 두 노드 등록 확인 · GPU 할당 없음</p>';
    if(result?.status==='success'&&result.metrics&&active?.conclusion==='success'){
      const m=result.metrics;
      x+='<div class="ax-line"><b>Slurm #'+esc(result.job_id)+'</b><span>'+format(m.measured_s,1)+'초 · 성공 '+format(m.requests,0)+'건 · 오류 '+format(m.errors,0)+'건</span></div>'+
        '<div class="ax-metrics">'+[['시스템 출력',format(m.output_tps),'tok/s'],['TTFT p95',format(m.ttft_p95_s,3),'초'],['ITL p95',format(m.itl_p95_ms),'ms']].map(([t,v,u])=>'<div><small>'+t+'</small><b>'+v+'</b><small>'+u+'</small></div>').join('')+'</div>'+
        '<p class="mini">GPU당 '+format(m.output_tps_per_gpu)+' tok/s · 요청 지연 p95 '+format(m.e2el_p95_s,3)+'초</p>'+
        ['A','B'].map(k=>{const t=result.telemetry?.[k];return t?'<p class="mini">'+k+' · 평균 '+format(t.power_w,1)+' W · 최대 HBM '+format(t.hbm_peak_gib,1)+' GiB · CPU '+format(t.cpu_cores,2)+'코어</p>':''}).join('')+
        action('download','집계 JSON 저장',false,'textbtn');
    }
    if(history.length>1)x+='<label class="ax-history">최근 실행<select id="ax-history" '+(pending?'disabled':'')+'>'+history.map(h=>'<option value="'+Number(h.id)+'" '+(active?.id===h.id?'selected':'')+'>#'+Number(h.run_number)+' · '+esc(h.display_title)+' · '+esc(h.conclusion||h.status)+'</option>').join('')+'</select></label>';
    return x?'<div class="ax-out" aria-live="polite">'+x+'</div>':'';
  }
  function content(c){
    const {ok,differences}=matchProfile(c);
    const top='<div class="between"><h2>AgentX 실행</h2>'+badge(ok?'이식 조합 일치':'조건 '+differences.length+'개 차이',ok?'ok':'warn')+'</div>';
    if(!ok)return top+'<p class="muted">현재 실행 가능한 대상은 Qwen3.8-Flash-Next FP8 · GH200 두 대입니다.</p>'+
      '<details><summary>다른 설정 보기</summary><ul>'+differences.map(({key,expected,actual})=>'<li><b>'+esc(lab[key]||key)+'</b> '+esc(nice(actual))+' → '+esc(nice(expected))+'</li>').join('')+'</ul></details>'+
      '<div class="actions">'+action('target','GH200 조합 열기')+action('run','배포 후 측정',true)+'</div>';
    return top+'<div class="ax-lead"><b>GH200 × 2 · SGLang FP8</b><p class="muted">통합 워커 1개 · TP 2 / EP 2 · 동시 1세션</p></div>'+
      '<p class="mini">H200 '+link(P.source,'#449931')+'의 원본 이미지에서 Arm64를 사용합니다. 두 노드 연결과 SDPA 인자를 추가했습니다. '+action('info','변경점 보기',false,'textbtn')+'</p>'+
      '<div class="ax-line">'+badge(connected?state:'조회 전용',!connected?'':access==='online'?'ok':'warn')+
      (connected?action('refresh','상태 갱신',pending,'textbtn'):action('info','실행기 연결 방법',false,'textbtn'))+'</div>'+
      '<div class="ax-controls"><select id="ax-duration" aria-label="측정 시간" '+(pending?'disabled':'')+'><option value="900" '+(duration==='900'?'selected':'')+'>15분 · 단축</option><option value="3600" '+(duration==='3600'?'selected':'')+'>60분 · 원본 시간</option></select>'+
      action('check','환경 점검',!enabled())+'</div>'+action('run','배포 후 성능 측정',!enabled(),'btn primary ax-go')+
      '<p class="mini">'+(connected?'실측은 GPU 2장을 사용합니다. 준비 시간과 마지막 응답 대기 시간은 별도입니다.':'PC에서 Start-AgentX.cmd를 열면 전용 탭에서 실행할 수 있습니다.')+'</p>'+summary();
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
    clearTimeout(timer);pending=true;error='';state=mode?'제출 중':'확인 중';refresh();
    try{
      if(mode){
        ambiguous=true;
        const reply=await api('submit',{profile:P.id,mode,duration});
        id=reply.id;result=null;
        active={id,status:'queued',display_title:mode,run_number:0};
      }
      const s=await api('state',{});
      history=s.runs;
      access=s.runner;
      ambiguous=false;
      if(!id)id=(active&&active.status!=='completed'?active.id:0)||history.find(x=>x.status!=='completed')?.id||history[0]?.id;
      if(id){
        const d=await api('run',{id});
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
    if(e.target.id==='ax-duration')duration=e.target.value;
    if(e.target.id==='ax-history')update('',Number(e.target.value));
  });
  return {handle,init:()=>{if(connected)update()},panel:c=>'<section id="ax-panel" class="panel result">'+content(c)+'</section>'};
}
