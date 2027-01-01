import { PROFILE, targetConfig } from './agentx-profile.mjs';

// Display-only imports. Never forward a run, its tags or its resource URLs to the launcher.
const performance = new Set([
  'output_tps','output_tps_per_gpu','ttft_p95_s','e2el_p95_s','itl_p95_ms',
  'tpot_p95_ms','gpu_j_per_output_token','ttft_ms_p99','e2el_ms_p99'
]);
const counts = new Set(['requests','errors','warmup','input_tokens','output_tokens']);
const summaries = ['power_w','hbm_peak_gib','cpu_cores'];
const metricKeys = new Set([...performance,...counts,'measured_s']);
for (const node of ['A','B']) for (const key of summaries) metricKeys.add('summary/'+node+'/'+key);
const paramKeys = new Set([
  'profile','variant','model','engine','gpu','workload','benchmark','agentx','precision',
  'nodes','gpus_per_node','tp','ep','pp','clients','duration_s','slurm_job_id'
]);
const integerKeys = new Set(['nodes','gpus_per_node','tp','ep','pp','clients','duration_s','slurm_job_id']);
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.length <= 160 &&
  /^[\p{L}\p{M}\p{N}_. +()/#-]+$/u.test(x) && !x.includes('//') ? x.trim() : '';
const digits = x => (typeof x === 'string' && /^\d{1,32}$/.test(x)) ||
  (Number.isSafeInteger(x) && x >= 0) ? String(x) : '';
const id = x => typeof x === 'string' && /^[a-f0-9]{32}$/i.test(x) ? x.toLowerCase() : '';
const positive = x => Number.isSafeInteger(+x) && +x > 0 ? +x : null;

function setMetric(out, key, value) {
  if (!metricKeys.has(key) || !Number.isFinite(value) || value < 0 ||
      (counts.has(key) && !Number.isSafeInteger(value))) return;
  out[key] = value;
}
function setParam(out, key, value) {
  if (!paramKeys.has(key)) return;
  const clean = integerKeys.has(key) ? digits(value) : text(value);
  if (clean) out[key] = clean;
}
function normalized(source, params, metrics, extra) {
  if (!Object.keys(metrics).some(k=>performance.has(k))) return null;
  const job = params.slurm_job_id || '';
  const engine = params.engine || '';
  const workload = params.workload || params.benchmark ||
    (source==='agentx' || params.agentx || params.profile===PROFILE.id ? 'AgentX' : '');
  return {
    source, params, metrics, job, workload,
    name: extra.name || (job ? (workload || 'Slurm')+' #'+job : 'MLflow '+extra.runId.slice(0,8)),
    variant: params.variant || '', model: params.model || '', gpu: params.gpu || '',
    engine: engine.toLowerCase()==='sglang' ? 'SGLang' : engine,
    duration: positive(params.duration_s), time: extra.time ?? null,
    runId: extra.runId, experimentId: extra.experimentId, status: extra.status
  };
}

function fromRunner(row) {
  if (row.schema !== 1 || row.status !== 'success' || row.profile !== PROFILE.id ||
      row.reference !== PROFILE.runId || !digits(row.job_id) || !record(row.metrics) ||
      (row.model !== undefined && row.model !== PROFILE.modelId) ||
      !Number.isFinite(row.metrics.output_tps) || row.metrics.output_tps <= 0 ||
      !Number.isSafeInteger(row.metrics.requests) || row.metrics.requests < 1) return null;
  const cfg = targetConfig();
  const params = {profile:PROFILE.id,model:PROFILE.modelId,engine:cfg.engine,gpu:cfg.gpu};
  for (const k of ['nodes','tp','ep','pp','clients']) setParam(params,k,cfg[k]);
  setParam(params,'slurm_job_id',row.job_id);
  setParam(params,'duration_s',row.duration_s);
  setParam(params,'variant',row.variant);
  const metrics = {};
  for (const key of metricKeys) if (!key.includes('/')) setMetric(metrics,key,row.metrics[key]);
  for (const node of ['A','B']) for (const k of summaries) {
    setMetric(metrics,'summary/'+node+'/'+k,row.telemetry?.[node]?.[k]);
  }
  const ml = row.mlflow;
  const status = ml?.status === 'recorded' && id(ml.run_id) ? 'recorded' :
    ['not_configured','failed','disabled'].includes(ml?.status) ? ml.status : 'unknown';
  return normalized('agentx',params,metrics,{
    runId:status==='recorded' ? id(ml.run_id) : '',
    experimentId:digits(ml?.experiment_id), status
  });
}

function fromTracking(row) {
  if (!record(row) || !record(row.info) || !record(row.data)) return null;
  const {info,data} = row;
  const runId = id(info.run_id || info.run_uuid);
  if (!runId || info.status !== 'FINISHED' || info.lifecycle_stage === 'deleted' ||
      !Array.isArray(data.metrics) || data.metrics.length > 10000) return null;
  const metrics = {}, params = {};
  // runs/get and runs/search return only the latest point for each key.
  // Never interpret system/* or latency/* samples as full-run summaries.
  for (const m of data.metrics) if (record(m)) setMetric(metrics,m.key,m.value);
  if (Array.isArray(data.params)) {
    for (const p of data.params.slice(0,1000)) if (record(p)) setParam(params,p.key,p.value);
  }
  const start = positive(digits(info.start_time));
  return normalized('mlflow',params,metrics,{
    runId,experimentId:digits(info.experiment_id),status:'imported',name:text(info.run_name),
    time:start && start <= 8640000000000000 ? start : null
  });
}

/** Parse a JSON object in memory. Unrelated or incomplete run records are ignored. */
export function readRuns(input) {
  if (!record(input)) return [];
  if (input.schema===1) return [fromRunner(input)].filter(Boolean);
  const rows = Array.isArray(input.runs) ? input.runs : [input.run ?? input];
  return rows.map(fromTracking).filter(Boolean);
}
