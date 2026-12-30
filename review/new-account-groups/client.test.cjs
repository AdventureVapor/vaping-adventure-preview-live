const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const root = path.resolve(__dirname,'../..');
const ctx = vm.createContext({window:{},crypto,CryptoKey:globalThis.CryptoKey,TextEncoder,TextDecoder,Uint8Array,btoa,atob,console});
for(const file of ['cloud-migration-codec.js','cloud-data.js']) vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
const codec=ctx.window.MVACloudMigrationCodec;
const data=ctx.window.MVAEncryptedData;
const keyPromise=crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const sample={entries:[],devices:[{name:'Default'}],strains:[],photos:[],game:{xp:0,coins:0,quests:[],courses:{}}};
const envelope={v:2,envelope:{v:1},iv:'test',ciphertext:'test'};
(async()=>{
  const key=await keyPromise;
  let callCount=0,body;
  const adapter=data.create({key,userId:'test-user',request:async (url,options)=>{
    callCount++;assert.equal(url,'/rest/v1/rpc/mva_initialize_group_storage');assert.equal(options.method,'POST');
    body=JSON.parse(options.body);return body.p_groups.map(g=>({data_type:g.p_data_type,revision:1}));
  }});
  await adapter.initializeStorage(envelope,sample);
  assert.equal(callCount,1);
  assert.equal(body.p_groups.length,7);
  assert.deepEqual(body.p_groups.map(g=>g.p_data_type),Array.from(codec.types));
  assert.deepEqual(body.p_legacy,envelope);
  for(const g of body.p_groups){
    assert.equal(g.p_expected_revision,0);
    assert.equal(g.p_payload.revision,1);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(g.p_payload.iv,'base64'),additionalData:new TextEncoder().encode('MVA-DATA-v1|test-user|'+g.p_data_type+'|1')},key,Buffer.from(g.p_payload.ciphertext,'base64'));
    assert.equal(JSON.stringify(JSON.parse(new TextDecoder().decode(plain))),JSON.stringify(codec.split(sample)[g.p_data_type]));
  }
  await assert.rejects(adapter.initializeStorage({},sample));assert.equal(callCount,1);
  await assert.rejects(adapter.initializeStorage(envelope,{unknown:true}));assert.equal(callCount,1);
  const incomplete=data.create({key,userId:'test-user',request:async()=>[]});
  await assert.rejects(incomplete.initializeStorage(envelope,sample),/nicht bestätigt/);
  let attempts=0;
  const failed=data.create({key,userId:'test-user',request:async()=>{attempts++;throw Error('Failed to fetch')}});
  await assert.rejects(failed.initializeStorage(envelope,sample),/Failed to fetch/);assert.equal(attempts,1);
  console.log('PASS: encrypted 7-group package, group readback decryption, malformed inputs, incomplete response, no retry after network error.');
})().catch(err=>{console.error(err);process.exitCode=1;});
