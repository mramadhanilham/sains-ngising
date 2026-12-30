// Verify the public pages on the configured deployment. Does not write or send account data.
const domain=process.env.DOMAIN;
if(!domain||!/^[a-zA-Z0-9.-]+$/.test(domain))throw Error('Gunakan node --env-file=.env check-live.mjs');
const base='https://'+domain;
const paths=['/healthz','/?lang=id','/?lang=en','/api/catalog','/api/community?view=me','/api/details?place=0','/scale.js','/style.css','/mascot.webp'];
for(const path of paths){
 const r=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok||!r.headers.has('strict-transport-security'))throw Error('Cek HTTPS dan status aplikasi di '+path+' ('+r.status+')');
 if(path==='/healthz'&&!(await r.json()).ok)throw Error('Penyimpanan belum siap');
 else if(path.startsWith('/?')&&!(await r.text()).includes('lang="'+path.slice(-2)+'"'))throw Error('Bahasa tidak sesuai');
 else if(path==='/api/catalog'&&!Array.isArray((await r.json()).toilets))throw Error('Direktori bermasalah');
 else if(path==='/api/community?view=me'&&(await r.json()).signedIn!==false)throw Error('Sesi publik bermasalah');
 if(!r.bodyUsed)await r.arrayBuffer();
 console.log('OK',path);
}
