'use strict';
const safeText=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const mapBase=[-.034,109.345],areaBounds=[[-.45,109.05],[.42,109.74]];
const seed=places.map(([name,address,lat,lng,source,acc,type],i)=>({id:String(i),name,address,lat,lng,source,access:acc?'yes':'no',fee:'unknown',type,facilities:[]}));
let toiletSpots=seed, photos=[],ratings=[],signedIn=false,dirError='',loaded=false,requestNum=0;
let atlas=null,markers,locator=null,picker=null,selected=null,focusId=null,localBase=null,photoReady=null;
const myRatings=id=>ratings.filter(r=>r.place===id), pics=id=>photos.filter(r=>r.place===id), oneSpot=id=>toiletSpots.find(p=>p.id===id), avgFor=id=>{const x=metricsBySite.get(id);return x?x.stars/x.n:0};
const photoURL=id=>'/api/community?photo='+encodeURIComponent(id);
const pinIcon=(type='toilet',color='gold')=>L.divIcon({className:'map-dot',iconSize:[39,46],iconAnchor:[19,45],popupAnchor:[0,-43],html:'<span class="marker '+color+'">'+ic(type,20)+'</span>'});
const feeLabel={gratis:'Free',berbayar:'Paid',pelanggan:'Customers only',unknown:'Fee unknown'};
const ratingLabel=id=>{let a=avgFor(id);return a?'<span class="rate">'+ic('star',16)+' '+num(a,1)+' <span>('+countReviews(id)+')</span></span>':'<span class="unrated">No ratings yet</span>'};
function releaseMap(){pageNumber=0;detailTicket++;if(atlas){atlas.remove();atlas=null}clearPicker();selected=focusId=null;locator=null;}
function clearPicker(){if(picker){picker.remove();picker=null}}
function dirStatus(){
 let target=$('#dirStatus');
 if(target)target.innerHTML=dirError?safeText(dirError)+' <button class="textlink" onclick="loadDirectory()">Retry</button>':loaded?'':'Loading community posts…';
}
async function loadDirectory(){
 const ticket=++requestNum;
 try{
  const [r,me]=await Promise.all([fetch('/api/catalog',{cache:'no-cache'}),fetch('/api/community?view=me',{cache:'no-store'})]);
  if(!r.ok||!me.ok)throw Error();
  const data={...await r.json(),...await me.json()};
  if(ticket!==requestNum)return false;
  indexCatalog(data);
  const added=data.toilets.map(p=>({...p,facilities:JSON.parse(p.facilities)}));
  toiletSpots=[...seed,...added];checks=data.checks; pending=data.pending; signedIn=data.signedIn; accountName=data.account; inviteNeeded=data.needsCode; refreshAccount();
  places.length=seed.length;
  for(const t of added)places.push([t.name,t.address,t.lat,t.lng,null,t.access==='yes','Community',t.id]);
  loaded=true;dirError='';
 }catch(e){if(ticket!==requestNum)return false;dirError='Could not load community posts.'}
 dirStatus();
 if(atlas){listPlaces();if(focusId){let id=focusId;focusId=null;if(oneSpot(id))pickSpot(id);else toast('Site not found.')}}
 if($('.numbers'))$('.numbers').innerHTML=stats();
 if($('.page .stats'))dataPage();
 renderNumbers();
 return !dirError;
}
function mapFor(el,center,zoom){
 const m=L.map(el,{zoomControl:false,attributionControl:false,scrollWheelZoom:false,minZoom:9,maxZoom:19,maxBounds:L.latLngBounds(areaBounds).pad(.2),maxBoundsViscosity:.94}).setView(center,zoom);
 L.control.zoom({position:'bottomright',zoomInTitle:'Zoom in',zoomOutTitle:'Zoom out'}).addTo(m);
 L.control.attribution({prefix:false,position:'bottomleft'}).addAttribution('<a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">© OpenStreetMap</a> · <a href="https://download.geofabrik.de/asia/indonesia/kalimantan.html" target="_blank" rel="noopener">Geofabrik</a>').addTo(m);
 const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{minZoom:9,maxZoom:19,keepBuffer:1,updateWhenIdle:true});
 let fallback=false;
 const useBackup=()=>{if(fallback||!m.getContainer().isConnected)return;fallback=true;
  if(!localBase)localBase=fetch('/pontianak.json').then(r=>r.json());
  localBase.then(([lines,labels])=>{
   if(!m.getContainer().isConnected)return;
   const cv=L.canvas({padding:.3,pane:'mapPaneBase'});
   const base=m.createPane('mapPaneBase');base.style.zIndex='155';base.style.pointerEvents='none';
   const styles=['','#fff','#fff','#ffd065','#9bcfe8','#a2d9f1','#bcdfa0'];
   for(const [kind,points,name] of lines){
    const wide=name==='Sungai Kapuas Kecil'||name==='Sungai Landak';
    const style={renderer:cv,interactive:false,color:styles[kind],weight:wide?14:[0,1.6,3,4,1.4,1,1][kind],opacity:1,fillOpacity:1};
    (kind>4?L.polygon:L.polyline)(points.map(([x,y])=>[y/1e5,109+x/1e5]),style).addTo(m);
   }
   const caption=L.layerGroup().addTo(m);function drawLabels(){if(!m.getContainer().isConnected||!m.hasLayer(caption))return;caption.clearLayers();let used=[];
    for(const [x,y,n] of labels){let point=m.latLngToLayerPoint([y,x]);if(!m.getBounds().contains([y,x])||used.some(p=>Math.abs(p.x-point.x)<112&&Math.abs(p.y-point.y)<35))continue;used.push(point);
     L.marker([y,x],{pane:'mapPaneBase',interactive:false,keyboard:false,icon:L.divIcon({className:'areaName',html:safeText(n),iconSize:[112,20]})}).addTo(caption)}
   }drawLabels();m.on('moveend',drawLabels);
   const hint=L.control({position:'topright'});hint.onAdd=()=>{let b=L.DomUtil.create('span','mapHint');b.textContent='Basic map · limited detail';return b};hint.addTo(m)
  }).catch(()=>{toast('Map details unavailable. Use the list or coordinates.')})
 };
 layer.on('tileerror',useBackup).addTo(m);
 return m
}
function toilets(id){
 main.innerHTML=`<section class="wrap mapPage"><div class="mapTop"><div><div class="eyebrow">${ic('map-pin',18)} Greater Pontianak</div><h1>Toilet map</h1></div><div class="buttons"><button id="gps" class="btn" onclick="findMe()">${ic('locate-fixed')} ${geo?'Clear location':'My location'}</button><button class="btn yellow" onclick="newSpot()"><span aria-hidden="true">＋</span> Add toilet</button></div></div>
 <div class="mapFilters"><label class="seek">${ic('search')}<input id="loc" type="search" placeholder="Search for a place or area…" aria-label="Search for a place or area" oninput="listPlaces(true)"></label>
 <select id="access" aria-label="Filter amenities" onchange="listPlaces(true)"><option value="">All amenities</option><option value="verified">${tr("Terverifikasi","Verified")}</option><option value="access">Accessible toilet</option><option value="gratis">Free</option><option value="photo">Has photos</option><option value="star">4 stars or higher</option>${['Air','Tisu','Sabun','Duduk','Jongkok','Semprotan'].map(n=>'<option value="'+n+'">'+facility(n)+'</option>').join('')}</select>
 <select id="sort" aria-label="Sort sites" onchange="selected=null;listPlaces()"><option value="normal">Default order</option><option value="rating">Highest rated</option><option value="recent">Newest</option><option value="near">Nearest</option></select></div>
 <div class="userLine"><button class="textlink" type="button" data-account onclick="accountDialog()">Account</button></div><div id="dirStatus" role="status"></div><div id="gpsStatus" role="status"></div>
 <div class="mapSplit"><div class="mapArea"><div id="atlas" aria-label="Interactive toilet map" role="region"></div><button class="mapReset" onclick="fitShown()" title="Show all results">${ic('map',17)} All sites</button><div class="legend"><span><i></i>Sisparnas</span><span><i></i>Community</span></div></div>
 <div class="mapList"><div class="listTitle"><h3 id="count"></h3><button aria-label="Refresh data" title="Refresh data" onclick="loadDirectory()">${ic('rotate-ccw',18)}</button></div><div id="items"></div></div></div>
 <div class="note">${ic('info',17)}<span>Sisparnas pins mark tourist areas. Verification confirms that a toilet exists at the site. The entrance may be elsewhere. Check access, fees and hours before you go. GPS distances are straight-line estimates. Directions open in Google Maps.</span></div></section>`;
 refreshAccount();atlas=mapFor('atlas',mapBase,12);markers=L.layerGroup().addTo(atlas);
 if(geo){$('#sort').value='near';showMe()}
 listPlaces();dirStatus();if(id){if(oneSpot(id))pickSpot(id);else if(!loaded)focusId=id;else toast('Site not found.')}
 if(loaded)loadDirectory()
}
function whichSpots(){
 const text=$('#loc').value.trim().toLowerCase(),attribute=$('#access').value,order=$('#sort').value;
 const rows=toiletSpots.filter(t=>(t.name+' '+t.address+' '+(t.type||'komunitas')+' '+(t.source?'sisparnas':'')).toLowerCase().includes(text)&&(!attribute||(attribute==='verified'?verified(t.id):attribute==='access'?t.access==='yes':attribute==='gratis'?t.fee==='gratis':attribute==='photo'?gallerySize(t.id):attribute==='star'?avgFor(t.id)>=4:t.facilities.includes(attribute))));
 if(order==='rating')rows.sort((a,b)=>avgFor(b.id)-avgFor(a.id)||countReviews(b.id)-countReviews(a.id));
 if(order==='recent')rows.sort((a,b)=>(b.created||0)-(a.created||0));
 if(order==='near'&&geo)rows.sort((a,b)=>distance(a.lat,a.lng)-distance(b.lat,b.lng));return rows
}
function fitShown(){const rows=whichSpots();if(rows.length)atlas.fitBounds(rows.map(p=>[p.lat,p.lng]),{padding:[46,55],maxZoom:16});else atlas.setView(mapBase,12)}
function listPlaces(fit=false,preserve=false){
 if(!atlas)return;
 if($('#sort').value==='near'&&!geo){$('#sort').value='normal';findMe();return}
 const filtered=whichSpots(),size=60;
 if(!preserve)pageNumber=0;
 const target=filtered.findIndex(t=>t.id===selected);
 if(!fit&&target>=0)pageNumber=Math.floor(target/size);
 pageNumber=Math.min(pageNumber,Math.max(0,Math.ceil(filtered.length/size)-1));
 const rows=filtered.slice(pageNumber*size,(pageNumber+1)*size);$('#count').textContent=filtered.length+' sites found';markers.clearLayers();
 if(!rows.some(t=>t.id===selected))selected=null;
 const pins=[];
 $('#items').innerHTML=rows.map(p=>{
  const d=distance(p.lat,p.lng),img=sitePhotos.get(p.id),active=p.id===selected;
  const point=atlas.latLngToLayerPoint([p.lat,p.lng]);
  const near=pins.some(pt=>point.distanceTo(pt)<32);pins.push(point);
  const badge=pinIcon('toilet',active?'chosen':p.source?'gold':'coral');
  if(near){badge.options.iconAnchor=[48,38];badge.options.className+=' offset'}
  L.marker([p.lat,p.lng],{icon:badge,title:p.name,alt:p.name,zIndexOffset:active?900:0}).bindTooltip(safeText(p.name),{direction:'top',offset:[0,-43]}).on('click',()=>openSpot(p.id)).addTo(markers);
  return `<div class="mapItem ${active?'picked':''}" id="spot-${p.id}"><button class="spotPick" onclick="pickSpot('${p.id}')" aria-label="Show ${safeText(p.name)} on map">${img?'<img src="'+photoURL(img.id)+'" alt="" loading="lazy">':'<span class="spotGlyph '+(p.source?'':'user')+'">'+ic('toilet',28)+'</span>'}<span><strong>${safeText(p.name)}</strong><span class="address">${safeText(p.address)}</span>${badgeInfo(p)}</span></button>
  <div class="ratingRow">${ratingLabel(p.id)}${d!==null?'<b>'+num(d)+' km</b>':''}<button class="textlink" onclick="openSpot('${p.id}')">Details</button></div></div>`
 }).join('')||'<div class="empty">No sites match.<button class="textlink" onclick="resetMapFilters()">Reset filters</button></div>';
 if(filtered.length>size){
  const region=$('#items');
  region.insertAdjacentHTML('afterbegin',pager(pageNumber,filtered.length,size,'listPage('));
  region.insertAdjacentHTML('beforeend',pager(pageNumber,filtered.length,size,'listPage('));
  region.insertAdjacentHTML('afterbegin','<small class="pageHint">'+tr('Peta menampilkan 60 titik per halaman.','Map shows 60 pins per page.')+'</small>');
 }
 if(fit&&rows.length)atlas.fitBounds(rows.map(p=>[p.lat,p.lng]),{padding:[46,55],maxZoom:16})
}
function resetMapFilters(){$('#loc').value='';$('#access').value='';listPlaces(true)}
function pickSpot(id){const t=oneSpot(id);if(!t)return;selected=id;listPlaces();atlas.setView([t.lat,t.lng],16,{animate:false});
 const box=document.createElement('div');box.className='spotPop';box.innerHTML='<strong>'+safeText(t.name)+'</strong>'+ratingLabel(id)+'<button class="btn yellow" onclick="openSpot(\''+id+'\')">Photos & reviews</button>';
 L.popup({maxWidth:218,autoPanPadding:[24,45]}).setLatLng([t.lat,t.lng]).setContent(box).openOn(atlas);
 if(matchMedia('(max-width: 800px)').matches)$('#atlas').scrollIntoView({block:'center'})
}
function gpsRequest(ok,b,msg){
 const bad=()=>{b.disabled=false;msg.textContent='GPS unavailable. Allow location access or choose a point manually.'};
 if(!navigator.geolocation)return bad();b.disabled=true;msg.textContent='Locating you…';
 navigator.geolocation.getCurrentPosition(r=>{b.disabled=false;const ll=[r.coords.latitude,r.coords.longitude];if(!L.latLngBounds(areaBounds).contains(ll)){msg.textContent='You are outside Greater Pontianak. Choose a point manually.';return}msg.textContent='GPS accuracy about '+num(r.coords.accuracy,0)+' m. Check the position.';ok(ll)},bad,{enableHighAccuracy:true,timeout:10000,maximumAge:20000})
}
function showMe(){locator=L.circleMarker(geo,{radius:9,fillColor:'#147df1',fillOpacity:1,color:'white',weight:3}).addTo(atlas).bindTooltip('My location');$('#gps').innerHTML=ic('x')+' Clear location'}
function findMe(){
 if(geo){geo=null;locator?.remove();locator=null;$('#gps').innerHTML=ic('locate-fixed')+' My location';$('#gpsStatus').textContent='';$('#sort').value='normal';listPlaces();return}
 const old=atlas;gpsRequest(ll=>{if(old!==atlas)return;geo=ll;showMe();$('#sort').value='near';selected=null;listPlaces();let t=whichSpots()[0];if(t)atlas.fitBounds([ll,[t.lat,t.lng]],{padding:[50,55],maxZoom:16});else atlas.setView(ll,14);$('#items').scrollTop=0},$('#gps'),$('#gpsStatus'))
}
function expanded(s){pop(s);modal.classList.add('wideMap')}
function backSpot(id){return '<button type="button" class="back" onclick="openSpot(\''+id+'\')">'+ic('chevron-left',16)+'Back to details</button>'}
function drawSpot(id,page){
 const p=oneSpot(id);if(!p)return;
 const list=myRatings(id),gallery=pics(id),own=list.find(r=>r.mine),idx=toiletSpots.indexOf(p);
 const tags=[feeLabel[p.fee],p.access==='yes'?'Accessible toilet':p.access==='no'?'No accessible toilet':'Accessibility unknown',...p.facilities.map(facility)];
 expanded(`<div class="spotDetail"><div class="typeLabel">${p.source?'Sisparnas · Visitor area':'Community'}</div><h2>${safeText(p.name)}</h2><div class="address">${safeText(p.address)}</div><div class="ratingRow">${ratingLabel(id)}${geo?'<b>'+num(distance(p.lat,p.lng))+' km</b>':''}
 <a class="btn yellow" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer">${ic('navigation',18)} Directions</a></div>
 ${badgeInfo(p,true)}<div class="facTags">${tags.map(t=>'<span>'+safeText(t)+'</span>').join('')}</div>
 <div class="compact">${p.source?link('View Sisparnas source','https://sisparnas.kemenpar.go.id/p/'+p.source):'Added '+dateFor(p.created)}<button class="textlink" onclick="modal.close();pickSpot('${id}')">View on map</button></div>
 <div class="detailTitle"><h3>Photos (${Math.max(gallery.length,gallerySize(id))})</h3><button class="textlink" onclick="editContribution('${id}','photo')">${ic('camera',18)} Upload photo</button></div>
 ${gallery.length?'<div class="gallery">'+gallery.map(f=>'<button onclick="zoomPhoto(\''+id+'\',\''+f.id+'\')"><img src="'+photoURL(f.id)+'" alt="Facility photo '+safeText(p.name)+'"></button>').join('')+'</div>':'<p class="emptyLine">No photos yet. Show the entrance or amenities.</p>'}
 <div class="detailTitle"><h3>Reviews (${Math.max(list.length,countReviews(id))})</h3><button class="textlink" onclick="editContribution('${id}','review')">${ic('star',18)} ${own?'Edit review':'Write review'}</button></div>
 ${list.map(r=>`<div class="reviewLine"><b>${safeText(r.nickname)}${r.mine?' (you)':''}</b><small>${dateFor(r.created)}</small><div class="stars" aria-label="${r.stars} stars">${'★'.repeat(r.stars)}${'☆'.repeat(5-r.stars)}</div><p>${safeText(r.comment)}</p>${r.mine?'<button class="erase" onclick="confirmErase(\''+id+'\',\'removeReview\')">Delete my review</button>':''}</div>`).join('')||'<p class="emptyLine">No reviews yet. What was it like when you visited?</p>'}
 ${moreDetails?`<button type="button" class="chip" onclick="openSpot('${id}',${page+1})">${tr('Lihat foto dan ulasan lainnya','More photos and reviews')}</button>`:''}
 <button class="textlink" onclick="reportIssue('${id}')">${tr("Laporkan konten atau lokasi","Report content or location")}</button><div class="privateNote"><b>Toilet comfort score</b><p>${reviews[id]?reviews[id].score+'/100 · '+rating(reviews[id].score):'Rate eight criteria for your own records in this browser.'}</p><button class="textlink" onclick="review(${idx})">${reviews[id]?'Edit':'Add'} personal score</button></div>
 ${p.mine&&!list.length&&!gallery.length&&!moreDetails?'<button class="erase" onclick="confirmErase(\''+id+'\',\'removePlace\')">Delete my site</button>':''}</div>`)
}
function dateFor(n){return new Date(n).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Pontianak'})}
function zoomPhoto(id,file){const p=oneSpot(id),img=pics(id).find(f=>f.id===file);if(!img)return;expanded(backSpot(id)+'<h2>'+safeText(p.name)+'</h2><img class="fullPhoto" src="'+photoURL(file)+'" alt="Toilet facilities"><div class="compact">'+dateFor(img.created)+(img.mine?'<button class="erase" onclick="confirmErase(\''+id+'\',\'removePhoto\',\''+file+'\')">Delete my photo</button>':'')+'</div>')}
function confirmErase(id,kind,file=''){
 const item={removePhoto:'photo',removeReview:'rating and review',removePlace:'site'}[kind];
 pop('<h2>Delete '+item+'?</h2><p>Your contribution at '+safeText(oneSpot(id).name)+' will be permanently deleted.</p><div class="buttons"><button class="btn" onclick="openSpot(\''+id+'\')">Cancel</button><button class="btn red" id="del" onclick="eraseNow(\''+id+'\',\''+kind+'\',\''+file+'\')">Yes, delete</button></div><p id="problem" role="alert"></p>')
}
async function eraseNow(id,kind,file){const body=new FormData();body.set('id',file);body.set('action',kind);body.set('place',id);await sendContribution(body,$('#del'))}
async function loginOK(afterLogin){
 if(!loaded||dirError)await loadDirectory();
 if(!atlas)return false;
 if(dirError){pop('<h2>Connection lost</h2><p>Storage unavailable. Reload before trying again.</p><button class="btn" onclick="modal.close();loadDirectory()">Reload</button>');return false}
 if(signedIn)return true;
 accountDialog(false,afterLogin);return false
}
function ratingForm(r={},optional=false){
 return `<fieldset class="ratingInput"><legend>Rating ${optional?'(optional)':'· required'}</legend><div>${[1,2,3,4,5].map(n=>`<label><input type="radio" name="stars" value="${n}" aria-label="${n} stars" ${r.stars===n?'checked':''} ${optional?'':'required'} onchange="starMessage(this.value)"><span>${ic('star',32)}</span></label>`).join('')}</div><small id="starText">Select 1–5 stars</small></fieldset>
 <label>Review<textarea name="comment" maxlength="800" rows="3" placeholder="How were cleanliness, water and access?">${safeText(r.comment)}</textarea></label>
 <label>Display name (optional)<input type="text" maxlength="32" name="nickname" value="${safeText(r.nickname)}" placeholder="Visitor"></label>`
}
function starMessage(n){$('#starText').textContent=n+' out of 5 · '+['','Very poor','Poor','Fair','Good','Very good'][n]}
function uploadForm(required=false){return `<label class="uploadLabel">${ic('camera')} Facility photo ${required?'':'(optional)'}<input type="file" ${required?'required':''} accept="image/jpeg,image/png,image/webp" onchange="prepareImage(this)"></label>
 <small>JPG, PNG or WebP up to 12 MB. Only upload your own pictures of empty facilities. Avoid people, faces and private information.</small>
 <div id="photoPreview"></div>`}
function submitBar(label){return `<p class="publishInfo">New and edited posts await moderation before publication. Use a nickname. Keep personal details private.</p><div id="problem" role="alert"></div><button class="btn yellow submitBtn" type="submit">${label}</button>`}
function attachForm(id,kind){
 photoReady=null;const form=$('#contrib');
 form.onsubmit=async e=>{
  e.preventDefault();const body=new FormData(form),btn=form.querySelector('[type=submit]');btn.disabled=true;
  if(kind==='new'&&!body.get('stars')&&String(body.get('comment')).trim()){$('#problem').textContent='Select stars to include a review.';btn.disabled=false;return}
  body.set('place',id);body.set('action',kind);
  if(photoReady){
   const file=await photoReady;
   if(!file){$('#problem').textContent='Replace or remove the invalid photo.';btn.disabled=false;return}
   body.set('photo',file,'toilet.jpg')
  }
  await sendContribution(body,btn)
 }
}
async function editContribution(id,kind){
 if(!await loginOK(()=>editContribution(id,kind)))return;
 const r=myRatings(id).find(a=>a.mine),isPhoto=kind==='photo';
 expanded(backSpot(id)+'<h2>'+(isPhoto?'Upload photo':r?'Edit review':'Write review')+'</h2><strong>'+safeText(oneSpot(id).name)+'</strong><form id="contrib">'+(isPhoto?'':ratingForm(r))+uploadForm(isPhoto)+submitBar(isPhoto?'Upload photo':'Save review')+'</form>');attachForm(id,kind);
 if(r&&!isPhoto)starMessage(r.stars)
}
function prepareImage(input){
 const file=input.files[0],box=$('#photoPreview');box.innerHTML='';photoReady=null;
 if(!file)return;
 const clear='<button type="button" class="textlink" onclick="clearImage()">Clear selection</button>';
 box.textContent='Preparing photo…';
 photoReady=(async()=>{
  try{
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12582912)throw Error();
   const im=await createImageBitmap(file,{imageOrientation:'from-image'});
   const cv=document.createElement('canvas'),scale=Math.min(1,1440/Math.max(im.width,im.height));cv.width=Math.max(1,Math.round(im.width*scale));cv.height=Math.max(1,Math.round(im.height*scale));
   const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(im,0,0,cv.width,cv.height);im.close();
   const result=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',.82));
   if(!result||result.size>2300000)throw Error();
   if(input.files[0]===file){box.innerHTML=clear;box.prepend(cv)}
   return result
  }catch{if(input.files[0]===file)box.innerHTML='Image processing failed. Try a smaller JPG, PNG or WebP.'+clear;return null}
 })()
}
function clearImage(){$('#contrib input[type=file]').value='';$('#photoPreview').innerHTML='';photoReady=null}
async function sendContribution(body,btn){
 const label=btn.textContent;btn.disabled=true;btn.textContent='Saving…';const problem=$('#problem');problem.textContent='';
 try{
  const r=await fetch('/api/community',{method:'POST',headers:{'X-Ngising':'map'},body});
  const data=await r.json();if(r.status===401){signedIn=false;accountName="";refreshAccount()}if(!r.ok){problem.textContent=localError(data.error)||'Could not save.';return}
  if(btn.isConnected)modal.close();if(atlas){$('#loc').value='';$('#access').value='';selected=data.place;atlas.closePopup()}
  let ok=await loadDirectory();if(!ok){toast('Saved. Reload to see the changes.');return}
  if(atlas&&!data.pending&&data.place&&oneSpot(data.place)&&!modal.open){atlas.setView([oneSpot(data.place).lat,oneSpot(data.place).lng],16);openSpot(data.place)}
  else if(atlas&&!data.place)fitShown();
  toast(data.pending?tr('Menunggu persetujuan. Cek Account saya.','Awaiting approval. See My account.'):'Changes saved.')
 }catch{problem.textContent='Connection lost. Check the list before trying again.'}
 finally{btn.disabled=false;btn.textContent=label}
}
async function newSpot(){
 if(!await loginOK(newSpot))return;
 expanded(`<h2>Add toilet</h2><p>Add a place visitors can use. Check the map first to avoid duplicates.</p>
 <form id="contrib"><label>Site name<input required name="name" minlength="3" maxlength="85" placeholder="Building, park or facility"></label>
 <label>Address & directions<textarea required name="address" minlength="4" maxlength="190" rows="2" placeholder="Street, area and toilet location"></textarea></label>
 <div class="compact"><b>Toilet location</b><button type="button" id="pinHere" class="textlink">${ic('locate-fixed',18)} Use GPS</button></div>
 <small>Tap the map or move the pin to the toilet. Pin coordinates will be shared.</small>
 <div id="picker"></div><small id="pinText">Choose a point before saving.</small>
 <div class="paired"><label>Latitude<input type="number" name="lat" min="-0.45" max="0.42" step="any" required placeholder="-0.034"></label><label>Longitude<input type="number" name="lng" min="109.05" max="109.74" step="any" required placeholder="109.345"></label></div>
 <div class="paired"><label>Fee<select name="fee"><option value="unknown">Unknown</option><option value="gratis">Free</option><option value="berbayar">Paid</option><option value="pelanggan">Customers only</option></select></label>
 <label>Accessible toilet<select name="access"><option value="unknown">Unknown</option><option value="yes">Yes</option><option value="no">No</option></select></label></div>
 <fieldset class="facility"><legend>Available amenities</legend>${['Air','Sabun','Tisu','Semprotan','Duduk','Jongkok'].map(t=>'<label><input type="checkbox" name="facilities" value="'+t+'">'+facility(t)+'</label>').join('')}</fieldset>
 ${uploadForm()}${ratingForm({},true)}${submitBar('Save place')}</form>`);
 attachForm('','new');const f=$('#contrib').elements,pm=picker=mapFor('picker',atlas.getCenter(),Math.max(13,atlas.getZoom()));
 let point=null;
 function setPin(ll,move){
  if(picker!==pm)return;
  const a=L.latLng(ll);
  f.lat.value=a.lat.toFixed(6);f.lng.value=a.lng.toFixed(6);
  if(point)point.setLatLng(a);else point=L.marker(a,{icon:pinIcon('map-pin','coral'),draggable:true}).addTo(pm).on('dragend',()=>setPin(point.getLatLng()));
  if(move)pm.setView(a,17);
  const near=toiletSpots.find(s=>a.distanceTo([s.lat,s.lng])<55);
  $('#pinText').textContent=near?'There is already '+near.name+' within 55 m. Check for duplicates.':'Pin set. Check the position before saving.'
 }
 pm.on('click',e=>setPin(e.latlng));$('#pinHere').onclick=()=>gpsRequest(ll=>setPin(ll,true),$('#pinHere'),$('#pinText'));
 f.lat.onchange=f.lng.onchange=()=>{if(f.lat.value&&f.lng.value&&f.lat.validity.valid&&f.lng.validity.valid)setPin([+f.lat.value,+f.lng.value],true)};
 modal.addEventListener('close',()=>{if(picker===pm)clearPicker()},{once:true});
}
