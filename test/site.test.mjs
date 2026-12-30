import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import vm from 'node:vm';

const dir=mkdtempSync(join(tmpdir(),'ngi-qa-'));
const pw=randomBytes(24).toString('hex');
const sample=readFileSync(new URL('sample.jpg',import.meta.url));
let server,base;
async function start(){
 server=spawn(process.execPath,['server.mjs'],{
  env:{...process.env,ADMIN_KEY:pw,PORT:'0',HOST:'127.0.0.1',DATA_DIR:dir,COOKIE_SECURE:'0',REGISTRATION_CODE:'test-invite'},
  stdio:['ignore','pipe','inherit']
 });
 const [out]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server berhenti')})]);
 base=out.toString().trim().split(' ').at(-1)
}
async function shutdown(){
 if(!server||server.exitCode!=null||server.signalCode)return;
 const done=once(server,'exit');server.kill('SIGTERM');await done
}
const list=async(cookie='')=>(await fetch(base+'/api/community',{headers:{cookie}})).json();
async function auth(mode,login,cookie='',expected=200,code='test-invite'){
 const r=await fetch(base+'/api/auth',{method:'POST',headers:{cookie,'x-ngising':'map','content-type':'application/json'},body:JSON.stringify({mode,login,password:pw,code})});
 assert.equal(r.status,expected,await r.text());
 return r.headers.get('set-cookie')?.split(';')[0]
}
async function post(cookie,obj,status=200,photo=false){
 const f=new FormData();
 for(const [k,v] of Object.entries(obj))f.append(k,v);
 if(photo)f.append('photo',new Blob([sample],{type:'image/jpeg'}),'uji.jpg');
 const r=await fetch(base+'/api/community',{method:'POST',headers:{cookie,'x-ngising':'map'},body:f});
 const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d
}
async function call(data,status=200,api='admin',key=pw){
 const r=await fetch(base+'/api/'+api,{method:'POST',headers:{'X-Ngising':'map','X-Admin-Key':key,'Content-Type':'application/json'},body:JSON.stringify(data)});
 assert.equal(r.status,status);
 return data.action==='photo'?r.arrayBuffer():r.json()
}
async function publish(){
 const {items}=await call({action:'list'});
 for(const x of items.filter(x=>x.state==='pending'))await call({...x,action:'approve'});
}
test('Sains Ngising mandiri',async t=>{
 t.after(async()=>{await shutdown();rmSync(dir,{recursive:true,force:true})});
 await start();
 await t.test('Halaman, aset, peta, dan batas akses berkas',async()=>{
  for(const path of ['/','/healthz','/logo.svg','/mascot.webp','/leaflet/dist/leaflet.js','/pontianak.json','/sheet.webp','/account.js','/map.css','/app.js']){
   const r=await fetch(base+path);assert.equal(r.status,200,path);assert.ok((await r.arrayBuffer()).byteLength)
  }
  for(const path of ['/server.mjs','/data/ngising.sqlite','/.env','/schema.sql'])assert.equal((await fetch(base+path)).status,404);
  const scripts=['icons','data','map','account','app'].map(n=>readFileSync('public/'+n+'.js','utf8'));
  new vm.Script(scripts.join('\n'));
  assert.deepEqual(vm.runInNewContext(scripts[1]+';JSON.stringify([places.length,articles.length])'),'[8,6]');
  assert.equal((await list()).signedIn,false)
 });
 let a,b,id,photo;
 await t.test('Dua akun, kode pendaftaran, dan pembatasan kiriman anonim',async()=>{
  await post('',{action:'review',place:0,stars:5},401);
  await auth('register','tester','',403,'salah');
  a=await auth('register','penguji.1');b=await auth('register','penguji.2');assert.notEqual(a,b);
  assert.equal((await list(a)).account,'penguji.1');
  assert.equal((await list(b)).account,'penguji.2')
 });
 await t.test('Lokasi, foto, ulasan, rollback, dan validasi duplikat',async()=>{
  const place={action:'new',name:'Uji WC',address:'Uji lokal',lat:'-0.04',lng:'109.34',fee:'gratis',access:'yes',facilities:'Air',stars:4,comment:'Uji',nickname:'Tes'};
  await post(a,{...place,stars:6},400);assert.equal((await list()).toilets.length,0);
  await post(a,{...place,lat:15},400);
  id=(await post(a,place,200,true)).place;
  await post(a,place,409);
  assert.equal((await list()).toilets.length,0);
  assert.equal((await list()).ratings.length,0);
  assert.equal((await list(a)).pending.length,3);
  assert.equal((await list(b)).pending.length,0);
  const q=await call({action:'list'});
  const photoRef=q.items.find(x=>x.table==='photos');
  assert.equal((await fetch(base+'/api/community?photo='+photoRef.id)).status,404);
  assert.deepEqual(Buffer.from(await call({action:'photo',ref:photoRef.ref})),sample);
  await call({...photoRef,action:'approve'},409);
  await publish();
  const guest=await list(), owner=await list(a);
  assert.equal(guest.toilets[0].mine,0);assert.equal(owner.toilets[0].mine,1);
  assert.equal(guest.photos.length,1);photo=guest.photos[0].id;
  const r=await fetch(base+'/api/community?photo='+photo);assert.equal(r.headers.get('content-type'),'image/jpeg');
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),sample);
  await post(b,{action:'removePhoto',id:photo,place:id},403);
  await post(b,{action:'removeReview',place:id},404);
  await post(b,{action:'removePlace',place:id},409);
  await post(b,{action:'review',place:id,stars:2,comment:'Nilai kedua'});
  await post(a,{action:'review',place:id,stars:5,comment:'Nilai pertama diperbarui'});
  assert.equal((await list()).ratings.length,0);
  await publish();
  const r2=await list(b);assert.equal(r2.ratings.length,2);assert.equal(r2.ratings.find(x=>x.mine).stars,2);
  assert.equal(r2.ratings.find(x=>!x.mine).stars,5);
  assert.equal((await list()).ratings.reduce((v,r)=>v+r.stars,0)/2,3.5);
  assert.ok(!JSON.stringify(r2).includes('penguji.1'))
 });
 await t.test('Sesi, foto, dan database setelah restart',async()=>{
  await shutdown();await start();
  assert.equal((await list(a)).toilets[0].id,id);assert.equal((await list()).photos[0].id,photo);
  await auth('logout','',a);assert.equal((await list(a)).signedIn,false);
  a=await auth('login','penguji.1');
  assert.equal((await list(a)).ratings.find(r=>r.mine).stars,5)
 });
 await t.test('Penghapusan oleh pemilik dan kontribusi di lokasi awal',async()=>{
  await post(a,{action:'removePhoto',id:photo,place:id});
  assert.equal((await fetch(base+'/api/community?photo='+photo)).status,404);
  await post(a,{action:'removeReview',place:id});await post(b,{action:'removeReview',place:id});
  await post(a,{action:'removePlace',place:id});
  assert.equal((await list()).toilets.length,0);
  await post(b,{action:'review',place:'0',stars:4});
  await post(a,{action:'photo',place:'7'},200,true);
  await publish();const s=await list();assert.equal(s.photos[0].place,'7');assert.equal(s.ratings[0].place,'0')
 })

 await t.test('Data pribadi, izin, verifikasi dan laporan',async()=>{
  await call({action:'list'},403,'admin','');
  const survey={kind:'survey',frequency:'often',barrier:'cost',priority:'fee',helpful:'yes',note:'tanggapan rahasia'};
  await call(survey,400,'inbox');
  await call({...survey,consent:'yes'},201,'inbox');
  const partner={kind:'partner',institution:'Test',name:'Joe',email:'user@example.com',role:'pengelola',facility:'WC',count:'3',need:'air',paid:'maybe',pilot:'yes',consent:'yes'};
  await call({...partner,email:'test'},400,'inbox');
  await call(partner,201,'inbox');
  await call({kind:'report',place:'0',issue:'privacy',note:'Periksa',consent:'yes'},201,'inbox');
  const entries=(await call({action:'list'})).inbox;
  assert.equal(entries.length,3);
  assert.doesNotMatch(JSON.stringify(await list(a)),/tanggapan rahasia|user@example/);
  await call({action:'erase',id:entries[0].id});
  assert.equal((await call({action:'list'})).inbox.length,2);
  await call({action:'verify',checked:true,place:'1'},403,'admin','fake');
  await call({action:'verify',checked:true,place:'1'});
  assert.ok((await list()).checks.some(r=>r.place==='1'&&r.checked));
  await call({action:'verify',checked:false,place:'1'});
  assert.ok((await list()).checks.some(r=>r.place==='1'&&!r.checked));
 });
 await t.test('Tarik, sunting ulang dan moderasi',async()=>{
  await post(a,{action:'review',place:'1',stars:2});
  const x=(await list(a)).pending[0];
  await post(b,{action:'withdraw',...x},409);
  await post(a,{action:'withdraw',...x});
  assert.equal((await list(a)).pending.length,0);
  await post(b,{action:'review',place:'0',stars:5});
  assert.equal((await list()).ratings.length,0);
  const row=(await list(b)).pending[0];
  await call({...row,action:'remove'});
  assert.equal((await list(b)).pending.length,0);
 })
})

test('Migrasi basis data 2.1, kunci lokal dan bahasa',async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const tmp=mkdtempSync(join(tmpdir(),'ngi-upgrade-'));
 const db=new DatabaseSync(join(tmp,'ngising.sqlite'));
 db.exec(readFileSync('schema.sql','utf8').split('CREATE TABLE IF NOT EXISTS checks')[0]);
 db.exec("INSERT INTO users VALUES('old-user','old-account','test','test');INSERT INTO toilets VALUES('old-site','old-user','Old location','Address',0,109.3,'unknown','gratis','[]',12345);INSERT INTO ratings VALUES('old-site','old-user',4,'Legacy','User',12345)");
 db.close();
 const app=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',DATA_DIR:tmp,ADMIN_KEY:''},stdio:['ignore','pipe','inherit']});
 t.after(async()=>{if(app.exitCode===null){const done=once(app,'exit');app.kill();await done}rmSync(tmp,{recursive:true,force:true})});
 const [out]=await once(app.stdout,'data'),url=out.toString().trim().split(' ').at(-1);
 const dir=await (await fetch(url+'/api/community')).json();
 assert.equal(dir.toilets[0].name,'Old location');
 assert.equal(dir.ratings[0].comment,'Legacy');
 assert.deepEqual(dir.checks,[]);
 assert.equal(readFileSync(join(tmp,'admin-key.txt'),'utf8').trim().length,48);
 for(const file of ['/data/admin-key.txt','/admin-key.txt','/moderation.mjs'])assert.equal((await fetch(url+file)).status,404);
 for(const lang of ['id','en']){
  const html=await (await fetch(url+'/?lang='+lang)).text();
  assert.ok(html.includes('lang="'+lang+'"'));
  const scripts=await Promise.all([...html.matchAll(/<script src="([^"]+)"/g)].map(async x=>(await fetch(url+x[1])).text()));
  new vm.Script(scripts.join('\n;'));
  const data=vm.runInNewContext(scripts[1]+(lang==='en'?scripts[3]:'')+';JSON.stringify(articles)',{window:{}});
  assert.equal(JSON.parse(data).length,6);
  assert.ok(data.includes(lang==='en'?'coffee':'kopi'));
 }
});
