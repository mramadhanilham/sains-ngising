import {production,secure,log,identify,protections,passwords,uploads,checkCodec,sanitize} from './runtime.mjs';
import {asset,send,catalog} from './directory.mjs';
await checkCodec();
import {install} from './moderation.mjs';
import {createServer} from 'node:http';
import {readFileSync, mkdirSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join, extname} from 'node:path';
import {randomUUID, randomBytes, scrypt, createHash, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {DatabaseSync} from 'node:sqlite';

const root=fileURLToPath(new URL('.',import.meta.url));
const storage=process.env.DATA_DIR||join(root,'data');
process.umask(0o077);
mkdirSync(storage,{recursive:true,mode:0o700});
const db=new DatabaseSync(join(storage,'ngising.sqlite'));
db.exec('PRAGMA busy_timeout=5000; PRAGMA cache_size=-16384; PRAGMA journal_size_limit=33554432;');
db.exec(readFileSync(join(root,'schema.sql'),'utf8'));
const one=(sql,...args)=>db.prepare(sql).get(...args);
const run=(sql,...args)=>db.prepare(sql).run(...args);
const rows=(sql,...args)=>db.prepare(sql).all(...args);
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||3000);
const {guard,throttle,ready,observe}=protections({db,storage,one,run});
const invite=process.env.REGISTRATION_CODE||'';
const digest=x=>createHash('sha256').update(x).digest('hex');
const derive=promisify(scrypt);
const day=86400000;
function stop(status,msg){throw Object.assign(new Error(msg),{status})}
function requireValid(ok,msg){if(!ok)stop(400,msg)}
function json(res,data,status=200){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'});
 res.end(JSON.stringify(data))
}
async function body(req,cap){
 if(+req.headers['content-length']>cap)stop(413,'Berkas terlalu besar.');
 const parts=[];let n=0;
 for await(const b of req){n+=b.length;if(n>cap)stop(413,'Berkas terlalu besar.');parts.push(b)}
 return Buffer.concat(parts)
}
function session(req){
 const sid=req.headers.cookie?.match(/(?:^|;\s*)ngi_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!sid)return null;
 return one('SELECT u.id,u.login,s.token_digest FROM sessions s JOIN users u ON u.id=s.owner WHERE s.token_digest=? AND s.expires>?',digest(sid),Date.now())||null
}
function cookie(res,value,ttl){res.setHeader('Set-Cookie','ngi_session='+value+'; Max-Age='+ttl+'; Path=/; HttpOnly; SameSite=Lax'+(secure?'; Secure':''))}
async function auth(req,res,user){
 let data;
 try{data=JSON.parse((await body(req,4096)).toString())}catch(e){if(e.status)throw e;stop(400,'Permintaan akun tidak valid.')}
 if(data?.mode==='logout'){
  if(user)run('DELETE FROM sessions WHERE token_digest=?',user.token_digest);
  cookie(res,'',0);return json(res,{ok:true})
 }
 if(data?.mode==='logoutAll'){
  if(!user)stop(401,'Masuk kembali untuk mengirim kontribusi.');
  run('DELETE FROM sessions WHERE owner=?',user.id);
  cookie(res,'',0);return json(res,{ok:true})
 }
 const change=data?.mode==='password';
 if(change&&!user)stop(401,'Masuk kembali untuk mengirim kontribusi.');
 if(change)requireValid(typeof data.next==='string'&&data.next.length>=12&&data.next.length<=128&&data.next!==data.password,'Gunakan kata sandi baru 12–128 karakter.');
 const login=change?user.login:String(data?.login||'').trim().toLowerCase();
 const register=data?.mode==='register',password=data?.password;
 requireValid((register||change||data?.mode==='login')&&/^[a-z0-9_.-]{3,32}$/.test(login),'Nama akun harus terdiri atas 3–32 huruf, angka, titik, tanda hubung, atau garis bawah.');
 requireValid(typeof password==='string'&&password.length>=12&&password.length<=128,'Gunakan 12–128 karakter untuk kata sandi.');
 throttle('login:'+req.client+'#'+login,12,600);
 if(register&&invite&&data.code!==invite)stop(403,'Kode pendaftaran salah.');
 const existing=one('SELECT * FROM users WHERE login=?',login);
 const salt=existing?.salt||randomBytes(16).toString('hex');
 const stretch=(value,salt)=>passwords(()=>derive(value,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024}));
 const check=await stretch(password,salt);
 let update;
 if(change&&existing&&timingSafeEqual(check,Buffer.from(existing.derived,'hex'))){
  const nextSalt=randomBytes(16).toString('hex');
  update=[nextSalt,(await stretch(data.next,nextSalt)).toString('hex')];
 }
 db.exec('BEGIN IMMEDIATE');
 try{
 let id;
 if(register){
  if(existing||one('SELECT id FROM users WHERE login=?',login))stop(409,'Nama akun telah digunakan.');
  id=randomUUID();
  run('INSERT INTO users VALUES(?,?,?,?)',id,login,salt,check.toString('hex'))
 }else{
  if(!existing||!timingSafeEqual(check,Buffer.from(existing.derived,'hex')))stop(401,'Nama akun atau kata sandi salah.');
  id=existing.id
 }
 if(!register&&one('SELECT derived FROM users WHERE id=?',id)?.derived!==existing.derived)stop(401,'Masuk kembali untuk mengirim kontribusi.');
 if(change){
  if(session(req)?.id!==id||!update)stop(401,'Masuk kembali untuk mengirim kontribusi.');
  run('UPDATE users SET salt=?,derived=? WHERE id=?',...update,id);
  run('DELETE FROM sessions WHERE owner=?',id);
 }
 if(user)run('DELETE FROM sessions WHERE token_digest=?',user.token_digest);
 const token=randomBytes(32).toString('hex');
 run('INSERT INTO sessions VALUES(?,?,?)',digest(token),id,Date.now()+14*day);
 run('DELETE FROM sessions WHERE owner=? AND rowid NOT IN (SELECT rowid FROM sessions WHERE owner=? ORDER BY rowid DESC LIMIT 12)',id,id);
 db.exec('COMMIT');
 cookie(res,token,14*86400);json(res,{ok:true})
 }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
}
const handle=install({db,storage,one,rows,run,stop,requireValid,json,body,throttle});
const visible="(place IN ('0','1','2','3','4','5','6','7') OR place IN (SELECT id FROM toilets WHERE state='public'))";
const publicAPI=catalog({db,one,rows,json,stop,visible});
function directory(res,user,photo,meOnly){
 if(photo){
  const item=one("SELECT image FROM photos WHERE id=? AND state='public' AND "+visible,photo);
  if(!item)stop(404,'Foto tidak ditemukan.');
  res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"});
  return res.end(item.image)
 }
 const me=user?.id||'';
 const profile={signedIn: !!user,account:user?.login||'',needsCode:!!invite,

  pending: user?['toilets','ratings','photos'].flatMap(t=>rows("SELECT ref, created,"+(t==='toilets'?'id AS place,name':'place')+" FROM "+t+" WHERE state='pending' AND owner=? ORDER BY created DESC LIMIT 100",me).map(x=>({...x,table:t}))):[],
 };
 if(meOnly)return json(res,{...profile,own:user?rows("SELECT id FROM toilets WHERE owner=? AND state='public'",me).map(x=>x.id):[]});
 // Bounded legacy response for v3.0 clients.
 return json(res,{...profile,checks:rows("SELECT * FROM checks WHERE "+visible+" LIMIT 100"),
  toilets:rows(`SELECT id,name,address,lat,lng,access,fee,facilities,created,owner=? AS mine FROM toilets WHERE state='public' ORDER BY created DESC LIMIT 100`,me),
  ratings:rows(`SELECT place,stars,comment,nickname,created,owner=? AS mine FROM ratings WHERE state='public' AND ${visible} ORDER BY created DESC LIMIT 100`,me),
  photos:rows(`SELECT id,place,created,owner=? AS mine FROM photos WHERE state='public' AND ${visible} ORDER BY created DESC LIMIT 100`,me)})
}
async function contribute(req,res,user){
 if(!user)stop(401,'Masuk kembali untuk mengirim kontribusi.');
 const raw=await body(req,2450000);let data;
 try{data=await new Response(raw,{headers:{'content-type':req.headers['content-type']||''}}).formData()}
 catch{stop(400,'Format formulir tidak sesuai.')}
 const me=user.id,val=k=>String(data.get(k)??'').trim(),action=val('action'),now=Date.now();
 const place=action==='new'?randomUUID():val('place');
 const file=data.get('photo');let image=null;
 if(file&&typeof file!=='string'&&file.size){
  requireValid(file.size<=2300000&&file.type==='image/jpeg','Gunakan foto yang lebih kecil.');
  image=Buffer.from(await file.arrayBuffer());
  requireValid(image.length>32&&image[0]===255&&image[1]===216&&image[2]===255&&image.at(-2)===255&&image.at(-1)===217,'Berkas foto tidak valid.')
 }
 if(image)image=await sanitize(image);
 // Mutasi lokasi, ulasan, dan foto berhasil bersama atau dibatalkan bersama.
 db.exec('BEGIN IMMEDIATE');
 try{
  if(session(req)?.id!==me)stop(401,'Masuk kembali untuk mengirim kontribusi.');
  if(action==='withdraw'){
   const t=val('table');
   requireValid(['toilets','ratings','photos'].includes(t),'Pilihan tidak dikenal.');
   const ref=val('ref');
   if(t==='toilets'){
    const row=one("SELECT id FROM toilets WHERE ref=? AND owner=? AND state='pending'",ref,me);
    if(row)for(const dep of ['photos','ratings'])run('DELETE FROM '+dep+' WHERE place=?',row.id);
   }
   if(!run("DELETE FROM "+t+" WHERE ref=? AND owner=? AND state='pending'",ref,me).changes)stop(409,'Data berubah. Muat ulang.');
  }else{
  if(action!=='new'&&!/^[0-7]$/.test(place)&&!one("SELECT id FROM toilets WHERE id=? AND state='public'",place))stop(404,'Lokasi tidak ditemukan.');
  if(action==='removePhoto'){
   if(!run('DELETE FROM photos WHERE id=? AND place=? AND owner=?',val('id'),place,me).changes)stop(403,'Foto tidak ditemukan atau milik pengguna lain.')
  }else if(action==='removeReview'){
   if(!run('DELETE FROM ratings WHERE place=? AND owner=?',place,me).changes)stop(404,'Ulasan tidak ditemukan.')
  }else if(action==='removePlace'){
   if(!run('DELETE FROM toilets WHERE id=? AND owner=? AND NOT EXISTS(SELECT 1 FROM ratings WHERE place=?) AND NOT EXISTS(SELECT 1 FROM photos WHERE place=?)',place,me,place,place).changes)stop(409,'Hanya lokasi milikmu yang belum memiliki ulasan dan foto yang bisa dihapus.')
     run('DELETE FROM checks WHERE place=?',place)
  }else{
   requireValid(['new','review','photo'].includes(action),'Pilihan tidak dikenal.');
   if(action==='new'){
    const name=val('name'),address=val('address'),lat=+val('lat'),lng=+val('lng'),access=val('access'),fee=val('fee');
    const facilities=[...new Set(data.getAll('facilities').map(String))];
    requireValid(name.length>=3&&name.length<=85&&address.length>=4&&address.length<=190&&val('lat')&&lat>=-.45&&lat<=.42&&lng>=109.05&&lng<=109.74,'Periksa nama, alamat, dan koordinat Pontianak atau sekitarnya.');
    requireValid(['yes','no','unknown'].includes(access)&&['gratis','berbayar','pelanggan','unknown'].includes(fee)&&facilities.every(k=>['Air','Sabun','Tisu','Semprotan','Duduk','Jongkok'].includes(k)),'Pilihan fasilitas tidak valid.');
    if(one('SELECT 1 FROM toilets WHERE name=? COLLATE NOCASE AND abs(lat-?)<0.00045 AND abs(lng-?)<0.00045',name,lat,lng))stop(409,'Lokasi tersebut sudah tercatat.');
    if(one('SELECT 1 FROM toilets WHERE owner=? AND created>? LIMIT 1 OFFSET 29',me,now-day))stop(429,'Batas 30 lokasi per hari tercapai.');
    run('INSERT INTO toilets VALUES(?,?,?,?,?,?,?,?,?,?,\'pending\',lower(hex(randomblob(16))))',place,me,name,address,lat,lng,access,fee,JSON.stringify(facilities),now)
   }
   if(action==='review'||(action==='new'&&(val('stars')||val('comment')))){
    const stars=Number(val('stars')),comment=val('comment'),nickname=val('nickname')||'Pengunjung';
    requireValid(Number.isInteger(stars)&&stars>=1&&stars<=5&&comment.length<=800&&nickname.length<=32,'Pilih 1–5 bintang dan batasi ulasan hingga 800 karakter.');
    run('INSERT INTO ratings VALUES(?,?,?,?,?,?,\'pending\',lower(hex(randomblob(16)))) ON CONFLICT(place,owner) DO UPDATE SET state=excluded.state,ref=excluded.ref,stars=excluded.stars,comment=excluded.comment,nickname=excluded.nickname,created=excluded.created',place,me,stars,comment,nickname,now)
   }
   if(action==='photo'&&!image)stop(400,'Pilih foto terlebih dahulu.');
   if(image){
    if(one('SELECT 1 FROM photos WHERE place=? AND owner=? LIMIT 1 OFFSET 7',place,me))stop(429,'Maksimal 8 foto per akun di tempat ini.');
    if(one('SELECT 1 FROM photos WHERE owner=? AND created>? LIMIT 1 OFFSET 39',me,now-day))stop(429,'Batas 40 foto per hari tercapai.');
    run('INSERT INTO photos VALUES(?,?,?,?,?,\'pending\',lower(hex(randomblob(16))))',randomUUID(),place,me,now,image)
   }
  }
  }
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 json(res,{pending:['new','review','photo'].includes(action),place:action==='removePlace'?'':place})
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.txt':'text/plain; charset=utf-8'};
const staticFiles=new Map();
function inventory(folder,prefix='/'){
 for(const file of readdirSync(folder,{withFileTypes:true})){
  if(file.name.startsWith('.'))continue;
  const path=join(folder,file.name),url=prefix+file.name;
  if(file.isDirectory())inventory(path,url+'/');
  else if(file.isFile()&&(types[extname(path)]||file.name==='LICENSE'))staticFiles.set(url,asset(readFileSync(path),types[extname(path)]||'text/plain'))
 }
}
inventory(join(root,'public'));
const english=staticFiles.get('/index.html').bytes.toString()
 .replace('lang="id"','lang="en"').replace('Panel interaktif','Interactive panel')
 .replace('Sains di balik ngising','The science of poop')
 .replace('Temukan toilet di Pontianak dan Kubu Raya, bagikan foto dan ulasan, baca sains populer, dan coba kalkulator ngising.','Find public toilets in Pontianak and Kubu Raya, share reviews, explore science and try the calculators.')
 .replace('Aktifkan JavaScript untuk membuka peta dan kalkulator.','Enable JavaScript for the map and calculators.')
 .replace('<script src="/map.js"','<script src="/english.js" defer></script><script src="/map.en.js"')
 .replace('/account.js','/account.en.js').replace('/app.js','/app.en.js');
const englishPage=asset(Buffer.from(english),staticFiles.get('/index.html').type);
let closing=false;
const server=createServer({requestTimeout:30000,headersTimeout:12000,keepAliveTimeout:5000,maxHeaderSize:16384},async(req,res)=>{
 try{
  observe(req,res);identify(req,res);
  if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','geolocation=(self)');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
  const url=new URL(req.url,'http://localhost'),path=url.pathname;
  if(closing)stop(503,'Server sedang diperbarui.');
  guard(req,path);
  if(req.method==='GET'||req.method==='HEAD'){
   if(path==='/healthz'){if(!ready())stop(503,'Penyimpanan tidak tersedia.');return json(res,{ok:true})}
   if(path==='/api/catalog'||path==='/api/details')return publicAPI(req,res,url,path==='/api/details'?session(req):null);
   if(path==='/api/community')return directory(res,session(req),url.searchParams.get('photo'),url.searchParams.get('view')==='me');
   let item=staticFiles.get(path==='/'?'/index.html':path);
   if(path==='/'||path==='/index.html'){
    const lang=url.searchParams.get('lang');
    const pref=req.headers.cookie?.match(/(?:^|;\s*)ngi_lang=(en|id)(?:;|$)/)?.[1];
    if(lang==='id'||lang==='en')res.setHeader('Set-Cookie','ngi_lang='+lang+'; Max-Age=31536000; Path=/; SameSite=Lax'+(secure?'; Secure':''));
    if((lang||pref)==='en')item=englishPage;
    res.setHeader('Vary','Cookie');
   }
   if(!item)stop(404,'Halaman tidak ditemukan.');
   return send(req,res,item)
  }
  if(req.method!=='POST')stop(405,'Metode tidak didukung.');
  if(req.headers['x-ngising']!=='map'||req.headers['sec-fetch-site']==='cross-site')stop(403,'Permintaan tidak valid.');
  if(path==='/api/admin'||path==='/api/inbox')return await handle(req,res,path==='/api/admin');
  if(path==='/api/auth')return await auth(req,res,session(req));
  if(path==='/api/community')return await uploads(()=>contribute(req,res,session(req)));
  stop(404,'Halaman tidak ditemukan.')
 }catch(e){
  if(!e.status)log('request_error',{code:e.code||e.name,id:res.getHeader('X-Request-ID')});
  if(!res.headersSent&&(e.status===429||e.status===503))res.setHeader('Retry-After',String(e.retry||10));
  if(!res.headersSent)json(res,{error:e.status?e.message:'Penyimpanan gagal. Cek kapasitas dan izin folder data.'},e.status||500)
 }
});
server.maxRequestsPerSocket=1000;
server.setTimeout(45000,s=>s.destroy());
server.listen(port,host,()=>console.log('sains.ngis.ing http://'+host+':'+server.address().port));
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{
 if(closing)return;closing=true;
 server.close(()=>{db.close();process.exit(0)});
 setTimeout(()=>server.closeAllConnections(),9000).unref();
});
