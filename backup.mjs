import {DatabaseSync,backup} from 'node:sqlite';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readdirSync,renameSync,rmSync,statSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
process.umask(0o077);
const storage=process.env.DATA_DIR||fileURLToPath(new URL('./data',import.meta.url));
const dir=process.env.BACKUP_DIR||join(storage,'backups');
const keep=Number(process.env.BACKUP_KEEP||7);
const daily=process.argv.includes('--daily');
if(!Number.isInteger(keep)||keep<1||keep>365)throw Error('BACKUP_KEEP harus 1–365');
mkdirSync(dir,{recursive:true,mode:0o700});
const backups=()=>readdirSync(dir).filter(n=>/^daily-[\dT.Z-]+\.sqlite$/.test(n)).sort().reverse();
async function snapshot(){
 const path=join(dir,(daily?'daily-':'ngising-')+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite');
 const db=new DatabaseSync(join(storage,'ngising.sqlite'),{readOnly:true});
 const tmp=path+'.part';
 try{
  await backup(db,tmp,{rate:512});
  const dest=new DatabaseSync(tmp);
  try{
   dest.exec('PRAGMA journal_mode=DELETE;');
   for(const t of ['sessions','limits','admin_tokens'])if(dest.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t))dest.exec('DELETE FROM '+t);
   if(dest.prepare('PRAGMA quick_check').get().quick_check!=='ok'||dest.prepare('PRAGMA foreign_key_check').get())throw Error('Pemeriksaan basis data gagal');
  }finally{dest.close()}
  renameSync(tmp,path);console.log(path);
  if(daily)for(const name of backups().slice(keep))rmSync(join(dir,name));
 }finally{db.close();rmSync(tmp,{force:true})}
}
if(!daily)await snapshot();
else for(;;){
 try{
  const recent=backups()[0];
  if(!recent||Date.now()-statSync(join(dir,recent)).mtimeMs>=86400000)await snapshot();
 }catch(e){console.error(new Date().toISOString(),'Backup gagal',e.message)}
 await sleep(900000);
}
