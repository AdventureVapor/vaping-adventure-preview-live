'use strict';
const base='https://gnnikcsnqhbuvfjowlmo.supabase.co',apiKey="sb_publishable_PNp_q4S1GXi-MIGjq_fHKw_Rno_QhJl";
const $=id=>document.getElementById(id);
let cloudSession=null,cloudKey=null,cloudEnvelope=null,cloudSalt=null,cloudPassword='',adapter=null,records=null,busy=false;
const diaryQA=false;
const codec=window.MVACloudMigrationCodec;
function canonicalCloudValue(value){if(Array.isArray(value))return value.map(canonicalCloudValue);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonicalCloudValue(value[k])]));return value}
function cloudSnapshotsEqual(a,b){return JSON.stringify(canonicalCloudValue(a))===JSON.stringify(canonicalCloudValue(b))}
function b64(bytes){const a=new Uint8Array(bytes);let binary="";const chunk=0x8000;for(let i=0;i<a.length;i+=chunk)binary+=String.fromCharCode(...a.subarray(i,i+chunk));return btoa(binary)}
function unb64(value,label="Base64"){const invalid=()=>Error("Verschlüsselte Cloud-Daten enthalten ein ungültiges Base64-Feld ("+label+").");if(typeof value!=="string"||!value.length)throw invalid();const normalized=value.replace(/-/g,"+").replace(/_/g,"/").replace(/\\s/g,"");if(!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized))throw invalid();const unpadded=normalized.replace(/=+$/,"");if(unpadded.length%4===1)throw invalid();const padded=unpadded+"=".repeat((4-unpadded.length%4)%4);return Uint8Array.from(atob(padded),c=>c.charCodeAt(0))}
async function deriveCloudKey(password,salt){let material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function aesWrap(key,bytes){let iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);return {iv:b64(iv),ciphertext:b64(cipher)}}
async function aesUnwrap(key,box,label='AES-Wrap'){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(box.iv,label+'.iv')},key,unb64(box.ciphertext,label+'.ciphertext')))}
async function encryptCloud(data){if(!cloudKey)throw Error('Verschlüsselungsschlüssel fehlt');let iv=crypto.getRandomValues(new Uint8Array(12)),bytes=new TextEncoder().encode(JSON.stringify(data)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},cloudKey,bytes);return cloudEnvelope?{v:2,envelope:cloudEnvelope,iv:b64(iv),ciphertext:b64(cipher)}:{v:1,salt:b64(cloudSalt),iv:b64(iv),ciphertext:b64(cipher)}}
async function decryptCloud(box,context='Cloud'){
 if(box?.v===2&&box.envelope?.v===1){
  const storedWrap=cloudSession?.previewRuntime&&cloudSession.previewPasswordWrap;
  const env=storedWrap?{...box.envelope,password:storedWrap}:box.envelope;
  if(diaryQA&&cloudKey&&cloudEnvelope&&cloudSnapshotsEqual(cloudEnvelope.password,env.password))cloudEnvelope=env;
  const cachedEnvelopeMatches=!!cloudKey&&!!cloudEnvelope&&cloudSnapshotsEqual(cloudEnvelope,env);
  if(!cachedEnvelopeMatches){
   const salt=unb64(env.password.salt,context+'.envelope.password.salt');
   const kek=await deriveCloudKey(cloudPassword,salt);
   const raw=await aesUnwrap(kek,env.password,context+'.envelope.password');
   cloudKey=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
   cloudEnvelope=env;
  }
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(box.iv,context+'.iv')},cloudKey,unb64(box.ciphertext,context+'.ciphertext'));
  return JSON.parse(new TextDecoder().decode(plain));
 }
 if(box?.v!==1)throw Error('Unbekanntes Cloud-Backup-Format');
 const cachedLegacyKeyMatches=!!cloudKey&&!!cloudSalt&&b64(cloudSalt)===box.salt;
 if(!cachedLegacyKeyMatches){
  cloudSalt=unb64(box.salt,context+'.salt');
  cloudKey=await deriveCloudKey(cloudPassword,cloudSalt);
 }
 cloudEnvelope=null;
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(box.iv)},cloudKey,unb64(box.ciphertext));
 return JSON.parse(new TextDecoder().decode(plain));
}

async function request(path,options={}){
 const headers={apikey:apiKey,'Content-Type':'application/json',...(cloudSession?.token?{Authorization:'Bearer '+cloudSession.token}:{}),...(options.headers||{})};
 const response=await fetch(base+path,{...options,headers,cache:'no-store',signal:AbortSignal.timeout(25000)});
 const result=await response.json().catch(()=>null);
 if(!response.ok)throw Error(result?.message||result?.error_description||result?.msg||('HTTP '+response.status));
 return result;
}
async function authenticate(email,password){
 const d=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});
 if(!d.user?.email_confirmed_at||d.user?.is_anonymous||d.user?.app_metadata?.mva_community_staging!==true||d.user?.app_metadata?.mva_new_account_test!==true)throw Error('Nur bestätigte, eingeladene Testkonten sind zulässig.');
 return {userId:d.user.id,email:d.user.email,token:d.access_token,previewRuntime:d.user.app_metadata.mva_preview_runtime===true,legacyWritesBlocked:d.user.app_metadata.mva_legacy_writes_blocked===true};
}
async function cloudRead(){const rows=await request('/rest/v1/mva_saves?select=payload&user_id=eq.'+encodeURIComponent(cloudSession.userId)+'&limit=1');return rows?.[0]?.payload||null}
function makeAdapter(){return window.MVAEncryptedData.create({request,userId:cloudSession.userId,key:cloudKey})}
function state(text){$('status').textContent=text}
const version='2026-12-27-v1';
function hideResult(){
 cloudKey=null;cloudEnvelope=null;cloudSalt=null;adapter=null;records=null;
 $('rows').replaceChildren();$('results').hidden=true;$('probe').hidden=true;
}
function clearSecrets(){
 hideResult();cloudSession=null;cloudPassword='';$('password').value='';
 $('decision').hidden=true;$('accept').checked=false;$('grant').disabled=true;$('withdraw').hidden=true;$('logout').hidden=true;
}
function lock(on){
 busy=on;for(const id of ['submit','decline','probe','withdraw','logout'])$(id).disabled=on;
 $('grant').disabled=on||!$('accept').checked;
}
async function consent(action){
 const r=await request('/rest/v1/rpc/mva_cloud_consent',{method:'POST',body:JSON.stringify({p_action:action,p_version:version})});
 if(!r||r.version!==version||typeof r.allowed!=='boolean'||!['missing','granted','withdrawn'].includes(r.status))throw Error('Einwilligungsnachweis nicht bestätigt.');
 return r;
}
function allowed(r){return r.allowed===true&&r.status==='granted'&&r.recordedVersion===version&&Number.isFinite(Date.parse(r.acceptedAt))&&!r.withdrawnAt}
async function openExisting(){
 const box=await cloudRead();
 if(!box||!cloudSession.previewRuntime||!cloudSession.legacyWritesBlocked)throw Error('Kein vollständig eingerichtetes Testkonto. Keine Initialisierung oder Datenänderung.');
 await decryptCloud(box);cloudPassword='';adapter=makeAdapter();records=await adapter.readAll();
 if(codec.types.some(t=>!records[t]?.exists))throw Error('Nicht alle sieben Gruppen sind lesbar.');
 const snapshot=codec.join(records);$('rows').replaceChildren();
 for(const t of codec.types){const row=document.createElement('tr');for(const text of [t,String(records[t].revision)]){const td=document.createElement('td');td.textContent=text;row.append(td)}$('rows').append(row)}
 $('results').hidden=false;$('probe').hidden=false;$('decision').hidden=true;$('withdraw').hidden=false;$('logout').hidden=false;
 state('Einwilligung bestätigt: 7/7 Gruppen entschlüsselt; '+snapshot.entries.length+' Testeinträge · '+snapshot.photos.length+' Testfotos.');
}
async function signOut(){try{if(cloudSession)await request('/auth/v1/logout?scope=local',{method:'POST'})}catch{}finally{clearSecrets()}}
$('accept').addEventListener('change',()=>{$('grant').disabled=busy||!$('accept').checked});
$('login').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;const password=$('password').value,email=$('email').value.trim().toLowerCase();
 lock(true);try{await signOut();cloudSession=await authenticate(email,password);cloudPassword=password;
  const r=await consent('status');
  if(allowed(r))await openExisting();
  else{$('decision').hidden=false;$('logout').hidden=false;state('Keine bestätigte Einwilligung. Es wurden noch keine Cloud-Daten gelesen.');}
 }catch(err){await signOut();state('Sicherheitsstopp: '+err.message)}finally{$('password').value='';lock(false)}
});
$('grant').onclick=async()=>{
 if(busy||!cloudSession||!$('accept').checked)return;
 lock(true);try{const granted=await consent('grant'),saved=await consent('status');if(!allowed(granted)||!allowed(saved)||granted.acceptedAt!==saved.acceptedAt)throw Error('Einwilligung nicht bestätigt.');await openExisting();}
 catch(err){await signOut();state('Sicherheitsstopp: '+err.message)}finally{lock(false)}
};
$('decline').onclick=async()=>{if(busy)return;lock(true);await signOut();state('Keine Einwilligung erteilt. Abgemeldet.');lock(false)};
$('logout').onclick=async()=>{if(busy)return;lock(true);await signOut();state('Abgemeldet. Bitte erneut anmelden.');lock(false)};
$('probe').onclick=async()=>{
 if(busy||!cloudSession||!adapter)return;
 lock(true);try{
 const before=await consent('status');
 const rows=await request('/rest/v1/mva_saves?select=user_id'),groups=await request('/rest/v1/mva_data?select=data_type,revision');
 const after=await consent('status');
 if(!Array.isArray(rows)||!Array.isArray(groups))throw Error('Unerwartete Antwort bei der Zugriffsprüfung.');
 if(!allowed(before)||!allowed(after)){
  if(allowed(after)||rows.length||groups.length)throw Error('Zugriffssperre nicht eindeutig bestätigt. Test wiederholen.');
  await signOut();state('Geräteübergreifende Zugriffssperre bestätigt: bisherige Sitzung, 0 Cloud-Spielstände und 0 Datengruppen lesbar. Keine Testdaten gelöscht. Bitte erneut anmelden.');
  return;
 }
 if(rows.length!==1||groups.length!==codec.types.length||codec.types.some(t=>groups.filter(g=>g.data_type===t).length!==1))throw Error('Nicht alle sieben Gruppen sind lesbar.');
 state('Cloud-Zugriff mit bisheriger Sitzung bestätigt: 7/7 Gruppen erreichbar. Nur lesend geprüft.');
 }catch(err){await signOut();state('Sicherheitsstopp: '+err.message)}finally{lock(false)}
};
$('withdraw').onclick=async()=>{
 if(busy||!cloudSession||!confirm('Einwilligung für dieses Testkonto widerrufen? Vorhandene Testdaten bleiben gespeichert.'))return;
 lock(true);try{
 const r=await consent('withdraw'),saved=await consent('status');
 hideResult();
 if(r.status!=='withdrawn'||saved.status!=='withdrawn'||r.allowed!==false||saved.allowed!==false||!Number.isFinite(Date.parse(saved.withdrawnAt))||r.withdrawnAt!==saved.withdrawnAt)throw Error('Widerruf nicht bestätigt.');
 const rows=await request('/rest/v1/mva_saves?select=user_id'),groups=await request('/rest/v1/mva_data?select=data_type,revision');
 if(!Array.isArray(rows)||!Array.isArray(groups)||rows.length||groups.length)throw Error('Zugriffssperre nicht bestätigt.');
 await signOut();state('Widerruf bestätigt: Zugriff auf die Cloud und alle Gruppen gesperrt. Keine Testdaten gelöscht. Bitte erneut anmelden.');
 }catch(err){await signOut();state('Sicherheitsstopp: '+err.message)}finally{lock(false)}
};
clearSecrets();
