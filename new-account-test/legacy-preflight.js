'use strict';
(()=>{
 const base='https://gnnikcsnqhbuvfjowlmo.supabase.co', apiKey='sb_publishable_PNp_q4S1GXi-MIGjq_fHKw_Rno_QhJl';
 const $=id=>document.getElementById(id),out=$('out'),form=$('f'),btn=$('go'),enc=new TextEncoder(),dec=new TextDecoder();
 const b64=s=>{if(typeof s!=='string'||!s.length)throw Error('Ungültiges verschlüsseltes Feld.');return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 async function req(path,{token,body}={}){
  const login=path==='/auth/v1/token?grant_type=password',logout=path==='/auth/v1/logout?scope=local';
  const allowedRead=path==='/auth/v1/user'||path.startsWith('/rest/v1/mva_saves?select=payload&user_id=eq.')||path.startsWith('/rest/v1/mva_data?select=data_type,revision&user_id=eq.');
  if(!(login||logout||allowedRead)||(!login&&!token)||(!login&&body!==undefined))throw Error('Nicht erlaubter Testzugriff.');
  const response=await fetch(base+path,{method:login||logout?'POST':'GET',headers:{apikey:apiKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(login?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(25000)});
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw Error(login?'Anmeldung fehlgeschlagen.':('Testzugriff fehlgeschlagen (HTTP '+response.status+').'));
  return data;
 }
 async function derive(password,salt){const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt'])}
 async function decrypt(box,password){
  let key;
  if(box?.v===2&&box.envelope?.v===1){const p=box.envelope.password,k=await derive(password,b64(p.salt)),raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(p.iv)},k,b64(p.ciphertext));try{key=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt'])}finally{new Uint8Array(raw).fill(0)}}
  else if(box?.v===1)key=await derive(password,b64(box.salt)); else throw Error('Unbekanntes Legacy-Verschlüsselungsformat.');
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(box.iv)},key,b64(box.ciphertext));
  try{return JSON.parse(dec.decode(bytes))}finally{new Uint8Array(bytes).fill(0)}
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(btn.disabled)return;btn.disabled=true;let password=$('pw').value,token=null;const email=$('email').value.trim().toLowerCase();$('pw').value='';
  try{
   out.textContent='1/5 – Testkonto wird geprüft …';
   const auth=await req('/auth/v1/token?grant_type=password',{body:{email,password}});
   token=auth?.access_token;if(!token||!auth?.user?.id)throw Error('Anmeldung fehlgeschlagen.');
   const user=await req('/auth/v1/user',{token});
   if(user?.id!==auth.user.id||!user.email_confirmed_at||user.is_anonymous||user.app_metadata?.mva_community_staging!==true||user.app_metadata?.mva_new_account_test===true)throw Error('Dieses Konto ist kein zugelassenes älteres Testkonto.');
   const uid=encodeURIComponent(user.id),oldPath='/rest/v1/mva_saves?select=payload&user_id=eq.'+uid+'&limit=1',groupsPath='/rest/v1/mva_data?select=data_type,revision&user_id=eq.'+uid;
   out.textContent='2/5 – Prüfe die vorhandenen Datengruppen …';
   const groups=await req(groupsPath,{token});
   if(!Array.isArray(groups)||groups.length!==0)throw Error('Sicherheitsstopp: Datengruppen sind bereits vorhanden oder die Antwort ist ungültig. Keine Migration.');
   out.textContent='3/5 – Entschlüssele den bestehenden Spielstand nur im Arbeitsspeicher …';
   const old=await req(oldPath,{token});
   if(!Array.isArray(old)||old.length!==1||!old[0]?.payload)throw Error('Kein eindeutiger Legacy-Spielstand vorhanden.');
   let snapshot;
   try{snapshot=await decrypt(old[0].payload,password)}catch{throw Error('Legacy-Spielstand konnte nicht entschlüsselt werden.')}
   password='';
   const codec=window.MVACloudMigrationCodec,split=codec.split(snapshot),joined=codec.join(split);
   if(codec.types.length!==7||!same(split,joined))throw Error('Aufteilung der Datengruppen nicht vollständig bestätigt.');
   out.textContent='4/5 – Medienbestand prüfen und unveränderten Ausgangsstand bestätigen …';
   const media=await window.MVACloudMigration.audit(snapshot);
   if(media.invalidMediaCount!==0)throw Error('Ungültige Medien erkannt. Keine Migrationsfreigabe.');
   const [oldAgain,groupsAgain]=await Promise.all([req(oldPath,{token}),req(groupsPath,{token})]);
   if(!same(old,oldAgain)||!Array.isArray(groupsAgain)||groupsAgain.length!==0)throw Error('Ausgangsbestand hat sich während der Prüfung verändert. Sicherheitsstopp.');
   out.textContent=['5/5 – Read-only-Vorprüfung erfolgreich.','Testkonto bestätigt.','Legacy-Bestand: '+split.entries.length+' Einträge · '+split.devices.length+' Geräte · '+split.strains.length+' Sorten · '+split.photos.length+' Fotos','Getrennte Cloud-Gruppen: 0/7 vorhanden.','Aufteilung im Arbeitsspeicher: 7/7 gültig.','Medien: '+media.inlineMediaCount+' eingebettete Dateien · '+media.totalInlineBytes+' Bytes · '+media.existingCloudReferenceCount+' vorhandene Cloud-Referenzen.','Ungültige Medien: 0.','Legacy-Bestand unverändert bestätigt.','Keine Datengruppen geschrieben, keine Uploads, keine Migration.','Migrationsfreigabe und Backup ausstehend.'].join('\n');
  }catch(err){out.textContent='VORPRÜFUNG NICHT ABGESCHLOSSEN\n'+String(err?.message||err)+'\nKeine App-Daten geschrieben.'}
  finally{password='';$('pw').value='';if(token)try{await req('/auth/v1/logout?scope=local',{token})}catch{}token=null;btn.disabled=false}
 });
})();
