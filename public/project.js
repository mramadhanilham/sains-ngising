'use strict';
const en=document.documentElement.lang==='en',tr=(id,eng)=>en?eng:id;
const projectTitles={tentang:tr('Tentang proyek','About the project'),sanitasi:tr('Data sanitasi','Sanitation data'),survei:tr('Survei','Survey'),mitra:tr('Kemitraan','Partnerships'),privasi:tr('Privasi','Privacy'),admin:'Admin'};
let checks=[],pending=[];
const verified=id=>checkIndex.get(id)?.checked;
const facility=n=>en?({Air:'Water',Tisu:'Tissue',Sabun:'Soap',Duduk:'Seated',Jongkok:'Squat',Semprotan:'Bidet spray'})[n]||n:n;
function langSwitch(){
 const url=new URL(location.href);url.searchParams.set('lang',en?'id':'en');
 return '<a class="round lang" href="'+safeText(url.href)+'" hreflang="'+tr('en','id')+'" aria-label="'+tr('Switch to English','Ganti ke bahasa Indonesia')+'">'+tr('EN','ID')+'</a>';
}
function projectNav(foot=false){
 return Object.entries(projectTitles).filter(([id])=>foot||!['tentang','admin','privasi'].includes(id)).map(([id,title])=>'<a class="'+(foot?'':'mobileProject')+'" href="#'+id+'">'+title+'</a>').join('');
}
function participate(){
 return `<aside class="wrap callout"><div>${spots[3]}<div><h3>${tr('Punya cerita dari WC umum?','A public toilet story to share?')}</h3><p>${tr('Bantu pilih informasi yang paling berguna di peta.','Help us decide what belongs on the map.')}</p></div></div><div class="buttons"><a class="btn yellow" href="#survei">${tr('Isi survei','Take survey')}</a><a class="textlink" href="#sanitasi">${projectTitles.sanitasi} →</a></div></aside>`;
}
function badgeInfo(p,full=false){
 const c=checkIndex.get(p.id),ok=c?.checked;
 const stamp=Math.max(c?.updated||0,p.created||0);
 return `<span class="badgeline"><span class="verify ${ok?'checked':''}">${ok?tr('✓ Terverifikasi','✓ Verified'):tr('Belum diverifikasi','Unverified')}</span><small>${tr('Diperbarui','Updated')} · ${stamp?dateFor(stamp):tr('Tanggal tidak tersedia','Date unavailable')}</small></span>`+(full&&ok?'<p class="clarify">'+tr('Keberadaan toilet dikonfirmasi admin pada ','Admin confirmed a toilet at this site on ')+dateFor(ok)+tr('. Kondisi bisa berubah.','. Conditions may change.')+'</p>':'');
}
const itemNames={toilets:tr('Lokasi','Place'),photos:tr('Foto','Photo'),ratings:tr('Ulasan','Review')};
function myPending(){
 return pending.length?`<h3>${tr('Menunggu moderasi','Awaiting review')}</h3>`+pending.map((r,i)=>`<div class="pendingLine">${itemNames[r.table]} · ${safeText(r.name||oneSpot(r.place)?.name||pending.find(p=>p.place===r.place&&p.name)?.name)} <button type="button" class="erase" onclick="withdraw(${i},this)">${tr('Tarik','Withdraw')}</button></div>`).join(''):'';
}
async function withdraw(i,b){
 if(!confirm(tr('Tarik kiriman ini? Menarik lokasi juga menghapus foto dan ulasannya.','Withdraw this contribution? Withdrawing a place removes its photos and reviews too.')))return;
 const {table,ref}=pending[i];b.disabled=true;
 try{
  const f=new FormData();Object.entries({action:'withdraw',table,ref}).forEach(([k,v])=>f.set(k,v));
  const r=await fetch('/api/community',{method:'POST',headers:{'X-Ngising':'map'},body:f});
  if(!r.ok)throw Error();await loadDirectory();accountDialog();
 }catch{toast(tr('Gagal. Muat ulang data.','Failed. Reload the page.'))}finally{b.disabled=false}
}
function project(id){
 const tabs='<div class="chips projTabs">'+Object.entries(projectTitles).filter(([k])=>k!=='admin').map(([k,v])=>'<a class="chip '+(k===id?'on':'')+'" href="#'+k+'">'+v+'</a>').join('')+'</div>';
 main.innerHTML=page(projectTitles[id])+tabs+'<div id="projBody"></div></section>';
 if(id==='admin')return adminLogin();
 const box=$('#projBody');
 if(id==='tentang'){
 box.innerHTML=`<section class="aboutHero panel"><div><div class="eyebrow">${ic('map-pin',16)} Pontianak & Kubu Raya</div>
 <h2>${tr('Toiletnya di mana, ya?','Where’s the nearest toilet?')}</h2><p>${tr('Titik di peta saja belum menjawabnya. Apakah air tersedia? Harus bayar? Bisakah pengguna kursi roda masuk? Bersama warga, kami ingin membuat informasi ini lebih mudah ditemukan.','A map pin only tells part of the story. Is there water? Is there a fee? Can a wheelchair user get in? We work with local knowledge to make these answers easier to find.')}</p>
 <div class="buttons"><a class="btn yellow" href="#toilet">${tr('Buka peta','Explore the map')}</a><a class="btn" href="#mitra">${tr('Jadi mitra','Partner with us')}</a></div></div><img src="/mascot.webp" alt=""></section>
 <div class="projectGrid">${[
 [tr('Siapa di baliknya?','Who started it?'),tr('M. Ilham Ramadani, lulusan S2 Kimia, memulai sains.ngis.ing sebagai proyek pribadi yang mempertemukan sains populer dan pemetaan toilet berbasis partisipasi warga.','M. Ilham Ramadani, a chemistry master’s graduate, started sains.ngis.ing as an independent project bringing together popular science and community toilet mapping.')],
 [tr('Dari mana datanya?','Where does the data come from?'),tr('Lokasi awal berasal dari Sisparnas. Warga dapat menambah tempat, foto dan ulasan. Admin memeriksa kiriman sebelum terbit. Verifikasi keberadaan toilet dilakukan terpisah.','The first sites come from Sisparnas. Residents can add locations, photos and reviews. Admins moderate submissions before publication and verify toilet availability separately.')],
 [tr('Apa yang sudah tercatat?','What have we recorded?'),tr('Lihat jumlah lokasi dan penilaian yang telah dipublikasikan di ','See published sites and ratings in ')+link(projectTitles.sanitasi,'#sanitasi')+tr('. Perhitungan air dan emisi di halaman riset adalah simulasi.','. Water and emissions figures on the research page are simulations.')],
 [tr('Langkah berikutnya','What’s next?'),tr('Kami ingin menguji peta bersama pengunjung dan pengelola, mengecek fasilitas di lapangan, lalu merancang cara menindaklanjuti masalah. Ikut ','We plan to test the map with visitors and operators, check facilities on site and design a follow-up process. Take the ')+link(projectTitles.survei,'#survei')+'.']
 ].map(([title,text])=>'<div class="panel"><h3>'+title+'</h3><p>'+text+'</p></div>').join('')}</div>`;
 }else if(id==='privasi')box.innerHTML=privacy();
 else if(id==='sanitasi'){box.innerHTML='<div id="metrics" aria-live="polite"></div>';renderNumbers();if(loaded)loadDirectory()}
 else box.innerHTML=formMarkup(id==='mitra'?'partner':'survey');
}
function renderNumbers(){
 const el=$('#metrics');if(!el)return;
 if(dirError){el.innerHTML='<button class="btn" onclick="loadDirectory()">'+tr('Coba lagi','Retry')+'</button>';return}
 if(!loaded){el.textContent=tr('Memuat data…','Loading…');return}
 const n=toiletSpots.length,v=toiletSpots.filter(t=>verified(t.id)).length;
 const avg=totalReviews()?num(totalPoints()/totalReviews(),2)+'/5':'—';
 const measures=[[tr('Lokasi','Sites'),n],[tr('Terverifikasi','Verified'),v],[tr('Ulasan','Reviews'),totalReviews()],[tr('Rata-rata','Mean rating'),avg]];
 const bars=rows=>rows.map(([name,x,total])=>`<div class="metric"><span>${name}</span><b>${x} / ${total}</b><progress aria-label="${name}" max="${total||1}" value="${x}"></progress></div>`).join('');
 const count=fn=>toiletSpots.filter(fn).length;
 el.innerHTML=`<div class="sectionhead"><h2>${tr('Direktori publik','Public directory')}</h2><button class="textlink" onclick="loadDirectory()">${ic('rotate-ccw',17)} ${tr('Segarkan','Refresh')}</button></div>
 <div class="metrics">${measures.map(([label,x],i)=>`<div class="stat">${spots[i]}<div><span>${label}</span><strong>${x}</strong></div></div>`).join('')}</div>
 <div class="projectGrid"><div class="panel"><h3>${tr('Informasi lokasi','Site information')}</h3>
 ${bars([[tr('Dari komunitas','Community sites'),n-seed.length,n],[tr('Gratis','Free of charge'),count(t=>t.fee==='gratis'),n],[tr('Akses disabilitas tercatat','Accessible toilet listed'),count(t=>t.access==='yes'),n],[tr('Memiliki foto','With photos'),count(t=>gallerySize(t.id)),n]])}
 </div><div class="panel"><h3>${tr('Sebaran penilaian','Rating distribution')}</h3>
 ${totalReviews()?bars([5,4,3,2,1].map(s=>[s+' ★',starCounts[s],totalReviews()])):'<p>'+tr('Belum ada ulasan publik. Bagikan pengalaman pertamamu di peta.','No published reviews yet. Share your first review on the map.')+'</p>'}
 <a class="btn yellow" href="#toilet">${tr('Lihat lokasi','Browse sites')}</a></div></div>
 <div class="note">${ic('info',18)}<span>${tr('Dihitung dari direktori saat dimuat. Satu lokasi dapat memiliki beberapa bilik. Data fasilitas yang kosong tidak dihitung sebagai tersedia. Rata-rata menggunakan semua ulasan publik, tanpa skor pribadi.','Calculated from the directory at load time. A site may include multiple stalls. Unknown amenities do not count as available. The mean includes all public ratings and excludes private scores.')}</span></div>
 <div class="buttons"><a class="textlink" href="#data">${tr('Lihat simulasi & metode','See simulations & methods')} →</a><a class="textlink" href="#mitra">${projectTitles.mitra} →</a></div>`;
}
const yn={yes:tr('Ya','Yes'),no:tr('Tidak','No'),maybe:tr('Mungkin','Maybe')};
const questions={
 frequency:[tr('Dalam sebulan, seberapa sering kamu mencari toilet umum?','How often do you look for a public toilet each month?'),{often:tr('Setiap minggu','Weekly'),sometimes:tr('Beberapa kali','A few times'),rare:tr('Sekali','Once'),never:tr('Tidak pernah','Never')}],
 barrier:[tr('Kendala terbesar saat terakhir mencari toilet?','What was the biggest issue last time?'),{location:tr('Sulit menemukan lokasi','Finding it'),access:tr('Akses fisik','Physical access'),clean:tr('Kebersihan','Cleanliness'),cost:tr('Biaya','Cost'),hours:tr('Tutup','Closed'),none:tr('Tidak ada','None'),other:tr('Lainnya','Other')}],
 priority:[tr('Informasi terpenting di peta?','What matters most on the map?'),{route:tr('Rute masuk','Directions'),status:tr('Kondisi terkini','Current condition'),access:tr('Akses disabilitas','Accessibility'),fee:tr('Tarif','Fee'),photos:tr('Foto','Photos')}],
 helpful:[tr('Apakah peta kami membantu?','Was our map helpful?'),{...yn,untested:tr('Belum mencoba','Not tried yet')}],
 note:[tr('Catatan','Notes'),'area',600],
 institution:[tr('Institusi','Organisation'),'text',120],name:[tr('Nama kontak','Contact name'),'text',80],role:[tr('Jabatan','Role'),'text',80],email:[tr('Email kerja','Work email'),'email',160],
 facility:[tr('Jenis fasilitas','Facility type'),'text',100],count:[tr('Jumlah toilet','Number of toilets'),'number',6],
 need:[tr('Masalah apa yang ingin diatasi?','What problem would you like to solve?'),'area',800],
 pilot:[tr('Berminat uji coba?','Interested in a pilot?'),yn],paid:[tr('Bersedia mempertimbangkan layanan berbayar?','Would you consider a paid service?'),yn],
 issue:[tr('Jenis laporan','Report type'),{privacy:tr('Privasi','Privacy'),location:tr('Lokasi keliru','Wrong location'),photo:tr('Foto','Photo'),review:tr('Ulasan','Review'),other:tr('Lainnya','Other')}],
 place:[tr('Lokasi','Place'),'text',40]
};
const forms={
 survey:[tr('Dua menit untuk peta yang lebih berguna','Two minutes for a better map'),tr('Bantu kami memahami pengalamanmu. Survei ini tidak meminta nama atau email. Hindari data pribadi di catatan.','Tell us about your experience. No name or email required. Leave personal details out of your notes.'),['frequency','barrier','priority','helpful','note'],tr('Saya setuju jawaban dipakai untuk evaluasi proyek.','I agree to the use of my answers for project evaluation.')],
 partner:[tr('Uji coba bersama kami','Join a pilot'),tr('Kelola toilet di taman, pusat belanja atau tempat wisata? Ceritakan kendalanya. Formulir ini tidak mengikat dan tidak memungut biaya.','Do you manage toilets in a park, shopping centre or visitor attraction? Tell us what you need. There is no fee or commitment.'),['institution','facility','count','name','role','email','need','pilot','paid'],tr('Saya setuju data ini disimpan agar tim dapat menghubungi saya tentang kemitraan.','I agree to storage of these details so the team can contact me about a partnership.')],
 report:[tr('Laporkan ke moderator','Notify a moderator'),tr('Sebutkan konten yang perlu dicek. Hindari menuliskan data pribadi.','Identify the content to check. Leave out personal details.'),['issue','note'],tr('Saya setuju laporan ini diperiksa moderator.','I agree to moderator review.')]
};
function formMarkup(kind,id=''){
 const [title,intro,fields,consent]=forms[kind];
 return `<div class="projectForm ${kind==='report'?'short':''}"><div class="formIntro"><h2>${title}</h2><p>${intro}</p>${id?'<b>'+safeText(oneSpot(id)?.name)+'</b>':spots[kind==='partner'?2:3]}</div>
 <form class="answer panel" onsubmit="submitAnswer(event,'${kind}')">${id?'<input type="hidden" name="place" value="'+safeText(id)+'">':''}
 ${fields.map(k=>{
 const [label,type,len]=questions[k],optional=k==='note'&&kind==='survey',attr='name="'+k+'" '+(optional?'':'required');
 return '<label>'+label+(optional?tr(' (opsional)',' (optional)'):'')+(typeof type==='object'?'<select '+attr+'><option value="">'+tr('Pilih','Choose')+'</option>'+Object.entries(type).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select>':type==='area'?'<textarea rows="3" maxlength="'+len+'" '+attr+'></textarea>':'<input type="'+type+'" '+attr+' maxlength="'+len+'" '+(type==='number'?'min="0" max="999999"':'')+'>')+'</label>';
 }).join('')}
 <label class="agree"><input type="checkbox" required name="consent" value="yes"><span>${consent} <a href="#privasi" target="_blank" rel="noopener">${projectTitles.privasi} ↗</a></span></label>
 <p role="alert"></p><button class="btn yellow">${tr('Kirim','Submit')} →</button></form></div>`;
}
function reportIssue(id){expanded(formMarkup('report',id))}
async function submitAnswer(e,kind){
 e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;
 try{
  const res=await fetch('/api/inbox',{method:'POST',headers:{'Content-Type':'application/json','X-Ngising':'map'},body:JSON.stringify({kind,...Object.fromEntries(new FormData(f))})});
  const data=await res.json();
  if(!res.ok){f.querySelector('[role=alert]').textContent=localError(data.error);return}
  f.closest('.projectForm').innerHTML='<section class="panel received" tabindex="-1"><h2>'+tr('Terima kasih!','Thank you!')+'</h2><p>'+tr('Kiriman diterima dan hanya dapat dibaca oleh admin.','Your submission was received. Only admins can read it.')+'</p><a onclick="modal.close()" class="btn yellow" href="#toilet">'+tr('Buka peta','Explore map')+'</a></section>';
  $('.received')?.focus();
 }catch{f.querySelector('[role=alert]').textContent=tr('Periksa koneksi dan coba lagi.','Check your connection and try again.')}finally{b.disabled=false}
}
function privacy(){
 const rows=[
 [tr('Yang terlihat publik','Public information'),tr('Titik dan alamat fasilitas, foto, nama tampilan, bintang dan isi ulasan tampil setelah disetujui. Jangan unggah orang atau aktivitas pribadi. Gunakan nama samaran. Foto dikonversi ke JPEG melalui kanvas di browser.','Facility coordinates and address, photos, display names, stars and comments appear after approval. Never upload images of people or private activities. Use a nickname. The browser converts photos to JPEG via canvas.')],
 [tr('Yang tersimpan di server','Stored on the server'),tr('Akun dan sesi dipakai untuk mengelola kiriman. Admin membaca masukan survei, laporan dan kontak kemitraan untuk evaluasi, moderasi dan tindak lanjut. Isian tetap tersimpan sampai admin menghapusnya.','Accounts and sessions let you manage contributions. Admins read surveys, reports and partnership contacts for evaluation, moderation and follow-up. Responses are stored until an admin deletes them.')],
 [tr('Di perangkatmu','On your device'),tr('Bookmark, skor pribadi dan pengaturan simulasi disimpan di browser. GPS dipakai atas izin untuk mencari titik sekitar. Lokasi yang kamu kirim sebagai titik toilet akan menjadi publik. OpenStreetMap menyediakan peta dan Google Maps membuka rute. Penyedia peta dapat menerima alamat IP dan area yang dimuat.','Bookmarks, personal scores and simulation settings stay in your browser. Nearby search uses GPS with permission. A point you submit as a toilet will become public. OpenStreetMap serves maps and Google Maps opens directions. Map services may receive your IP address and the area viewed.')],
 [tr('Kendalikan kiriman','Manage submissions'),tr('Tarik kiriman tertunda lewat Akun saya. Hapus foto dan ulasan sendiri dari detail lokasi. Untuk konten sensitif atau keliru gunakan tombol laporkan di detail lokasi.','Withdraw pending submissions in My account. Remove your own photos and reviews in site details. Use the report button there for sensitive or inaccurate content.')]];
 return '<div class="prose">'+rows.map(([h,p])=>'<h3>'+h+'</h3><p>'+p+'</p>').join('')+'</div>';
}
function localError(msg){
 if(en&&msg==='Gunakan kata sandi baru 12–128 karakter.')return 'Choose a different password of 12–128 characters.';
 if(en&&msg==='Server sibuk. Coba lagi nanti.')return 'Server busy. Please try again shortly.';
 return en?(window.errorsEN?.[msg]||'Check your details and try again.'):msg}
