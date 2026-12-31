// The UI describes one reviewed port. The runner must independently enforce its
// own allowlist. Never turn an editable catalog URL, image or field into a command.
const commit = 'ef3abaa136f8256526a348b7384474c14a47c15d';

export const PROFILE = Object.freeze({
  id: 'gh200-q38-449931',
  runId: 449931,
  source: 'https://inferencex.semianalysis.com/api/v1/reproduce?id=449931',
  yaml: 'https://github.com/SemiAnalysisAI/InferenceX/blob/' + commit +
    '/inferencex-e2e/benchmarks/single_node/srt-slurm-recipes/qwen3.8next/sglang/h200-fp8-mtp/agentic.yaml#L42-L52',
  variant: 'override_tp2_c1',
  commit,
  modelId: 'Qwen/Qwen3.8-Flash-Next-FP8',
  image: 'lmsysorg/sglang:nightly-dev-cu13-20261212-ef615896@sha256:439f64f30053fcf3bdf291232a1aaf03f74bb60646d2f5af86e58886455d400e',
  arm64: 'sha256:40936e90042948aeb86b8690111f4e6b48301f6ef62b3ce52db6b6334abc2641',
  dataset: 'semianalysis_cc_traces_weka_062126_256k',
  durations: Object.freeze([900, 3600]),
  reference: Object.freeze({
    gpu: 'H200', nodes: 1, gpusPerNode: 8, activeGpus: 2, duration: 3600,
    outputTokS: 145.97281, ttftP95S: 1.31688, itlP90Ms: 4.85, requests: 547
  }),
  changes: Object.freeze([
    'H200 한 서버에서 쓴 GPU 두 장을 GH200 두 서버에 한 장씩 배치합니다. 통합 워커 한 개가 RoCE로 두 GPU를 연결합니다.',
    '공개 SGLang 이미지의 Arm64 버전을 사용하고 실행 인자에 멀티노드 설정과 --mm-attention-backend sdpa를 추가합니다.',
    '호스트에서 AgentX 1.0.14로 Weka 256K 트레이스를 재생합니다. 동시 1세션과 MTP 수락 길이 2.32 모사 설정을 유지합니다.',
    '15분은 단축 실험입니다. 60분을 선택해도 장치와 통신 구성이 달라 공개 H200 점수와 직접 비교하기 어렵습니다.',
    '두 모드의 서빙 이미지와 실행 인자는 같습니다. Vanilla는 벤치마크 결과만 반환합니다. Telemetry는 기존 노드 수집 기록에서 전력, HBM, CPU를 집계합니다. 모드 전환은 서버의 상시 모니터링 설정을 바꾸지 않습니다.'
  ])
});

// Mirrors the complete reference-architecture-v1 editor state, including
// empty fields for the inactive split mode. No implicit defaults on submit.
const target = Object.freeze({
  model: 'Qwen3.8-Flash-Next', gpu: 'GH200', precision: 'FP8', engine: 'SGLang',
  mode: 'agg', nodes: 2, gpusPerNode: 1, deploy: 'Slurm', runtime: 'Pyxis + Enroot',
  router: 'none', host: 'none', transfer: 'none', store: 'none', ssd: false,
  clients: 1, workload: 'AgentX', fabric: 'RoCE',
  p: '', d: '', pw: '', dw: '', agg: 1, aw: 2,
  pTp: '', pEp: '', pPp: '', dTp: '', dEp: '', dPp: '', tp: 2, ep: 2, pp: 1,
  otel: false, dcgm: false, prom: true, grafana: true, runai: false
});

export function targetConfig() {
  return { ...target };
}

export function matchProfile(config) {
  const input = config && typeof config === 'object' && !Array.isArray(config) ? config : {};
  const differences = [];
  for (const [key, expected] of Object.entries(target)) {
    const actual = Object.hasOwn(input, key) ? input[key] : undefined;
    if (actual !== expected) differences.push({ key, expected, actual });
  }
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(target, key)) differences.push({ key, expected: undefined, actual: input[key] });
  }
  return { ok: differences.length === 0, differences };
}
