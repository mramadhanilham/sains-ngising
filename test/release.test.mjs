import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
const pass=randomBytes(30).toString('hex'),key=randomBytes(32).toString('hex'),proxy=randomBytes(32).toString('hex');
const origin='https://example.test';
const hasCodec=spawnSync('ffmpeg',['-version']).status===0;
const envFor=dir=>({...process.env,REGISTRATION_CODE:'',ADMIN_KEY:key,DATA_DIR:dir,HOST:'127.0.0.1',PORT:'0',COOKIE_SECURE:'0',PROXY_TOKEN:'',PUBLIC_ORIGIN:'',DEPLOY_MODE:'local',BACKUP_DIR:join(dir,'backup')});
async function service(t,production=false){
 const dir=mkdtempSync(join(tmpdir(),'ngising-release-'));
 const env=envFor(dir);
 if(production)Object.assign(env,{DEPLOY_MODE:'production',PUBLIC_ORIGIN:origin,PROXY_TOKEN:proxy});
 const server=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','pipe','inherit']});
 t.after(async()=>{
  if(server.exitCode===null&&server.signalCode===null){const done=once(server,'exit');server.kill();await done}
  rmSync(dir,{recursive:true,force:true});
 });
 const base=(await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Startup failed')})]))[0].toString().trim().split(' ').at(-1);
 const headers=production?{'X-Proxy-Token':proxy,'X-Client-IP':'192.0.2.12','origin':origin}:{};
 const get=(path,h={})=>fetch(base+path,{headers:{...headers,...h}});
 const post=(path,d,h={})=>fetch(base+path,{method:'POST',body:d instanceof FormData?d:JSON.stringify(d),headers:{...headers,'X-Ngising':'map',...h}});
 return {base,env,dir,post,get};
}
const cookie=r=>r.headers.get('set-cookie').split(';')[0];
test('Login bersamaan, sesi, cache publik, paginasi dan pemulihan',async t=>{
 const {get,post,env,dir}=await service(t);
 const user={login:'alice',password:pass};
 const a=await Promise.all([1,2,3,4,5,6].map(()=>post('/api/auth',{...user,mode:'register'})));
 assert.deepEqual(a.map(x=>x.status).sort(),[200,409,409,409,409,409]);
 const old={cookie:cookie(a.find(x=>x.ok))};
 const session=await post('/api/auth',{...user,mode:'login'});
 const change=await post('/api/auth',{mode:'password',password:pass,next:pass+'new'},{cookie:cookie(session)});
 assert.equal(change.status,200);
 assert.equal((await (await get('/api/community?view=me',old)).json()).signedIn,false);
 const h={cookie:cookie(change)};
 assert.equal((await (await get('/api/community?view=me',h)).json()).account,'alice');
 const first=await get('/api/catalog',h),tag=first.headers.get('etag');
 assert.doesNotMatch(await first.text(),/alice|comment|nickname/);
 assert.equal((await get('/api/catalog',{'if-none-match':tag})).status,304);
 const db=new DatabaseSync(join(dir,'ngising.sqlite'));
 db.exec('BEGIN');
 for(let i=0;i<75;i++){
  db.prepare('INSERT INTO users VALUES (?,?,?,?)').run('u'+i,'beta'+i,'test','test');
  db.prepare('INSERT INTO ratings VALUES (?,?,?,?,?,?,?,?)').run('0','u'+i,5,'Hello','visitor',Date.now(),'public','ref'+i);
 }
 db.exec('COMMIT');db.close();
 const second=await get('/api/catalog',{'if-none-match':tag});assert.equal(second.status,200);
 assert.equal((await second.json()).counts[0].n,75);
 const detail=async page=>(await get('/api/details?place=0&page='+page)).json();
 assert.equal((await detail(0)).ratings.length,20);assert.equal((await detail(3)).more,false);
 assert.equal((await get('/api/details?place=0&page=-1')).status,400);
 const token=(await (await post('/api/admin',{action:'login'},{'X-Admin-Key':key})).json()).token;
 const admin=d=>post('/api/admin',d,{'X-Admin-Session':token});
 const page=await (await admin({action:'list',section:'public',page:1})).json();
 assert.equal(page.items.length,36);assert.equal(page.totals.public,75);
 assert.equal((await admin({action:'logout'})).status,200);
 assert.equal((await admin({action:'list'})).status,403);
 const back=spawnSync(process.execPath,['backup.mjs'],{env,encoding:'utf8'});
 assert.equal(back.status,0,back.stderr);
 const dest=join(dir,'restored'),restore=()=>spawnSync(process.execPath,['restore.mjs',back.stdout.trim(),dest],{env,encoding:'utf8'});
 const r=restore();assert.equal(r.status,0,r.stderr);assert.notEqual(restore().status,0);
 const restored=new DatabaseSync(join(dest,'ngising.sqlite'),{readOnly:true});
 assert.equal(restored.prepare('SELECT COUNT(*) n FROM ratings').get().n,75);
 assert.equal(restored.prepare('SELECT COUNT(*) n FROM sessions').get().n,0);
 restored.close();
 await post('/api/auth',{mode:'logoutAll'},h);
 assert.equal((await (await get('/api/community?view=me',h)).json()).signedIn,false);
});
test('Konfigurasi produksi tidak menimpa rahasia',t=>{
 const dir=mkdtempSync(join(tmpdir(),'ngising-config-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const run=()=>spawnSync(process.execPath,[join(process.cwd(),'configure.mjs'),'sains.ngis.ing'],{cwd:dir});
 assert.equal(run().status,0);assert.equal(existsSync(join(dir,'.env')),true);
 const original=readFileSync(join(dir,'.env'),'utf8');
 assert.match(original,/ADMIN_KEY=[a-f0-9]{64}/);assert.notEqual(run().status,0);assert.equal(original,readFileSync(join(dir,'.env'),'utf8'));
 const closed=spawnSync(process.execPath,['server.mjs'],{env:{...envFor(dir),DEPLOY_MODE:'production',ADMIN_KEY:''},timeout:5000});
 assert.notEqual(closed.status,0);assert.equal(closed.signal,null)
});
test('Pemeriksaan gambar di server dan pembuangan metadata',{skip:!hasCodec},async()=>{
 process.env.REENCODE='1';
 const {sanitize}=await import('../runtime.mjs');
 const src=readFileSync('test/sample.jpg');
 const buf=await sanitize(src);
 assert.equal(buf[0],255);assert.notDeepEqual(buf,src);
 await assert.rejects(sanitize(Buffer.from('not a photo')),e=>e.status===400);
});
test('Mode produksi melalui proxy lokal, sesi dan otorisasi admin',{skip:!hasCodec},async t=>{
 const {request}=await import('node:http');
 const {base}=await service(t,true);
 function api(path,data,h={}){
  return new Promise((resolve,reject)=>{
   const r=request(base+path,{method:data?'POST':'GET',headers:{Host:'example.test','X-Ngising':'map','X-Proxy-Token':proxy,'X-Client-IP':'192.0.2.10',Origin:origin,'Content-Type':'application/json',...h}},res=>{
    const chunks=[];
    res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({code:res.statusCode,body:JSON.parse(Buffer.concat(chunks)),headers:res.headers}));
   });r.on('error',reject);r.end(data?JSON.stringify(data):null);
  });
 }
 assert.equal((await api('/healthz')).code,200);
 assert.equal((await api('/api/catalog',null,{'X-Proxy-Token':''})).code,403);
 assert.equal((await api('/api/admin',{action:'login'},{'X-Admin-Key':key,Origin:'https://other.test'})).code,403);
 const admin=await api('/api/admin',{action:'login'},{'X-Admin-Key':key});
 assert.equal(admin.code,200);
 const headers={'X-Admin-Session':admin.body.token};
 assert.equal((await api('/api/admin',{action:'list',section:'pending'},headers)).code,200);
 assert.equal((await api('/api/admin',{action:'logout'},headers)).code,200);
 assert.equal((await api('/api/admin',{action:'list',section:'pending'},headers)).code,403);
 const account=await api('/api/auth',{mode:'register',login:'localuser',password:pass});
 assert.equal(account.code,200);assert.match(account.headers['set-cookie'][0],/HttpOnly; SameSite=Lax; Secure/);
 const cookie=account.headers['set-cookie'][0].split(';')[0];
 assert.equal((await api('/api/community?view=me',null,{cookie})).body.account,'localuser');
});
