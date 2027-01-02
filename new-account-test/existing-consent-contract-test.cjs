/* Offline test: real WebCrypto and actual consent client; mocked Auth/RLS and DOM.
 * No requests leave this process. No real account data. Node 22+.
 */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto').webcrypto, e=new TextEncoder(), b=x=>Buffer.from(x).toString('base64');
const uid='synthetic-existing-account',pw='fixture-only-not-a-real-password',version='2026-12-27-v1';
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const types=['entries','devices','strains','photos','game','controlledVaping','settings'];
const old={entries:[],devices:[],strains:[],photos:[],game:{xp:0},controlledVaping:{},settings:{}};
const current={...old,entries:[{id:'synthetic-entry'}],photos:[{id:'synthetic-photo',data:'data:image/png;base64,AQID'}]};
async function fixture(){
 const salt=crypto.getRandomValues(new Uint8Array(16)),raw=crypto.getRandomValues(new Uint8Array(32));
 const material=await crypto.subtle.importKey('raw',e.encode(pw),'PBKDF2',false,['deriveKey']);
 const kek=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt']);
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
 async function seal(k,bytes,aad){const iv=crypto.getRandomValues(new Uint8Array(12));return {iv:b(iv),ciphertext:b(await crypto.subtle.encrypt({name:'AES-GCM',iv,...(aad?{additionalData:aad}:{})},k,bytes))}}
 const legacy={v:2,envelope:{v:1,password:{salt:b(salt),...await seal(kek,raw)}},...await seal(key,e.encode(JSON.stringify(old)))};
 const groups=await Promise.all(types.map(async(type,i)=>{const revision=i+2;return {data_type:type,revision,payload:{v:1,algorithm:'A256GCM',revision,...await seal(key,e.encode(JSON.stringify(current[type])),e.encode('MVA-DATA-v1|'+uid+'|'+type+'|'+revision))}}}));
 return {legacy,groups}
}
function browser(data,mode){
 const fields=new Map(), get=id=>{if(!fields.has(id))fields.set(id,{value:'',checked:false,hidden:false,textContent:'',children:[],addEventListener(ev,fn){this[ev]=fn},replaceChildren(){this.children=[]},append(x){this.children.push(x)}});return fields.get(id)};
 let status='missing',reads=0,appWrites=0,acceptedAt=null,withdrawnAt=null;
 const response=body=>({ok:true,json:async()=>structuredClone(body)});
 const fetch=async(url,o)=>{const u=new URL(url);assert.equal(u.origin,'https://gnnikcsnqhbuvfjowlmo.supabase.co');
  const p=u.pathname;
  if(p==='/auth/v1/token')return response({access_token:'fixture',user:{id:uid,email:'fixture@example.invalid',email_confirmed_at:'confirmed',app_metadata:{mva_community_staging:true,mva_new_account_test:mode!=='uninvited',mva_preview_runtime:true,mva_legacy_writes_blocked:true}}});
  if(p==='/auth/v1/logout')return response(null);
  if(p==='/rest/v1/rpc/mva_cloud_consent'){const a=JSON.parse(o.body);assert.equal(a.p_version,version);if(a.p_action==='grant'){status='granted';acceptedAt='2027-01-02T00:00:00Z';withdrawnAt=null}if(a.p_action==='withdraw'){status='withdrawn';withdrawnAt='2027-01-02T00:01:00Z'}return response({version,recordedVersion:status==='missing'?null:version,status,allowed:status==='granted',acceptedAt,withdrawnAt})}
  if(o.method&&o.method!=='GET'){appWrites++;throw Error('Forbidden app write')}
  reads++; if(status!=='granted')return response([]);
  if(p==='/rest/v1/mva_saves')return response([{user_id:uid,payload:data.legacy}]);
  if(p==='/rest/v1/mva_data'){const type=u.searchParams.get('data_type')?.slice(3);let rows=data.groups.filter(x=>mode!=='partial'||x.data_type!=='photos');if(type)rows=rows.filter(x=>x.data_type===type);return response(rows)}
  throw Error('Forbidden endpoint');
 };
 const context=vm.createContext({crypto,CryptoKey:globalThis.CryptoKey,TextEncoder,TextDecoder,AbortSignal,URL,btoa,atob,fetch,document:{getElementById:get,createElement:()=>({children:[],append(t){this.children.push(t)}})},confirm:()=>true});
 context.window=context;
 for(const f of ['cloud-data.js','cloud-migration-codec.js','consent-test.js'])vm.runInContext(read(f),context,{filename:f});
 const login=async()=>{get('email').value='fixture@example.invalid';get('password').value=pw;await get('login').submit({preventDefault(){}})};
 const grant=async()=>{get('accept').checked=true;await get('grant').onclick()};
 return {get,login,grant,readCount:()=>reads,writeCount:()=>appWrites}
}
(async()=>{
 const data=await fixture(), baseline=JSON.stringify(data);let t=browser(data,'ok');
 await t.login();assert.match(t.get('status').textContent,/Keine bestätigte Einwilligung/);assert.equal(t.readCount(),0);console.log('PASS existing groups remain unread before first consent');
 await t.grant();assert.match(t.get('status').textContent,/7\/7 Gruppen entschlüsselt; 1 Testeinträge · 1 Testfotos/);
 assert.deepEqual(t.get('rows').children.map(row=>Number(row.children[1].textContent)),[2,3,4,5,6,7,8]);assert.equal(t.writeCount(),0);assert.equal(JSON.stringify(data),baseline);console.log('PASS existing updated group data and revisions, not stale legacy snapshot');
 await t.get('withdraw').onclick();assert.match(t.get('status').textContent,/Widerruf bestätigt/);assert.equal(JSON.stringify(data),baseline);assert.equal(t.writeCount(),0);console.log('PASS withdrawal does not modify fixture');
 t=browser(data,'ok');await t.login();await t.get('decline').onclick();assert.equal(t.readCount(),0);assert.equal(t.writeCount(),0);console.log('PASS decline without reads or app writes');
 t=browser(data,'partial');await t.login();await t.grant();assert.match(t.get('status').textContent,/Sicherheitsstopp/);assert.equal(t.writeCount(),0);console.log('PASS incomplete existing groups fail closed without repair');
 t=browser(data,'uninvited');await t.login();assert.match(t.get('status').textContent,/Sicherheitsstopp/);assert.equal(t.readCount(),0);console.log('PASS non-target account refused');
})().catch(err=>{console.error(err);process.exitCode=1});
