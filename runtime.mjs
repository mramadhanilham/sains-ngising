import {isIP} from 'node:net';
import {createHash,randomUUID} from 'node:crypto';
import {statfsSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {monitorEventLoopDelay} from 'node:perf_hooks';
const env=process.env;
export const production=env.DEPLOY_MODE==='production';
const origin=env.PUBLIC_ORIGIN||'';
export const secure=production||env.COOKIE_SECURE==='1';
if(production){
 if(!origin.startsWith('https://')||new URL(origin).origin!==origin)throw Error('PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash');
 if(!env.DATA_DIR)throw Error('A persistent DATA_DIR is required');
 if(!/^[!-~]{32,150}$/.test(env.ADMIN_KEY||''))throw Error('ADMIN_KEY must be a random secret of at least 32 characters');
 if(env.PROXY_TOKEN&&env.PROXY_TOKEN.length<32)throw Error('PROXY_TOKEN too short');
}
export function log(event,values={}){
 console.log(JSON.stringify({time:new Date().toISOString(),pid:process.pid,event,...values}));
}
export const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
export function identify(req,res){
 const throughProxy=env.PROXY_TOKEN && req.headers['x-proxy-token']===env.PROXY_TOKEN;
 const ip=throughProxy?req.headers['x-client-ip']:req.socket.remoteAddress;
 if(!isIP(ip||''))fail(400,'Permintaan tidak valid.');
 req.client=ip;
 if(production&&env.PROXY_TOKEN&&!throughProxy&&req.url!=='/healthz')fail(403,'Gunakan alamat publik situs.');
 if(production&&req.url!=='/healthz'&&req.headers.host!==new URL(origin).host)fail(403,'Alamat tidak sesuai.');
 if(req.method==='POST'){
  const source=req.headers.origin;
  if(source&&source!==(origin||((secure?'https://':'http://')+req.headers.host)))fail(403,'Permintaan tidak valid.');
  if(production&&!source)fail(403,'Origin diperlukan.');
 }
}
export function protections({db,storage,one,run}){
 const lags=monitorEventLoopDelay({resolution:50});lags.enable();
 const stats={};let live=0;
 function observe(req,res){
  const begin=performance.now();live++;
  const id=randomUUID();res.setHeader('X-Request-ID',id);
  res.on('close',()=>{
   live--;
   const code=res.writableFinished?res.statusCode:499;
   stats[code]=(stats[code]||0)+1;
   const ms=Math.round(performance.now()-begin);
   if(ms>1500||code>=500)log('request',{id,code,ms,method:req.method});
  });
  if(live>512)fail(503,'Server sibuk. Coba lagi nanti.');
 }
 if(production)setInterval(()=>{
  log('traffic',{live,requests:stats,p99EventLoopMs:Math.round(lags.percentile(99)/1e6)});
  for(const k in stats)delete stats[k];lags.reset();
 },60000).unref();
 // Short-lived, shared counters across local workers. No raw client IPs saved.
 function throttle(key,max,seconds=60){
  const now=Date.now(),exp=now+seconds*1000;
  const hash=createHash('sha256').update(key).digest('hex');
  const r=one('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN expires<=? THEN 1 ELSE n+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING n,expires',hash,exp,now,now);
  if(r.n>max)throw Object.assign(Error('Terlalu banyak percobaan. Coba lagi nanti.'),{status:429,retry:Math.ceil((r.expires-now)/1000)});
 }
 const reads=new Map();
 function guard(req,path){
  if(req.method!=='POST'){
   if(path.startsWith('/api/')){
    const now=Date.now();
    let a=reads.get(req.client);
    if(!a||a.until<=now){a={n:0,until:now+60000};reads.set(req.client,a)}
    if(++a.n>1800)fail(429,'Coba lagi nanti.');
   }
   return;
  }
  if(path==='/api/community')throttle('posts:'+req.client,150);
  if(path==='/api/inbox')throttle('forms:'+req.client,60);
  if(path==='/api/auth')throttle('auth:'+req.client,100);
 }
 setInterval(()=>{
  const now=Date.now();
  for(const [ip,a] of reads)if(a.until<=now)reads.delete(ip);
  try{
   run('DELETE FROM limits WHERE expires<=?',now);
   run('DELETE FROM sessions WHERE expires<=?',now);
   run('DELETE FROM admin_tokens WHERE expires<=?',now);
  }catch(e){log('maintenance_error',{code:e.code})}
 },60000).unref();
 function ready(){
  const {bavail,bsize}=statfsSync(storage);
  return bavail*bsize>128*1024*1024 && one('SELECT version FROM catalog_version WHERE id=1')!==undefined;
 }
 return {guard,throttle,observe,ready};
}
export function pool(size,limit){
 let count=0;const q=[];
 return async task=>{
  if(count>=size){
   if(q.length>=limit)fail(503,'Server sibuk. Coba lagi nanti.');
   await new Promise(resolve=>q.push(resolve));
  }else count++;
  try{return await task()}finally{if(q.length)q.shift()();else count--}
 };
}
export const passwords=pool(2,32);
export const uploads=pool(4,10);
const images=pool(1,6);
const ffmpeg=env.FFMPEG_PATH||'ffmpeg';
export async function checkCodec(){
 if(production)await promisify(execFile)(ffmpeg,['-version'],{timeout:5000});
}
export async function sanitize(buf){
 if(!production&&env.REENCODE!=='1')return buf;
 return images(()=>new Promise((resolve,reject)=>{
  // Decode a single bounded JPEG from stdin, strip metadata and re-encode.
  const proc=execFile(ffmpeg,['-nostdin','-loglevel','error','-xerror','-max_alloc','33554432',
   '-protocol_whitelist','pipe','-threads','1','-max_pixels','2500000','-f','mjpeg','-i','pipe:0',
   '-frames:v','1','-map_metadata','-1','-threads','1','-c:v','mjpeg','-q:v','4','-f','image2pipe','pipe:1'],
   {timeout:6000,killSignal:'SIGKILL',maxBuffer:2300000,encoding:'buffer'},(err,out)=>{
    if(err||!out||out.length<32||out.length>2300000)reject(Object.assign(Error('Berkas foto tidak valid.'),{status:400}));
    else resolve(out);
   });
  proc.stdin.on('error',()=>{});proc.stdin.end(buf);
 }));
}
