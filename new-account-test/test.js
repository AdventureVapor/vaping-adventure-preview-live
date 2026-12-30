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
async function createCloudEnvelope(password){let raw=crypto.getRandomValues(new Uint8Array(32)),dek=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);let ps=crypto.getRandomValues(new Uint8Array(16)),pk=await deriveCloudKey(password,ps),pw=await aesWrap(pk,raw);let recovery=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');let rs=crypto.getRandomValues(new Uint8Array(16)),rk=await deriveCloudKey(recovery,rs),rw=await aesWrap(rk,raw);cloudKey=dek;cloudEnvelope={v:1,password:{salt:b64(ps),...pw},recovery:{salt:b64(rs),...rw}};return recovery}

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
function clearSecrets(){cloudSession=null;cloudKey=null;cloudEnvelope=null;cloudSalt=null;cloudPassword='';adapter=null;records=null;$('recovery').textContent='';$('recoveryPanel').hidden=true;$('results').hidden=true; $('password').value='';}
async function refresh(){records=await adapter.readAll();if(codec.types.some(t=>!records[t]?.exists))throw Error('Nicht alle sieben Datengruppen vorhanden.');const snapshot=codec.join(records);$('rows').replaceChildren();for(const t of codec.types){const tr=document.createElement('tr');for(const text of [t,String(records[t].revision)]){const td=document.createElement('td');td.textContent=text;tr.append(td)}$('rows').append(tr)}$('results').hidden=false;return snapshot}
function lock(on){busy=on;for(const id of ['submit','sample','logout'])$(id).disabled=on}
$('login').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;lock(true);const email=$('email').value.trim().toLowerCase(),password=$('password').value;clearSecrets();state('Verbindung zur Testdatenbank …');
 try{
  cloudSession=await authenticate(email,password);cloudPassword=password;
  const box=await cloudRead();
  if(box){
   if(!cloudSession.previewRuntime||!cloudSession.legacyWritesBlocked)throw Error('Dieses Konto besitzt bereits einen alten Spielstand. Keine Änderung durchgeführt.');
   await decryptCloud(box);adapter=makeAdapter();const snapshot=await refresh();
   state('Wiederanmeldung erfolgreich: alle 7 Gruppen entschlüsselt; '+snapshot.entries.length+' Testeinträge · '+snapshot.photos.length+' Testfotos.');
  }else{
   if(cloudSession.previewRuntime||cloudSession.legacyWritesBlocked)throw Error('Unvollständiger Kontostatus; keine Einrichtung.');
   const userId=cloudSession.userId,initial=codec.join(codec.split({entries:[],devices:[],strains:[],photos:[],game:{xp:0,coins:0,quests:[],courses:{}}}));
   const recovery=await createCloudEnvelope(password),encrypted=await encryptCloud(initial);
   let rpcError=null;try{await makeAdapter().initializeStorage(encrypted,initial)}catch(err){rpcError=err}
   const confirmed=await cloudRead();if(!confirmed||!cloudSnapshotsEqual(confirmed,encrypted))throw rpcError||Error('Einrichtung nicht bestätigt.');
   const next=await authenticate(email,password);if(next.userId!==userId||!next.previewRuntime||!next.legacyWritesBlocked)throw Error('Speichermodus nicht bestätigt.');
   cloudSession=next;adapter=makeAdapter();const snapshot=await refresh();
   if(!cloudSnapshotsEqual(snapshot,initial))throw Error('Neue Gruppen stimmen nicht überein.');
   $('recovery').textContent=recovery;$('recoveryPanel').hidden=false;
   state('Erfolgreich: 7/7 verschlüsselte Datengruppen mit Revision 1 angelegt und erneut entschlüsselt. Der alte Speicher ist schreibgeschützt.');
  }
 }catch(err){clearSecrets();state('Sicherheitsstopp: '+err.message)}finally{cloudPassword='';$('password').value='';lock(false)}
});
$('sample').addEventListener('click',async ()=>{
 if(busy||!adapter||!records)return;lock(true);
 try{
  const c=document.createElement('canvas');c.width=64;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#336956';ctx.fillRect(0,0,64,64);ctx.fillStyle='#fff';ctx.fillText('MVA',18,35);
  const marker='mva-test-'+crypto.randomUUID();
  await adapter.writeBatch([{type:'entries',expectedRevision:records.entries.revision,value:[...records.entries.data,{id:marker,date:new Date().toISOString().slice(0,10),note:'Künstlicher Speichertest – kein persönlicher Eintrag'}]},{type:'photos',expectedRevision:records.photos.revision,value:[...records.photos.data,{id:marker,name:'Künstliches Testfoto',src:c.toDataURL('image/png')}]}]);
  const snapshot=await refresh();if(!snapshot.entries.some(e=>e.id===marker)||!snapshot.photos.some(p=>p.id===marker))throw Error('Testdaten nicht bestätigt.');
  state('Testeintrag und Testfoto gespeichert und entschlüsselt. Jetzt bitte abmelden und erneut anmelden.');
 }catch(err){state('Speicherung nicht bestätigt: '+err.message)}finally{lock(false)}
});
$('logout').addEventListener('click',async ()=>{if(busy)return;lock(true);try{await request('/auth/v1/logout',{method:'POST'});}catch{}finally{clearSecrets();state('Abgemeldet. Bitte erneut anmelden und die Testdaten prüfen.');lock(false)}});
