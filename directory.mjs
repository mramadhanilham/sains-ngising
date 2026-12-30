import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const etag=buf=>'"'+createHash('sha256').update(buf).digest('hex')+'"';
export function asset(bytes,type){
 return {bytes,type,tag:etag(bytes),gz:bytes.length>1200&&/text|json|javascript|svg/.test(type)?gzipSync(bytes,{level:4}):null};
}
export function send(req,res,item){
 const gzip=item.gz&&/\bgzip\b(?!\s*;\s*q=0(?:[,. ]|$))/.test(req.headers['accept-encoding']||'');
 const tag=(gzip?'W/':'')+item.tag;
 if(item.gz)res.setHeader('Vary',res.hasHeader('Vary')?'Cookie, Accept-Encoding':'Accept-Encoding');
 res.setHeader('ETag',tag);res.setHeader('Cache-Control','private, no-cache');
 if(req.headers['if-none-match']===tag){res.writeHead(304);return res.end()}
 const data=gzip?item.gz:item.bytes;
 if(gzip)res.setHeader('Content-Encoding','gzip');
 res.writeHead(200,{'Content-Type':item.type,'Content-Length':data.length});
 res.end(data);
}
export function catalog({db,one,rows,json,stop,visible}){
 db.exec('BEGIN IMMEDIATE');
 for(const t of ['toilets','ratings','photos','checks']){
  if(t!=='checks'){
   db.exec(`CREATE INDEX IF NOT EXISTS ${t}_mine ON ${t}(owner,state,created DESC);
    CREATE INDEX IF NOT EXISTS ${t}_published ON ${t}(state,created DESC);`);
   if(t!=='toilets')db.exec(`CREATE INDEX IF NOT EXISTS ${t}_detail ON ${t}(place,state,created DESC)`);
  }
  for(const op of ['INSERT','UPDATE','DELETE']){
   const when=t==='checks'?'':' WHEN '+(op==='DELETE'?"OLD.state='public'":op==='INSERT'?"NEW.state='public'":"OLD.state='public' OR NEW.state='public'");
   db.exec(`CREATE TRIGGER IF NOT EXISTS rev_${t}_${op} AFTER ${op} ON ${t}${when} BEGIN UPDATE catalog_version SET version=version+1 WHERE id=1; END`);
  }
 }
 db.exec('COMMIT');
 const version=()=>one('SELECT version FROM catalog_version WHERE id=1').version;
 let cached;
 function snapshot(){
  if(cached?.version===version())return cached;
  db.exec('BEGIN');
  let result;
  try{
   const toilets=rows("SELECT id,name,address,lat,lng,access,fee,facilities,created FROM toilets WHERE state='public' ORDER BY created DESC,id");
   const checks=rows("SELECT * FROM checks WHERE "+visible);
   const counts=rows("SELECT place,stars,count(*) AS n FROM ratings WHERE state='public' AND "+visible+" GROUP BY place,stars");
   const gallery=rows("SELECT place,count(*) AS n,min(id) AS id FROM photos WHERE state='public' AND "+visible+" GROUP BY place");
   result={version:version(),toilets,checks,counts,gallery};
  }finally{db.exec('COMMIT')}
  const file=asset(Buffer.from(JSON.stringify(result)),'application/json; charset=utf-8');
  cached={version:result.version,file};
  return cached;
 }
 function details(res,user,place,page){
  if(!Number.isSafeInteger(page)||page<0||page>1000000)stop(400,'Halaman tidak valid.');
  const me=user?.id||'';
  if(!/^[0-7]$/.test(place)&&!one("SELECT 1 FROM toilets WHERE id=? AND state='public'",place))stop(404,'Lokasi tidak ditemukan.');
  const part=(t,cols)=>rows(`SELECT ${cols},owner=? AS mine FROM ${t} WHERE place=? AND state='public' ORDER BY mine DESC,created DESC,rowid DESC LIMIT 21 OFFSET ?`,me,place,page*20);
  const ratings=part('ratings','place,nickname,stars,created,comment'),photos=part('photos','place,id,created');
  return json(res,{ratings:ratings.slice(0,20),photos:photos.slice(0,20),more:ratings.length>20||photos.length>20});
 }
 return (req,res,url,user)=>{
  if(url.pathname==='/api/catalog')return send(req,res,snapshot().file);
  return details(res,user,url.searchParams.get('place')||'',Number(url.searchParams.get('page')||0));
 };
}
