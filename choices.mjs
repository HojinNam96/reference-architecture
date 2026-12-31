// The same option catalog drives editor controls and the expandable comparison rows.
export const fixedChoices = {
  deploy: ['Slurm','Kubernetes','Kubernetes + Slinky','직접 실행'],
  runtime: ['Pyxis + Enroot','containerd','CRI-O','Docker','호스트 직접 실행'],
  fabric: ['InfiniBand','RoCE','Ethernet / TCP','단일 노드'],
  workload: ['AgentX','InferenceX 8K/1K','InferenceX 1K/1K','AA-AgentPerf','AA-AgentPerf-Local','AIPerf','SA-Bench','자체 부하'],
  mode: ['agg','pd'],
  ssd: [true,false]
};
export const extraChoices = {
  gpu: ['GH200','H200'],
  model: ['Qwen3.8-Flash-Next'],
  precision: ['BF16','FP16','FP32','INT8','INT4','NVFP4','MXFP4'],
  router: ['llm-d','Dynamo','none'],
  host: ['HiCache','LMCache','vLLM CPU','none'],
  transfer: ['Mooncake TE','NIXL','none'],
  store: ['Mooncake Store','Redis','none']
};
const notes = new Map(Object.entries({
  deploy: '노드와 GPU를 할당하고 작업 또는 서비스를 배포하는 방식입니다.',
  runtime: '배포 환경이 노드에서 프로세스와 컨테이너를 시작하는 방식입니다.',
  router: '요청을 받을 워커를 선택합니다. 엔진 내부의 배치 스케줄링과 구분합니다.',
  engine: '모델을 적재하고 요청을 배치해 추론합니다. 엔진을 바꾸면 캐시와 전송 방식도 확인하세요.',
  mode: '통합 워커는 프리필과 디코드를 함께 수행합니다. 분리 구성은 역할별 워커와 KV 전달 경로가 필요합니다.',
  host: 'GPU 밖에 KV를 보관하고 다시 불러오는 계층입니다. 엔진별 연동 범위가 다릅니다.',
  store: '여러 워커가 KV를 저장하거나 공유하는 백엔드입니다. 저장소 선택만으로 SSD 사용이 확정되지는 않습니다.',
  transfer: '분리된 프리필과 디코드 워커 사이에서 KV를 전송합니다.',
  ssd: 'KV를 SSD에 내리는 옵션입니다. 백엔드의 디스크 설정과 용량을 별도로 확인하세요.',
  model: '모델 가중치, 정밀도와 엔진의 지원 버전을 함께 확인하세요.',
  gpu: '장치가 달라지면 메모리 용량, 호스트 아키텍처와 이미지 지원 범위를 확인하세요.',
  fabric: '노드 간 통신 경로입니다. 단일 노드의 GPU 간 연결과 구분합니다.',
  precision: '모델 형식과 사용 가능한 연산 커널에 영향을 줍니다.',
  workload: '부하의 종류를 선택합니다. 트레이스 재생과 고정 길이 요청은 서로 다른 실험입니다.'
}));
const definitions = new Map(Object.entries({
  'Slurm':'작업 단위 자원 할당', 'Kubernetes':'Pod와 서비스 관리', 'Kubernetes + Slinky':'Kubernetes에서 Slurm 운영',
  'Dynamo':'분산 추론 요청 라우팅', 'llm-d':'Kubernetes 기반 추론 서비스',
  'HiCache':'SGLang 계층형 KV 캐시', 'LMCache':'엔진에 연동하는 KV 캐시', 'vLLM CPU':'vLLM 호스트 메모리 오프로딩',
  'Mooncake Store':'분산 KV 저장소', 'Mooncake TE':'Mooncake 전송 엔진', 'NIXL':'전송 백엔드 추상화',
  'AgentX':'에이전트 트레이스 재생', 'AIPerf':'부하 생성과 성능 측정'
}));

export function summaryRows({x, lab, nice, esc, btn, optionsFor, isCustom}) {
  const keys = ['model','gpu','precision','deploy','runtime','fabric','router','engine','mode','host','transfer','store','ssd','workload'];
  const rows = keys.map(k=>{
    const values = optionsFor(k).filter(v=>v!==x[k]);
    const blocked = k==='transfer' && x.mode==='agg';
    const items=values.map(v=>{
      const desc=definitions.get(v);
      return btn('alternative',esc(nice(v))+(desc?'<small>'+esc(desc)+'</small>':''),v,'candidate','data-key="'+k+'"');
    }).join('');
    const choices=blocked ? '<p>통합 워커 구성에서는 P/D 전송을 사용하지 않습니다. 먼저 서빙 방식을 P/D 분리로 변경하세요.</p>'
      : '<strong>다른 선택지</strong><div class="candidates">'+items+'</div><p>'+(isCustom?'누르면 현재 조합에 적용합니다.':'누르면 Custom 조합으로 복사해 적용합니다.')+' 호환성은 조합에 따라 달라집니다.</p>';
    return '<details class="choice" name="summary-'+(isCustom?'custom':'recipe')+'"><summary><span>'+esc(lab[k])+'</span><b>'+esc(nice(x[k]))+'</b><i aria-hidden="true"></i></summary>'+
      '<div class="bubble"><p>'+esc(notes.get(k))+'</p>'+choices+'</div></details>';
  });
  return '<section class="panel result choices"><div class="between"><h2>구성 요약</h2>'+(isCustom?btn('report','전체 보기','','textbtn'):'')+'</div>'+
    '<p class="mini">항목을 눌러 역할과 다른 선택지를 비교하세요.</p>'+rows.join('')+'</section>';
}
