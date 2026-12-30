'use strict';
let accountName='',inviteNeeded=false;
function refreshAccount(){
 document.querySelectorAll('[data-account]').forEach(b=>b.textContent=signedIn?'My account':'Sign in / Join');
}
async function accountDialog(register=false,afterLogin){
 if(!loaded||dirError){
  if(!await loadDirectory()){toast('Server unavailable. Try again.');return}
 }
 if(signedIn){
  pop('<h2>My account</h2><p>Signed in as <b>'+safeText(accountName)+'</b>.</p><p>Open site details to edit your reviews or remove photos.</p>'+accountTools()+myPending()+'<form id="accountForm"><p role="alert" class="accountError"></p><button class="btn">Sign out</button></form>');
 }else{
  const desc=register?'Create an account to add places, photos and reviews. Keep your username and password for your next visit.':'Sign in to add sites or manage your photos and reviews.';
  pop(`<h2>${register?'Join':'Sign in'}</h2><p>${desc}</p><form id="accountForm"><label>Username<input name="login" required minlength="3" maxlength="32" autocomplete="username" autocapitalize="none" placeholder="Example ilham.pontianak"></label>
  <label>Password<input type="password" name="password" required minlength="12" maxlength="128" autocomplete="${register?'new-password':'current-password'}" placeholder="At least 12 characters"></label>
  ${register&&inviteNeeded?'<label>Invitation code<input name="code" type="password" required autocomplete="off"></label>':''}
  <p role="alert" class="accountError"></p><div class="buttons"><button class="btn yellow">${register?'Create account':'Sign in'}</button><button type="button" class="textlink" id="toggleAuth">${register?'Already registered? Sign in':'New here? Create an account'}</button></div></form>`);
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
   if(mode!=='logout'&&!signedIn){err.textContent='Session unavailable. Check your cookies and HTTPS connection.';return}
   if(!form.isConnected||!modal.open)return;
   modal.close();toast(mode==='logout'?'Signed out.':'Signed in.');
   if(mode!=='logout'&&afterLogin&&atlas)await afterLogin()
  }catch{err.textContent='Server unavailable. Try again.'}
  finally{btn.disabled=false}
 }
}
