import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {isIP} from 'node:net';
const name=(process.argv[2]||'').toLowerCase();
if(name.length>253||isIP(name)||!name.includes('.')||name.split('.').some(x=>!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(x))){
 console.error('Masukkan nama domain saja. Contoh: node configure.mjs sains.ngis.ing');process.exit(1)
}
const secret=()=>randomBytes(32).toString('hex');
try{
 writeFileSync('.env',`DOMAIN=${name}
WORKERS=2
ADMIN_KEY=${secret()}
PROXY_TOKEN=${secret()}
REGISTRATION_CODE=
BACKUP_KEEP=7
`,{flag:'wx',mode:0o600});
 console.log('Konfigurasi dibuat di .env. Simpan ADMIN_KEY secara privat.');
}catch(e){
 if(e.code!=='EEXIST')throw e;
 console.error('.env sudah ada. Tidak ada perubahan. Lihat panduan migrasi.');process.exit(1);
}
