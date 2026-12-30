import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,existsSync,linkSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
process.umask(0o077);
const [source,dir]=process.argv.slice(2);
if(!source||!dir)throw Error('node restore.mjs <file.sqlite> <direktori-tujuan-baru>');
const path=join(resolve(dir),'ngising.sqlite');
if(['','-shm','-wal','-journal'].some(x=>existsSync(path+x)))throw Error('Direktori tujuan sudah memiliki data. Gunakan folder baru.');
mkdirSync(dir,{recursive:true,mode:0o700});
const db=new DatabaseSync(resolve(source),{readOnly:true});
const temp=path+'.'+randomUUID()+'.tmp';
try{
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw Error('Salinan rusak.');
 for(const t of ['users','toilets','ratings','sessions','photos'])db.prepare('SELECT 1 FROM '+t+' LIMIT 1').get();
 await backup(db,temp);
 const restored=new DatabaseSync(temp);
 try{
  restored.exec('PRAGMA journal_mode=DELETE; DELETE FROM sessions;');
  for(const t of ['limits','admin_tokens'])if(restored.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(t))restored.exec('DELETE FROM '+t);
 }finally{restored.close()}
 linkSync(temp,path);console.log('Pemulihan berhasil',path);
}finally{db.close();if(existsSync(temp))unlinkSync(temp)}
