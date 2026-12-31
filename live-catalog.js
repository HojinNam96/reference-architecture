/*
 * A refresh is transactional. Read a single upstream commit per source,
 * validate all rows, return a new object. Never execute upstream YAML.
 * Local dependency: nodeca/js-yaml cc482e775913e6625137572a3712d2826170e53a
 * dist/js-yaml.mjs, distributed under the MIT License (YAML-LICENSE.txt).
 */
import { load, FAILSAFE_SCHEMA } from './vendored-yaml.mjs';

const IX='SemiAnalysisAI/InferenceX', AA='ArtificialAnalysis/aa-agentperf-local';
const SHA=/^[0-9a-f]{40}$/;
const PART=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,220}$/;
const root='inferencex-e2e/';
const masters=['nvidia','amd'].map(v=>root+'configs/'+v+'-master.yaml');
const models={dsv41flash:'DeepSeek-V4.1-Flash',dsr1:'DeepSeek-R1',ergo:'Ergo',
  'glm5.2':'GLM-5.2','glm5.3':'GLM-5.3','glm5.3flash':'GLM-5.3-Flash','glm5.4':'GLM-5.4',
  'kimik3.1':'Kimi-K3.1-Pro',minimaxm31flash:'MiniMax-M3.1-Flash',
  musespark:'Muse-Spark-Open-816B-A42B','qwen3.8next':'Qwen3.8-Flash-Next'};
const engines={atom:'ATOM',sglang:'SGLang',trtllm:'TensorRT-LLM',tilert:'TileRT',tokenspeed:'TokenSpeed',vllm:'vLLM','llama-cpp':'llama.cpp',omlx:'oMLX',splash:'Splash'};
const platforms={'nvidia-cuda':'NVIDIA CUDA','rtx-5090':'RTX 5090','rtx-spark':'RTX Spark','dgx-spark':'DGX Spark','strix-halo':'AMD Strix Halo','m5-pro':'Apple M5 Pro',any:'CUDA / ROCm / Metal'};
const hosts={hicache:'HiCache',linker:'Linker','vllm-simple':'vLLM CPU',native:'Native',kvstore:'KVStore',umbp:'UMBP',mooncake:'Mooncake'};
const transfers={nixl:'NIXL',mooncake:'Mooncake TE',nvlink:'NVLink',moriio:'MoriIO'};
const routers={'dynamo-router':'Dynamo',dynamo:'Dynamo',smg:'SGLang Model Gateway','vllm-router':'vLLM Router','tilert-pd-router':'TileRT PD Router','tilert-router':'TileRT PD Router','sglang-router':'SGLang Router',atomesh:'ATOMesh','llm-d-router':'llm-d','llm-d':'llm-d'};
const words=new Set('agg arhc attn b bounce bs c cap conc d dcp decode dep dp draft dwdp eb ep fp full fused head hicache host hyb k kv kvb linker lpt lw mc mcstore megakernel mid mk monokernel mrr mtp override p pdi pool pp prefill r rerun riders run si stack tep tp unified x'.split(' '));
const published=new Set(['vllm/vllm-openai','vllm/vllm-openai-rocm','rocm/atom','rocm/atom-dev','lmsysorg/sglang','lmsysorg/sglang-staging','lmsysorg/sglang-rocm','lmsysorg/sglang-nightly','lightseekorg/tokenspeed-runner-amd','nvidia/cuda','ghcr.io/tile-ai/tilert-rocm-decode','ghcr.io/lightseekorg/tokenspeed-runner','nvcr.io/nvidia/ai-dynamo/tensorrtllm-runtime','nvcr.io/nvidia/tensorrt-llm/release']);

function check(ok){ if(!ok) throw new Error('공개 레시피의 형식이나 수량을 확인할 수 없어 기존 목록을 유지합니다.'); }
const get=(m,k,fallback)=>typeof k==='string' && Object.hasOwn(m,k) ? m[k] : fallback;
const isObj=v=>!!v && typeof v==='object' && !Array.isArray(v);
const array=v=>Array.isArray(v) ? v : [];
const blob=(repo,sha)=>'https://github.com/'+repo+'/blob/'+sha+'/';
const tag=o=>isObj(o) ? o.name : o;
const positive=v=>/^[1-9][0-9]{0,7}$/.test(v) && Number(v)<=10000000 ? Number(v) : null;

async function read(url,limit){
  const dest=new URL(url);
  check(dest.protocol==='https:' && ['api.github.com','raw.githubusercontent.com'].includes(dest.host));
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),30000);
  try {
    const response=await fetch(url,{credentials:'omit',cache:'no-store',mode:'cors',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!response.ok) throw new Error('공개 저장소 응답 '+response.status+' · 기존 목록을 유지합니다.');
    check(Number(response.headers.get('content-length')||0)<=limit);
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let length=0,result='';
    for(const reader=response.body.getReader();;){
      const {done,value}=await reader.read();
      if(done) break;
      length+=value.byteLength;
      if(length>limit){await reader.cancel();check(false);}
      result+=decoder.decode(value,{stream:true});
    }
    return result+decoder.decode();
  } finally { clearTimeout(timer); }
}
async function api(repo,path){
  return JSON.parse(await read('https://api.github.com/repos/'+repo+'/'+path,16*1024*1024));
}
async function revision(repo){
  const {sha}=await api(repo,'commits/main');
  check(typeof sha==='string' && SHA.test(sha));
  return sha;
}
async function tree(repo,sha){
  check(SHA.test(sha));
  const t=await api(repo,'git/trees/'+sha+'?recursive=1');
  check(t.truncated===false && Array.isArray(t.tree) && t.tree.length<=100000);
  const files=new Map();
  for(const item of t.tree){
    if(item.type!=='blob'||!/^100(?:644|755)$/.test(item.mode)||!item.path.endsWith('.yaml')&&!item.path.endsWith('.yml'))continue;
    check(!files.has(item.path) && SHA.test(item.sha) && Number.isInteger(item.size));
    files.set(item.path,item);
  }
  return files;
}
async function raw(repo,sha,file){
  check(file && file.path.split('/').every(x=>PART.test(x)) && file.size>0 && file.size<=4*1024*1024);
  const text=await read('https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+file.path,file.size+8);
  check(new TextEncoder().encode(text).length===file.size);
  return text;
}
function parse(text){
  try {
    const d=load(text,{schema:FAILSAFE_SCHEMA});
    check(isObj(d));return d;
  } catch {throw new Error('공개 YAML 분석 오류로 기존 목록을 유지합니다.');}
}
async function parallel(list,fn){
  let i=0,failed=false;
  await Promise.all(Array.from({length:Math.min(5,list.length)},async()=>{
    while(!failed && i<list.length){
      try{await fn(list[i++]);}catch(err){failed=true;throw err;}
    }
  }));
}
function index(records,repo,sha){
  const base=blob(repo,sha);
  const paths=new Map();
  for(const row of records){
    if(!row?.url?.startsWith(base))continue;
    const p=row.url.slice(base.length);
    if(!paths.has(p))paths.set(p,[]);
    paths.get(p).push(row);
  }
  return paths;
}
function label(selector,n){
  if(!selector)return 'base';
  return /^override_[a-z0-9_-]{1,90}$/.test(selector)&&(selector.match(/[a-z]+/g)||[]).every(x=>words.has(x)) ? selector : 'variant_'+n;
}
function worker(item,t,role){
  if(!isObj(t))return;
  const keys=role==='agg'?['agg','aw','tp','ep','pp']:[role,role+'w',role+'Tp',role+'Ep',role+'Pp'];
  ['num-worker','gpus-per-worker','tp','ep','pp'].forEach((key,i)=>{
    const val=positive(t[key]);if(val)item[keys[i]]=val;
  });
}
function makeVariant({m,p,selector,single},name,doc,cache){
  const clients=array(p['conc-list']).map(positive);
  if(!clients.length||clients.includes(null))return null;
  const item={name,clients:[...new Set(clients)]};
  if(isObj(p.prefill)&&isObj(p.decode)){worker(item,p.prefill,'p');worker(item,p.decode,'d');}
  else if(isObj(p.worker))worker(item,p.worker,'agg');
  else if(single&&positive(p['gpus-per-worker']))worker(item,{...p,'num-worker':1},'agg');
  const base=doc?.base??doc, override=selector?doc?.[selector]:null;
  if(selector&&doc&&!isObj(override))return null;
  const width=positive(override?.resources?.gpus_per_node??base?.resources?.gpus_per_node??cache?.gpusPerNode);
  if(width)item.gpusPerNode=width;
  const routing=tag(p.router??m.router)??override?.frontend?.type??base?.frontend?.type;
  const router=get(routers,routing,routing==null&&Object.values(routers).includes(cache?.router)?cache.router:null);
  if(router)item.router=router;
  const transfer=get(transfers,p['kv-p2p-transfer']??m['kv-p2p-transfer']);
  if(transfer)item.transfer=transfer;
  const medium=p['kv-offloading'];
  const host=get(hosts,tag(p['kv-offload-backend']));
  if(host)item.host=host;
  if(medium==='none')item.host='none';
  if(['none','dram','ssd'].includes(medium))item.ssd=medium==='ssd';
  if(array(override?.services??base?.services).some(s=>s?.type==='mooncake-store'&&(s.enabled===undefined||s.enabled==='true'))||cache?.store==='Mooncake Store')item.store='Mooncake Store';
  return item;
}

function image(m,source){
  const ref=m.image;
  if(typeof ref!=='string')return;
  const match=/^([a-z0-9./#-]+)(?::([a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}))?(@sha256:[0-9a-f]{64})?$/.exec(ref);
  if(!match||(!match[2]&&!match[3]))return;
  const repo=match[1].replace('nvcr.io#','nvcr.io/');
  if(!published.has(repo))return;
  const url=repo.split('/').length===2?'https://hub.docker.com/r/'+repo+'/tags':'';
  return {ref,source,url};
}
function collect(data,key,sha,links){
  const doc=parse(data),lines=new Map();
  let block='';
  data.split(/\r?\n/).forEach((ln,n)=>{
    const start=/^([A-Za-z0-9._-]+):/.exec(ln);
    if(start)block=start[1];
    if(/^  image:\s+\S/.test(ln))lines.set(block,n+1);
  });
  for(const [id,m] of Object.entries(doc)){
    const dir=m?.['srt-recipe-dir'];
    if(typeof dir!=='string'||!dir.split('/').every(x=>PART.test(x))||!['true','false'].includes(m.multinode))continue;
    const single=m.multinode==='false',node=single?'single_node':'multi_node';
    const img=lines.has(id)?image(m,blob(IX,sha)+key+'#L'+lines.get(id)):null;
    for(const [scope,groups] of Object.entries(m.scenarios||{})){
      for(const group of array(groups))for(const p of array(group?.['search-space'])){
        if(typeof p?.['srt-recipe']!=='string')continue;
        const [name,selector='',extra]=p['srt-recipe'].split(':');
        if(extra!==undefined||!name.split('/').every(x=>PART.test(x))||selector.length>180)continue;
        const path=root+'benchmarks/'+node+'/srt-slurm-recipes/'+dir+'/'+name;
        if(!links.has(path))continue;
        const bucket=links.get(path);
        if(scope==='agentic-coding'&&!bucket.row.profile){
          bucket.points.push({m,p,selector,single});
        }
        if(img&&!bucket.images.some(i=>i.ref===img.ref))bucket.images.push(img);
      }
    }
  }
}
function fromPath(path,sha){
  const match=/^inferencex-e2e\/benchmarks\/(?:single|multi)_node\/srt-slurm-recipes\/([^/]+)\/([^/]+)\/([A-Za-z0-9_]+)-([A-Za-z0-9]+)(?:-[A-Za-z0-9_.-]+)?\/(?:(agentx|8k1k|1k1k)\/[^/]+|(1k1k|8k1k))\.ya?ml$/.exec(path);
  if(!match||!path.split('/').every(x=>PART.test(x)))return;
  const [,model,engine,gpu,precision,group,file]=match,profile=group||file;
  if(profile!=='agentx'&&model!=='dsr1')return;
  const row={model:get(models,model,model),gpu:gpu.toUpperCase(),precision:precision.toUpperCase(),engine:get(engines,engine,engine),
     mode:null,url:blob(IX,sha)+path,name:path.split('/').at(-1)};
  if(profile!=='agentx')row.profile=profile;
  return row;
}
function roleMode(doc){
  const roles=new Set();
  for(const branch of [doc,doc.base,...Object.keys(doc).filter(k=>k.startsWith('override_')).map(k=>doc[k])]){
    for(const role of Object.keys(branch?.roles||{}))if(['prefill','decode','agg'].includes(role))roles.add(role);
  }
  if(roles.size===1&&roles.has('agg'))return 'agg';
  if(roles.size===2&&roles.has('decode')&&roles.has('prefill'))return 'pd';
  return null;
}
function guard(count,prior){check(count>0 && count>=Math.floor(prior*.85));}
export async function syncCatalog(db){
  const sha=await revision(IX);
  const current=await tree(IX,sha);
  const prior=sha===db.sha?current:await tree(IX,db.sha);
  const previous=index([...db.yaml,...db.text],IX,db.sha);
  const links=new Map();
  for(const path of [...current.keys()].sort()){
    const row=fromPath(path,sha);
    if(row)links.set(path,{row,images:[],points:[]});
  }
  check(links.size>0 && links.size<2000);
  const contents=await Promise.all(masters.map(k=>raw(IX,sha,current.get(k))));
  masters.forEach((key,i)=>collect(contents[i],key,sha,links));
  const changed=[];
  for(const [path,b] of links){
    const old=previous.get(path)?.[0];
    if(old && current.get(path).sha===prior.get(path)?.sha && ['pd','agg'].includes(old.mode)){
      b.row.mode=old.mode;
      if(b.row.profile)continue;
      const cached=array(db.variants?.[old.url]);
      // Only reuse literal selectors at identical recipe blobs. A rewritten
      // selector or ambiguity in legacy variant labels requires a fresh read.
      const byName=new Map(cached.map(o=>[o.name,o]));
      const sameMaster=masters.every(k=>current.get(k).sha===prior.get(k)?.sha);
      if(cached.length && b.points.length===cached.length && b.points.every((pt,i)=>{
        const name=label(pt.selector,i+1);
        return sameMaster ? cached[i]?.name===name : byName.size===cached.length&&byName.has(name)&&!name.startsWith('variant_');
      })){
        b.cached=sameMaster?cached:b.points.map((p,i)=>byName.get(label(p.selector,i+1)));
        continue;
      }
    }
    changed.push(path);
  }
  await parallel(changed,async path=>{
    const b=links.get(path);
    b.doc=parse(await raw(IX,sha,current.get(path)));
    b.row.mode=roleMode(b.doc);
  });
  const yaml=[],text=[],recipeImages={},variants={};
  for(const [path,{row,points,images,doc,cached}] of links){
    if(!row.mode) {
      check(!previous.has(path));
      continue;
    }
    if(row.profile)text.push(row);
    else {
      const rows=[];
      for(const [i,pt] of points.entries()){
        const mode=pt.p.prefill&&pt.p.decode?'pd':pt.p.worker||(pt.single&&positive(pt.p['gpus-per-worker']))?'agg':null;
        if(mode&&mode!==row.mode)continue;
        const variant=makeVariant(pt,label(pt.selector,rows.length+1),doc,cached?.[i]);
        if(variant&&!rows.some(v=>JSON.stringify(v)===JSON.stringify(variant)))rows.push(variant);
      }
      check(rows.length>0 || !previous.has(path));
      if(!rows.length)continue;
      yaml.push(row);
      variants[row.url]=rows;
    }
    if(images.length)recipeImages[row.url]=images;
  }
  guard(yaml.length,db.yaml.length);
  guard(text.length,db.text.length);
  guard(Object.keys(recipeImages).length,Object.keys(db.recipeImages||{}).length);
  guard(Object.values(variants).flat().length,Object.values(db.variants||{}).flat().length);
  return {...db,sha,yaml,text,recipeImages,variants,recipeUpdatedAt:new Date().toISOString()};
}
function localValue(s){
  check(typeof s==='string' && s.length>0 && s.length<=160 && !/[<>\x00-\x1f]/.test(s));
  return s;
}
export async function syncLocal(db){
  const sha=await revision(AA);
  const current=await tree(AA,sha);
  const prior=sha===db.localSha?current:await tree(AA,db.localSha);
  const previous=index(db.local,AA,db.localSha);
  const paths=[...current.keys()].filter(p=>/^recipes\/[^/]+\/[^/]+\/[^/]+\.ya?ml$/.test(p)&&p.split('/').every(k=>PART.test(k))).sort();
  check(paths.length>0&&paths.length<=2000);
  const rows=new Map();
  await parallel(paths,async path=>{
    const url=blob(AA,sha)+path;
    if(previous.has(path)&&current.get(path).sha===prior.get(path)?.sha){
      rows.set(path,previous.get(path).map(item=>({...item,url})));
      return;
    }
    const doc=parse(await raw(AA,sha,current.get(path)));
    const [,slug,device,filename]=path.split('/');
    const name=filename.replace(/\.ya?ml$/,'');
    check(doc.profile_id===name && doc.model_release_slug===slug);
    const frameworks=array(doc.deployment?.frameworks);
    check(frameworks.length>0 && frameworks.length<=20);
    rows.set(path,[...new Set(frameworks)].map(k=>({
      model:localValue(doc.model_name),engine:get(engines,localValue(k),k),
      precision:localValue(doc.quantization??'미지정'),
      gpu:get(platforms,device,device.replaceAll('-',' ')),url,name
    })));
  });
  const local=paths.flatMap(p=>rows.get(p));
  guard(local.length,db.local.length);
  return {...db,local,localSha:sha,localUpdatedAt:new Date().toISOString()};
}

