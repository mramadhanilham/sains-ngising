'use strict';
// Only keep the moderator key in this page's memory.
let adminToken='',adminTimer,pageIndex=0,queue=null,tab='pending',epoch=0;
const previews=new Set();
function clearPreviews(){for(const u of previews)URL.revokeObjectURL(u);previews.clear()}
function lockAdmin(){
 if(adminToken)fetch('/api/admin',{method:'POST',keepalive:true,headers:{'X-Admin-Session':adminToken,'X-Ngising':'map','Content-Type':'application/json'},body:'{"action":"logout"}'}).catch(()=>{});
 clearTimeout(adminTimer);pageIndex=0;epoch++;adminToken='';queue=null;tab='pending';clearPreviews()}
window.addEventListener('pagehide',()=>{if($('#desk')){lockAdmin();adminLogin()}});
function adminLogin(){
 $('#projBody').innerHTML=`<div id="desk"><form class="panel answer" id="gate"><h2>${tr('Ruang moderator','Moderator desk')}</h2><label>${tr('Kunci admin','Admin key')}<input type="password" name="key" autocomplete="off" required></label><button class="btn yellow">${tr('Masuk','Sign in')}</button><p role="alert"></p></form></div>`;
 $('#gate').onsubmit=async e=>{
  e.preventDefault();const f=e.target,ticket=++epoch;
  const key=f.elements.key.value.trim();f.reset();f.querySelector('button').disabled=true;
  try{
   const info=await adminRequest({action:'login'},key);
   if(ticket!==epoch)return;
   adminToken=info.token;
   adminTimer=setTimeout(()=>{lockAdmin();if($('#desk'))adminLogin()},900000);
   await moderate();
  }catch(err){f.querySelector('[role=alert]').textContent=err.message}
  finally{f.querySelector('button').disabled=false}
 };
}
async function adminRequest(data,key){
 const r=await fetch('/api/admin',{method:'POST',headers:{...(key?{'X-Admin-Key':key}:{'X-Admin-Session':adminToken}),'X-Ngising':'map','Content-Type':'application/json'},body:JSON.stringify({...data,section:tab,page:pageIndex})});
 if(!r.ok){
  if(r.status===403&&!key&&$('#desk')){lockAdmin();adminLogin();toast(tr('Sesi berakhir','Session expired'))}
  throw Error(localError((await r.json()).error))
 }
 return data.action==='photo'?r.blob():r.json();
}
async function moderate(data={action:'list'}){
 if(['remove','erase'].includes(data.action)&&!confirm(tr('Hapus permanen? Menghapus lokasi juga menghapus semua foto dan ulasan terkait.','Delete permanently? Deleting a site also removes its photos and reviews.')))return;
 if(data.action==='verify'&&data.checked&&!confirm(tr('Sudah memastikan keberadaan toilet di lokasi ini? Tanggal hari ini akan dicatat.','Have you checked that a toilet exists here? Today’s date will be recorded.')))return;
 const ticket=++epoch;
 try{
  const result=await adminRequest(data);
  if(ticket!==epoch)return;
  queue=result;pageIndex=result.page;renderDesk();
  if(data.action!=='list'){toast(tr('Tersimpan','Saved'));await loadDirectory()}
 }catch(e){if(ticket===epoch){toast(e.message);if($('#gate'))$('#gate [role=alert]').textContent=e.message}}
}
const deskName=id=>seed.find(x=>x.id===id)?.name||queue.items.find(x=>x.table==='toilets'&&x.place===id)?.name||queue.names[id]||id;
function showTab(name,p=0){tab=name;pageIndex=p;return moderate()}
function renderDesk(){
 clearPreviews();
 const tabs={pending:tr('Antrean','Queue'),public:tr('Terbit','Published'),checks:tr('Verifikasi','Verification'),report:tr('Laporan','Reports'),survey:projectTitles.survei,partner:projectTitles.mitra};
 const sites=[...(pageIndex?[]:seed),...queue.items.filter(x=>x.table==='toilets'&&x.state==='public').map(x=>({...x,id:x.place}))];
 const group=k=>k==='checks'?sites:['pending','public'].includes(k)?queue.items.filter(x=>x.state===k):queue.inbox.filter(x=>x.kind===k);
 const items=group(tab);
 $('#desk').innerHTML=`<div class="sectionhead"><button class="textlink" onclick="moderate()">${ic('rotate-ccw',18)} ${tr('Segarkan','Refresh')}</button><button class="chip" onclick="lockAdmin();adminLogin()">${tr('Keluar','Sign out')}</button></div>
 <div class="chips">${Object.entries(tabs).map(([k,title])=>`<button class="chip ${k===tab?'on':''}" onclick="showTab('${k}')">${title} · ${queue.totals[k]}</button>`).join('')}</div>
 ${pager(pageIndex,queue.totals[tab],queue.limit,"showTab(tab,") }<div class="deskList">${items.map((x,i)=>{
 let html='';
 if(tab==='checks'){
  const checked=queue.checks.find(y=>y.place===x.id)?.checked;
  html=`<h3>${safeText(x.name)}</h3><p>${safeText(x.address)} · ${x.lat}, ${x.lng}</p><b>${checked?'✓ '+dateFor(checked):tr('Belum diverifikasi','Unverified')}</b><div class="buttons"><button class="chip on" data-act="verify" data-i="${i}">${tr('Konfirmasi hari ini','Confirm today')}</button>${checked?`<button class="chip" data-act="uncheck" data-i="${i}">${tr('Cabut verifikasi','Revoke verification')}</button>`:''}</div>`;
 }else if(x.payload){
  html='<small>'+dateFor(x.created)+'</small>'+Object.entries(x.payload).map(([key,v])=>'<div><b>'+questions[key][0]+'</b> · '+safeText(key==='place'?deskName(v):typeof questions[key][1]==='object'?questions[key][1][v]:v)+'</div>').join('')+`<button class="erase" data-act="erase" data-i="${i}">${tr('Hapus','Delete')}</button>`;
 }else{
  const body=x.table==='toilets'?safeText(x.address)+' · '+x.lat+', '+x.lng+' · '+feeLabel[x.fee]+' · '+tr('Akses disabilitas','Accessible')+' '+safeText(x.access)+' · '+JSON.parse(x.facilities).map(facility).join(', '):x.table==='ratings'?safeText(x.nickname)+' · '+x.stars+' ★<p>'+safeText(x.comment)+'</p>':`<button data-act="photo" data-i="${i}" class="textlink">${tr('Lihat foto','View photo')}</button>`;
  html=`<small>${itemNames[x.table]} · ${dateFor(x.created)}</small><h3>${safeText(deskName(x.place))}</h3><div>${body}</div><div class="buttons">${tab==='pending'?`<button class="chip on" data-act="approve" data-i="${i}" ${x.table==='photos'?'disabled':''}>${tr('Terbitkan','Publish')}</button>`:''}<button class="erase" data-act="remove" data-i="${i}">${tr('Hapus','Delete')}</button></div>`;
 }
 return '<article class="panel">'+html+'</article>';
 }).join('')||'<p>'+tr('Belum ada data di sini.','No entries here yet.')+'</p>'}</div>`;
 $('.deskList').onclick=async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const {act,i}=b.dataset,row=items[i];
  if(act==='photo'){
   try{
    const blob=await adminRequest({action:act,ref:row.ref});if(!b.isConnected)return;
    const img=new Image();img.src=URL.createObjectURL(blob);previews.add(img.src);
    const approve=b.closest('article').querySelector('[data-act=approve]');
    img.onload=()=>{if(approve)approve.disabled=false};b.replaceWith(img);
   }catch(e){toast(e.message)}
  }else if(tab==='checks')moderate({action:'verify',checked:act==='verify',place:row.id});
  else moderate({action:act,ref:row.ref,table:row.table,id:row.id});
 };
}
