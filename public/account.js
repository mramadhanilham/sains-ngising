'use strict';
let accountName='',inviteNeeded=false;
function refreshAccount(){
 document.querySelectorAll('[data-account]').forEach(b=>b.textContent=signedIn?'Akun saya':'Masuk / Daftar');
}
async function accountDialog(register=false,afterLogin){
 if(!loaded||dirError){
  if(!await loadDirectory()){toast('Server belum dapat dihubungi. Coba lagi.');return}
 }
 if(signedIn){
  pop('<h2>Akun saya</h2><p>Masuk sebagai <b>'+safeText(accountName)+'</b>.</p><p>Untuk menyunting ulasan atau menghapus foto, buka detail lokasi yang pernah kamu kunjungi.</p>'+accountTools()+myPending()+'<form id="accountForm"><p role="alert" class="accountError"></p><button class="btn">Keluar</button></form>');
 }else{
  const desc=register?'Buat akun untuk menambahkan lokasi, foto, dan ulasan. Simpan nama akun dan kata sandi untuk masuk lagi.':'Masuk untuk menambah lokasi atau mengelola foto dan ulasanmu.';
  pop(`<h2>${register?'Daftar akun':'Masuk'}</h2><p>${desc}</p><form id="accountForm"><label>Nama akun<input name="login" required minlength="3" maxlength="32" autocomplete="username" autocapitalize="none" placeholder="Contoh ilham.pontianak"></label>
  <label>Kata sandi<input type="password" name="password" required minlength="12" maxlength="128" autocomplete="${register?'new-password':'current-password'}" placeholder="Minimal 12 karakter"></label>
  ${register&&inviteNeeded?'<label>Kode pendaftaran<input name="code" type="password" required autocomplete="off"></label>':''}
  <p role="alert" class="accountError"></p><div class="buttons"><button class="btn yellow">${register?'Buat akun':'Masuk'}</button><button type="button" class="textlink" id="toggleAuth">${register?'Sudah punya akun? Masuk':'Belum punya akun? Daftar'}</button></div></form>`);
  $('#toggleAuth').onclick=()=>accountDialog(!register,afterLogin)
 }
 const form=$('#accountForm'),mode=signedIn?'logout':register?'register':'login';
 form.onsubmit=async e=>{
  e.preventDefault();
  const btn=form.querySelector('button'),err=form.querySelector('.accountError');
  btn.disabled=true;err.textContent='';
  try{
   const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json','X-Ngising':'map'},body:JSON.stringify({mode,...Object.fromEntries(new FormData(form))})});
   const data=await r.json();if(!r.ok){err.textContent=localError(data.error);return}
   ratings=[];photos=[];if(!await loadDirectory()){location.reload();return}
   if(mode!=='logout'&&!signedIn){err.textContent='Sesi gagal disimpan. Periksa cookie dan koneksi HTTPS.';return}
   if(!form.isConnected||!modal.open)return;
   modal.close();toast(mode==='logout'?'Kamu sudah keluar.':'Berhasil masuk.');
   if(mode!=='logout'&&afterLogin&&atlas)await afterLogin()
  }catch{err.textContent='Tidak dapat menghubungi server. Coba lagi.'}
  finally{btn.disabled=false}
 }
}
