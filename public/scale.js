'use strict';
let pageNumber=0,detailTicket=0,moreDetails=false;
const metricsBySite=new Map(),sitePhotos=new Map(),checkIndex=new Map();
const starCounts=[0,0,0,0,0,0];
const countReviews=id=>metricsBySite.get(id)?.n||0;
const gallerySize=id=>sitePhotos.get(id)?.n||0;
const totalReviews=()=>starCounts.reduce((a,b)=>a+b,0);
const totalPoints=()=>starCounts.reduce((a,b,i)=>a+b*i,0);
function indexCatalog(data){
 metricsBySite.clear();sitePhotos.clear();checkIndex.clear();starCounts.fill(0);
 for(const row of data.counts){
  const x=metricsBySite.get(row.place)||{n:0,stars:0};
  x.n+=row.n;x.stars+=row.n*row.stars;starCounts[row.stars]+=row.n;
  metricsBySite.set(row.place,x);
 }
 for(const row of data.gallery)sitePhotos.set(row.place,row);
 for(const c of data.checks)checkIndex.set(c.place,c);
 const mine=new Set(data.own);
 for(const t of data.toilets)t.mine=mine.has(t.id);
}
function pager(index,total,size,action){
 if(total<=size)return '';
 const pages=Math.ceil(total/size);
 return `<div class="flow pagination"><button class="chip" ${index?'':'disabled'} onclick="${action}${index-1})">← ${tr('Kembali','Back')}</button><b>${index+1} / ${pages}</b><button class="chip" ${index+1<pages?'':'disabled'} onclick="${action}${index+1})">${tr('Lanjut','Next')} →</button></div>`;
}
function listPage(n){
 pageNumber=n;selected=null;listPlaces(true,true);$('#items').scrollTop=0;
 if(matchMedia('(max-width:800px)').matches)$('#atlas').scrollIntoView({block:'center'})
}
async function openSpot(id,next=-1){
 const p=oneSpot(id);if(!p||!atlas)return;
 const ticket=++detailTicket;
 if(next<0){next=0;expanded('<h2>'+safeText(p.name)+'</h2><p>'+tr('Memuat rincian…','Loading details…')+'</p>')}
 const panel=modal.firstElementChild;
 try{
  const r=await fetch('/api/details?place='+encodeURIComponent(id)+'&page='+next,{cache:'no-store'});
  if(!r.ok)throw Error();
  const data=await r.json();
  if(ticket!==detailTicket||!modal.open||panel!==modal.firstElementChild||!atlas)return;
  const y=modal.scrollTop;
  ratings=next?[...ratings,...data.ratings]:data.ratings;
  photos=next?[...photos,...data.photos]:data.photos;
  moreDetails=data.more;
  drawSpot(id,next);
  if(next)modal.scrollTop=y;
 }catch(e){
  if(ticket===detailTicket&&panel===modal.firstElementChild&&modal.open)pop('<p>'+tr('Tidak dapat memuat rincian. Segarkan peta.','Could not load details. Refresh the map.')+'</p>');
 }
}
function accountTools(){
 return '<div class="chips"><button class="chip" onclick="passwordDialog()">'+tr('Ganti kata sandi','Change password')+'</button><button class="chip" onclick="allDevices()">'+tr('Keluar di semua perangkat','Sign out everywhere')+'</button></div>';
}
async function allDevices(){
 if(confirm(tr('Keluar dari semua perangkat termasuk ini?','Sign out on all devices including this one?')))await sessionAction({mode:'logoutAll'});
}
function passwordDialog(){
 pop(`<h2>${tr('Ganti kata sandi','Change password')}</h2><p>${tr('Perangkat lain akan keluar dari akun ini.','Other devices will be signed out.')}</p><form id="resetPass"><label>${tr('Kata sandi saat ini','Current password')}<input required type="password" autocomplete="current-password" name="password" maxlength="128"></label>
 <label>${tr('Kata sandi baru (12–128 karakter)','New password (12–128 characters)')}<input required type="password" name="next" minlength="12" maxlength="128" autocomplete="new-password"></label>
 <p role="alert"></p><button class="btn yellow">${tr('Simpan','Save')}</button></form>`);
 $('#resetPass').onsubmit=e=>{e.preventDefault();sessionAction({mode:'password',...Object.fromEntries(new FormData(e.target))})};
}
async function sessionAction(data){
 const form=$('dialog form'),msg=form.querySelector('[role=alert]'),btn=form.querySelector('button');
 btn.disabled=true;
 try{
  const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json','X-Ngising':'map'},body:JSON.stringify(data)});
  if(!r.ok){msg.textContent=localError((await r.json()).error);return}
  form.reset();modal.close();ratings=[];photos=[];
  if(!await loadDirectory())return location.reload();
  toast(tr('Perubahan tersimpan.','Changes saved.'));
 }catch{msg.textContent=tr('Periksa koneksi.','Check your connection.')}finally{btn.disabled=false}
}
