// Node 20+, no dependencies. Public employer feeds only. No contact enrichment or sending.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const read=async f=>JSON.parse(await readFile(f,'utf8'));
const [config='munch.json', list='boards.json', cache]=process.argv.slice(2);
const spec=await read(config), boards=await read(list);
const plain=s=>String(s??'').replaceAll('&lt;','<').replaceAll('&gt;','>').replace(/<\/(?:li|p|h\d|div)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&#0?39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"');
const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const match=(s,phrases)=>phrases.find(p=>norm(p)&&` ${norm(s)} `.includes(` ${norm(p)} `));
function classify(text){
  let review;
  for(const sentence of plain(text).split(/\n|(?<=[.!?])\s+/).map(s=>s.replace(/\s+/g,' ').trim())){
    const direct=match(sentence,spec.direct); const phrase=direct||match(sentence,spec.related);
    if(!phrase)continue;
    const caution=match(sentence,spec.reviewIfPresent);
    if(direct&&!caution)return {bucket:'shortlist',phrase,evidence:sentence};
    review??={bucket:'review',phrase,evidence:sentence,reason:caution?'Possible qualification or exclusion':'Adjacent task only'};
  }
  return review;
}
const report={product:spec.product,task:spec.task,nextStep:spec.nextStep,postings:0,boards:[],errors:[],shortlist:[],review:[]};
const seen=new Set();
for(const [company,provider,slug] of boards){
 try{
  if(!/^[a-z0-9_-]+$/i.test(slug))throw Error('Invalid board slug');
  const url={ashby:`https://api.ashbyhq.com/posting-api/job-board/${slug}`,greenhouse:`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`}[provider];
  if(!url)throw Error('Unsupported provider');
  let data;
  if(cache)data=await read(join(cache,`ats-${slug}.json`));
  else{const response=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error'});if(!response.ok)throw Error(`HTTP ${response.status}`);data=await response.json()}
  if(!Array.isArray(data.jobs))throw Error('No jobs array');
  let count=0;
  for(const j of data.jobs){
    const link=j.jobUrl||j.absolute_url;
    if(!link||j.isListed===false||seen.has(link))continue;
    seen.add(link);count++;report.postings++;
    const hit=classify(j.descriptionPlain||j.content);
    if(hit){const {bucket,...info}=hit;report[bucket].push({company,title:j.title,url:link,...info})}
  }
  report.boards.push({company,url,count});
 }catch(e){report.errors.push({company,error:e.message});process.exitCode=1}
}
console.log(JSON.stringify(report,null,2));
