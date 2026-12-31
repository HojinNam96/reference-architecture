import { matchProfile } from './agentx-profile.mjs?rev=4';

// These checks describe the editor's model of a deployment, never grant dispatch.
const present = v => v != null && String(v).trim() !== '';
const eq = (a, b) => present(a) && present(b) &&
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const base = ['model', 'gpu', 'precision', 'engine', 'mode'];
const dimensions = {
  agg: [['통합', 'agg', 'aw', 'tp', 'pp', 'ep']],
  pd: [['Prefill', 'p', 'pw', 'pTp', 'pPp', 'pEp'], ['Decode', 'd', 'dw', 'dTp', 'dPp', 'dEp']]
};

function conflicts(c, groups) {
  const issues = [];
  if (['nodes', 'gpusPerNode', 'clients'].some(k => present(c[k]) && !(Number.isInteger(c[k]) && c[k] > 0)))
    issues.push('노드 수, 노드당 장치 수와 동시성은 1 이상의 정수여야 합니다.');
  let needed = 0;
  for (const [label, count, width, tp, pp, ep] of groups) {
    if ([count, width, tp, pp, ep].some(k => present(c[k]) && !(Number.isInteger(c[k]) && c[k] > 0))) {
      issues.push(label + ' 워커 수, 장치 수와 병렬도는 1 이상의 정수여야 합니다.');
      continue;
    }
    if (c[count] && c[width]) needed += c[count] * c[width];
    // EP may reuse TP ranks. Width is per worker, not per node.
    if (c[width] && (c[tp] || 1) * (c[pp] || 1) > c[width])
      issues.push(label + '의 TP × PP가 워커당 장치 ' + c[width] + '장을 초과합니다.');
  }
  const capacity = c.nodes * c.gpusPerNode;
  if (capacity > 0 && needed > capacity)
    issues.push('워커에 최소 ' + needed + '장이 필요하지만 할당한 장치는 ' + capacity + '장입니다.');
  if (c.fabric === '단일 노드' && c.gpusPerNode > 0 && groups.some(([, , width]) => c[width] > c.gpusPerNode))
    issues.push('한 워커가 노드당 장치 수를 초과합니다. 노드 간 통신 경로를 선택하거나 워커 크기를 줄이세요.');
  if (c.mode === 'pd' && eq(c.transfer, 'none'))
    issues.push('분리된 Prefill과 Decode 워커가 KV를 전달할 경로를 선택하세요.');
  if (eq(c.engine, 'vLLM') && eq(c.host, 'HiCache'))
    issues.push('HiCache는 SGLang 내장 기능입니다. 엔진을 바꾸거나 vLLM용 KV 오프로딩을 선택하세요.');
  if (eq(c.engine, 'SGLang') && eq(c.host, 'vLLM CPU'))
    issues.push('vLLM CPU는 vLLM 내장 기능입니다. 엔진을 바꾸거나 SGLang용 KV 오프로딩을 선택하세요.');
  return issues;
}

function recipeCandidate(c, db, same) {
  if (c.workload === 'AA-AgentPerf-Local') {
    return (db.local || []).some(r => same(r, ['model', 'engine', 'precision']))
      ? '모델, 엔진, 정밀도가 같은 로컬 레시피입니다. 대상 장치는 원본에서 확인하세요.' : '';
  }
  if (c.deploy !== 'Slurm') return '';
  const agent = c.workload === 'AgentX';
  const files = agent ? db.yaml : db.text;
  for (const r of files || []) {
    if (!same(r, base)) continue;
    if (!agent) {
      if (c.workload === ({ '8k1k': 'InferenceX 8K/1K', '1k1k': 'InferenceX 1K/1K' })[r.profile])
        return '모델, 장치, 정밀도, 엔진, 서빙 방식과 입력·출력 길이가 같습니다. 워커 배치를 확인하세요.';
      continue;
    }
    const variants = db.variants?.[r.url] || [];
    if (!variants.length) return '기본 조건에 맞는 YAML이 있습니다. 세부 설정은 원본에서 확인하세요.';
    // An omitted YAML field is unknown, not a default or an exact match.
    if (variants.some(v => (!v.clients?.length || v.clients.includes(c.clients)) &&
      Object.keys(v).every(k => k === 'clients' || k === 'name' || !present(c[k]) || !present(v[k]) || eq(c[k], v[k]))))
      return '공개 YAML에 기재된 범위에서 설정이 맞습니다. 노드 수와 누락된 항목은 별도 확인이 필요합니다.';
  }
  return '';
}

export function assess(c = {}, db = {}) {
  if (matchProfile(c).ok) return { level: 'profile', title: '실행 프로필 일치',
    reasons: ['Predefined Recipes에서 등록된 프로필로 전환해 실행할 수 있습니다.'] };
  const groups = Object.hasOwn(dimensions, c.mode) ? dimensions[c.mode] : [];
  const problems = conflicts(c, groups);
  if (problems.length) return { level: 'conflict', title: '설정 충돌', reasons: problems.slice(0, 3) };
  const missing = [
    ['model','모델'], ['gpu','장치'], ['precision','정밀도'], ['engine','엔진'], ['deploy','배포 환경'],
    ['workload','벤치마크'], ['nodes','노드 수'], ['gpusPerNode','노드당 장치 수'], ['clients','동시성']
  ].filter(([k]) => !present(c[k])).map(([, name]) => name);
  if (!groups.length) missing.push('서빙 방식');
  for (const [label, count, width] of groups) {
    if (!c[count]) missing.push(label + ' 워커 수');
    if (!c[width]) missing.push(label + ' 워커당 장치 수');
  }
  if (c.mode === 'pd' && !present(c.transfer)) missing.push('P/D 전송');
  if (missing.length) return { level: 'incomplete', title: '필수 설정 미완성',
    reasons: [missing.slice(0, 3).join(', ') + (missing.length > 3 ? ' 외 ' + (missing.length - 3) + '개' : '') + ' 항목을 입력하세요.'] };

  const same = (r, keys) => keys.every(k => eq(c[k], r[k]));
  const keys = [...base, 'nodes', 'gpusPerNode', 'deploy', 'router', 'host', 'transfer', 'store',
    'ssd', 'workload', 'clients', ...groups.flatMap(([, n, width]) => [n, width])];
  const run = (db.runs || []).find(r => same(r, keys));
  if (run) return { level: 'observed', title: '공개 실측 조건 일치',
    reasons: ['공개 실행 #' + run.id + '의 ' + keys.length + '개 항목이 같습니다. 세부 병렬도, 런타임과 계측 설정은 비교에서 제외합니다.'] };
  const candidate = recipeCandidate(c, db, same);
  if (candidate) return { level: 'recipe', title: '공개 레시피 후보', reasons: [candidate] };
  return { level: 'unverified', title: '호환성 미확인',
    reasons: ['같은 조건의 공개 근거를 찾지 못했습니다. 엔진 지원과 장치 메모리 용량을 확인하세요.'] };
}
