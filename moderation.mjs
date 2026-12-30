import {production} from './runtime.mjs';
import {randomUUID,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

export function install({db,one,rows,run,storage,stop,requireValid,json,body,throttle}){
 const fields={toilets:'id AS place,name,address,lat,lng,fee,access,facilities',photos:'place,id',ratings:'place,nickname,stars,comment'};
 const tables=Object.keys(fields);
 db.exec('BEGIN IMMEDIATE');
 for(const t of tables){
  // Keep entries previously published by 2.1.
  if(!one("SELECT 1 FROM pragma_table_info(?) WHERE name='state'",t))
   db.exec(`ALTER TABLE ${t} ADD COLUMN state TEXT NOT NULL DEFAULT 'public';
    ALTER TABLE ${t} ADD COLUMN ref TEXT;
    UPDATE ${t} SET ref=lower(hex(randomblob(16)));
    CREATE UNIQUE INDEX ${t}_ref ON ${t}(ref)`);
 }
 db.exec('COMMIT');
 let key=process.env.ADMIN_KEY?.trim();
 if(!key){
  const path=join(storage,'admin-key.txt');
  try{key=readFileSync(path,'utf8').trim()}catch(e){
   if(e.code!=='ENOENT')throw e;
   key=randomBytes(24).toString('hex');
   writeFileSync(path,key+'\n',{mode:0o600,flag:'wx'});
  }
 }
 if(!/^[!-~]{20,150}$/.test(key))throw Error('ADMIN_KEY: gunakan 20–150 karakter ASCII tanpa spasi');
 const hash=x=>createHash('sha256').update(x).digest();
 const clean=(x,max,optional=false)=>{
  requireValid(typeof x==='string'&&(optional||x.trim())&&x.length<=max,'Periksa panjang isian.');
  return x.trim();
 };
 const choice=(x,list)=>{requireValid(list.includes(x),'Periksa pilihan.');return x};
 const exists=id=>/^[0-7]$/.test(id)||one("SELECT 1 FROM toilets WHERE id=? AND state='public'",id);
 function view(d){
  const tabs=['pending','public','checks','survey','partner','report'];
  const section=d.section||'pending',limit=36;
  const count=k=>k==='checks'?one("SELECT count(*) AS n FROM toilets WHERE state='public'").n+8
   :['pending','public'].includes(k)?tables.reduce((n,t)=>n+one('SELECT count(*) AS n FROM '+t+' WHERE state=?',k).n,0)
   :one('SELECT count(*) AS n FROM inbox WHERE kind=?',k).n;
  const totals=Object.fromEntries(tabs.map(k=>[k,count(k)]));
  const page=Math.min(d.page||0,Math.max(0,Math.ceil(totals[section]/limit)-1)),start=page*limit;
  const result={items:[],checks:[],inbox:[],totals,page,limit,names:{}};
  if(!d.section&&!production){
   // Compatibility for small offline 3.0 installations.
   result.items=tables.flatMap(t=>rows(`SELECT ref,state,created,${fields[t]} FROM ${t} ORDER BY created DESC LIMIT 100`).map(x=>({...x,table:t})));
   result.checks=rows('SELECT * FROM checks LIMIT 100');
   result.inbox=rows('SELECT * FROM inbox ORDER BY created DESC LIMIT 100');
  }else if(['pending','public'].includes(section)){
   let remaining=limit,offset=start;
   for(const t of tables){
    if(!remaining)break;
    const n=one('SELECT count(*) AS n FROM '+t+' WHERE state=?',section).n;
    if(offset>=n){offset-=n;continue}
    const matching=rows(`SELECT ref,state,created,${fields[t]} FROM ${t} WHERE state=? ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?`,section,remaining,offset);
    result.items.push(...matching.map(x=>({...x,table:t})));remaining-=matching.length;offset=0;
   }
  }else if(section==='checks'){
   result.items=rows(`SELECT 'toilets' AS "table",state,${fields.toilets} FROM toilets WHERE state='public' ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?`,start?limit:limit-8,Math.max(0,start-8));
   for(const id of [...(start?[]:['0','1','2','3','4','5','6','7']),...result.items.map(x=>x.place)]){
    const c=one('SELECT * FROM checks WHERE place=?',id);if(c)result.checks.push(c)
   }
  }else result.inbox=rows('SELECT * FROM inbox WHERE kind=? ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?',section,limit,start);
  result.inbox=result.inbox.map(x=>({...x,payload:JSON.parse(x.payload)}));
  for(const row of [...result.items,...result.inbox]){
   const id=row.place||row.payload?.place;
   if(id&&id.length>1)result.names[id]=one('SELECT name FROM toilets WHERE id=?',id)?.name||id;
  }
  return result;
 }
 function decide(d){
  const t=choice(d.table,tables),ref=clean(d.ref,64);
  const row=one(`SELECT ${fields[t]},state FROM ${t} WHERE ref=?`,ref);
  if(!row)stop(409,'Data berubah. Muat ulang.');
  const id=row.place;
  if(d.action==='approve'){
   if(t!=='toilets'&&!exists(id))stop(409,'Setujui lokasi terlebih dahulu.');
   run(`UPDATE ${t} SET state='public' WHERE ref=?`,ref);
   if(t==='toilets')run('INSERT OR IGNORE INTO checks VALUES(?,NULL,?)',id,Date.now());
  }else if(d.action==='remove'){
   if(t==='toilets'){
    for(const dep of ['photos','ratings','checks'])run('DELETE FROM '+dep+' WHERE place=?',id);
   }
   run(`DELETE FROM ${t} WHERE ref=?`,ref);
  }else stop(400,'Pilihan tidak dikenal.');
 }
 return async function handle(req,res,admin){
  const raw=await body(req,12000);
  let d;
  try{d=JSON.parse(raw)}catch{stop(400,'Format tidak valid.')}
  requireValid(d&&typeof d==='object','Format tidak valid.');
  const now=Date.now();
  if(!admin){
   const kind=choice(d.kind,['survey','partner','report']);
   requireValid(d.consent==='yes','Persetujuan diperlukan.');
   let payload;
   if(kind==='survey')payload={
    frequency:choice(d.frequency,['often','sometimes','rare','never']),
    barrier:choice(d.barrier,['location','access','clean','cost','hours','none','other']),
    priority:choice(d.priority,['route','status','access','fee','photos']),
    helpful:choice(d.helpful,['yes','maybe','no','untested']),note:clean(d.note,600,true)};
   if(kind==='partner'){
    payload={institution:clean(d.institution,120),name:clean(d.name,80),role:clean(d.role,80),
     facility:clean(d.facility,100),count:clean(d.count,6),need:clean(d.need,800),pilot:choice(d.pilot,['yes','maybe','no']),
     paid:choice(d.paid,['yes','maybe','no']),email:clean(d.email,160)};
    requireValid(/^[0-9]{1,6}$/.test(payload.count)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email),'Periksa jumlah dan email.');
   }
   if(kind==='report'){
    const place=clean(d.place,40);
    requireValid(exists(place),'Lokasi tidak ditemukan.');
    payload={place,issue:choice(d.issue,['privacy','location','photo','review','other']),note:clean(d.note,600)};
   }
   run('INSERT INTO inbox VALUES(?,?,?,?)',randomUUID(),kind,JSON.stringify(payload),now);
   return json(res,{ok:true},201);
  }
  const secret=req.headers['x-admin-key']||'';
  const sid=hash(key+'|'+(req.headers['x-admin-session']||'')).toString('hex');
  if(secret||d.action==='login'){
   throttle('admin:'+req.client,production?10:180,60);
   if(!timingSafeEqual(hash(secret),hash(key)))stop(403,'Kunci admin salah.');
   if(d.action==='login'){
    const token=randomBytes(32).toString('hex');
    run('INSERT INTO admin_tokens VALUES(?,?)',hash(key+'|'+token).toString('hex'),now+900000);
    return json(res,{token});
   }
   if(production)stop(403,'Masuk kembali.');
  }else{
   if(!one('SELECT 1 FROM admin_tokens WHERE id=? AND expires>?',sid,now)){
    throttle('admin-fail:'+req.client,30);stop(403,'Masuk kembali.');
   }
   if(d.action==='logout'){run('DELETE FROM admin_tokens WHERE id=?',sid);return json(res,{ok:true})}
  }
  if(d.section!==undefined)choice(d.section,['pending','public','checks','survey','partner','report']);
  if(d.page!==undefined)requireValid(Number.isSafeInteger(d.page)&&d.page>=0,'Halaman tidak valid.');
  if(d.action==='list')return json(res,view(d));
  if(d.action==='photo'){
   const item=one('SELECT image FROM photos WHERE ref=?',clean(d.ref,64));
   if(!item)stop(404,'Foto tidak ditemukan.');
   res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; sandbox"});
   return res.end(item.image);
  }
  db.exec('BEGIN IMMEDIATE');
  try{
   if(d.action==='verify'){
    const id=clean(d.place,40);
    requireValid(exists(id),'Lokasi tidak ditemukan.');
    requireValid(typeof d.checked==='boolean','Periksa pilihan.');
    run('INSERT OR REPLACE INTO checks VALUES(?,?,?)',id,d.checked?now:null,now);
   }else if(d.action==='erase')run('DELETE FROM inbox WHERE id=?',clean(d.id,50));
   else if(d.action!=='list')decide(d);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e}
  json(res,view(d));
 }
}
