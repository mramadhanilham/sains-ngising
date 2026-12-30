// Local-only benchmark. Always create a separate, temporary SQLite database.
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {install} from './moderation.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'ngising-local-'));
function fixtures(){
 const db=new DatabaseSync(join(dir,'ngising.sqlite'));
 db.exec(readFileSync(join(root,'schema.sql'),'utf8'));
 install({db,storage:dir,one:(sql,...values)=>db.prepare(sql).get(...values)});
 db.exec('BEGIN');
 const insert=db.prepare('INSERT INTO toilets VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
 const rate=db.prepare('INSERT INTO ratings VALUES(?,?,?,?,?,?,?,?)');
 for(let i=0;i<20;i++)db.prepare('INSERT INTO users VALUES(?,?,?,?)').run('user'+i,'user'+i,'sample','sample');
 for(let i=0;i<1000;i++){
  const id='test-'+i;
  insert.run(id,'user0','Lokasi uji '+i,'Alamat fiktif '+i,-0.15+i*0.0001,109.34,'unknown','gratis','["Air"]',Date.now(),'public',id);
  for(let j=0;j<10;j++)rate.run(id,'user'+j,1+j%5,'Ulasan sintetis '+i+'-'+j,'Tamu',Date.now(),'public',id+'-'+j);
 }
 db.exec('COMMIT');db.close();
}
let child;
try{
 fixtures();
 const env={...process.env,DEPLOY_MODE:'local',REGISTRATION_CODE:'',ADMIN_KEY:randomBytes(32).toString('hex'),PUBLIC_ORIGIN:'',PROXY_TOKEN:'',COOKIE_SECURE:'0',WORKERS:'2',HOST:'127.0.0.1',PORT:'0',DATA_DIR:dir};
 child=spawn(process.execPath,['launch.mjs'],{cwd:root,env,stdio:['ignore','pipe','inherit']});
 let base,ready=0;
 const log=createInterface({input:child.stdout});
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Startup timed out')),20000);
  log.on('line',l=>{
   if(l.startsWith('sains.ngis.ing http://127.0.0.1:'))base=l.split(' ')[1];
   if(l.includes('"event":"ready"')&&++ready===2){clearTimeout(timer);resolve()}
  });
 });
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('Invalid test URL');
 const catalog=await fetch(base+'/api/catalog');
 if((await catalog.json()).toilets.length!==1000)throw Error('Catalog mismatch');
 const users=[];
 const sign=async i=>{
  const res=await fetch(base+'/api/auth',{method:'POST',headers:{'X-Ngising':'map','Content-Type':'application/json'},body:JSON.stringify({mode:'register',login:'local.'+i,password:randomBytes(22).toString('hex')})});
  if(!res.ok)throw Error('Registration failed '+res.status);
  users[i]=res.headers.get('set-cookie').split(';')[0];await res.text()
 };
 for(let j=0;j<50;j+=10)await Promise.all(Array.from({length:10},(_,i)=>sign(j+i)));
 const times=[],errors=[];
 const paths=['/api/catalog','/api/community?view=me','/api/details?place=test-1','/api/catalog','/api/community?view=me','/api/details?place=test-2','/api/catalog','/api/details?place=test-999','/api/community?view=me','/api/details?place=test-305'];
 const start=performance.now();
 await Promise.all(users.map(async(cookie,i)=>{
  for(let j=0;j<40;j++){
   const t=performance.now(),headers={cookie};let path=paths[(i+j)%10],body;
   if(j===10||j===30){
    path='/api/community';body=new FormData();headers['X-Ngising']='map';
    body.set('action','review');body.set('stars','4');body.set('place','test-'+j);body.set('comment','Uji lokal');
   }
   try{
    const res=await fetch(base+path,{headers,method:body?'POST':'GET',body,signal:AbortSignal.timeout(20000)});
    const d=await res.json();
    if(!res.ok||body&&!d.pending||d.signedIn&&d.account!=='local.'+i)errors.push(res.status);
   }catch(e){errors.push(e.name)}
   times.push(performance.now()-t);
  }
 }));
 const seconds=(performance.now()-start)/1000;
 const db=new DatabaseSync(join(dir,'ngising.sqlite'),{readOnly:true});
 const pending=db.prepare("SELECT count(*) n FROM ratings WHERE state='pending'").get().n;db.close();
 times.sort((a,b)=>a-b);
 console.log(JSON.stringify({node:process.version,workers:2,users:users.length,requests:times.length,errors:errors.length,storedReviews:pending,seconds:+seconds.toFixed(2),perSecond:Math.round(times.length/seconds),medianMs:Math.round(times[999]),p95Ms:Math.round(times[1899]),p99Ms:Math.round(times[1979]),gzipCatalogBytes:catalog.headers.get('content-length')}));
 if(errors.length||pending!==100)process.exitCode=1;
}finally{
 if(child&&child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done}
 rmSync(dir,{recursive:true,force:true});
}
