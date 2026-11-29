import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validateWeights,selectWeighted,createWheelStore,expandLegacyWeights} from '../wheel-probabilities.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const old=JSON.parse(read('test/fixtures/published-wheel-300.json')).weights;
const approved=JSON.parse(read('test/fixtures/published-wheel-309.json')).weights;
const historical=players=>players.map(p=>({...p,weight:approved[p.id]}));
const prior=historical(['data/players.json','data/players-3.json','data/players-4.json'].flatMap(p=>JSON.parse(read(p))));
const batch=historical(JSON.parse(read('data/players-5.json'))),all=[...prior,...batch];
const historicPrior=prior.map(p=>({...p,weight:old[p.id]}));
const historicAll=[...historicPrior,...batch.map(p=>({...p,weight:0}))];
test('Batch 5 adds nine approved portraits and stat sets; historical 309-player published wheel odds',()=>{
 assert.equal(prior.length,300);assert.equal(all.length,309);assert.equal(new Set(all.map(p=>p.id)).size,309);
 assert.deepEqual(batch.map(p=>p.id),Array.from({length:9},(_,i)=>'p'+(301+i)));
 assert.deepEqual(batch.map(p=>p.overall),[84,83,81,81,77,79,81,76,88]);
 for(const p of batch){assert.equal(p.weight,approved[p.id]);assert.deepEqual(Object.keys(p.stats).sort(),Object.keys(prior[0].stats).sort());assert.ok(Object.values(p.stats).every(v=>Number.isInteger(v)&&v>=0&&v<=100));assert.equal(p.image,'/images/'+p.id+'.webp');const b=read('public'+p.image);assert.equal(b.subarray(0,4).toString(),'RIFF');assert.equal(b.subarray(8,12).toString(),'WEBP');assert.ok(p.courtPortrait.crop.width>0);}
 const w=validateWeights(Object.fromEntries(all.map(p=>[p.id,p.weight])),all);
 assert.deepEqual({...w},approved);
 assert.equal(all.filter(p=>p.weight>0).length,309);assert.equal(selectWeighted(all.map(p=>p.id),w,()=>.999999),'p309');assert.equal(batch.reduce((n,p)=>n+Math.round(p.weight*100),0),240);
 assert.match(read('server.js').toString(),/data\/players-5\.json/);
});
test('saved 300-player admin weights survive expansion to 309; new players can be assigned odds',()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'cc-batch5-'));
 try{const store=createWheelStore({root,players:historicPrior,preferPublishedDefaults:true});const saved=store.snapshot();saved.p001=Math.round((saved.p001-.01)*100)/100;saved.p002=Math.round((saved.p002+.01)*100)/100;store.save({version:1,kind:'court-cash-wheel-probabilities',weights:saved});
 const next=createWheelStore({root,players:historicAll,preferPublishedDefaults:true});const expected={...saved,...Object.fromEntries(batch.map(p=>[p.id,0]))};assert.deepEqual(next.snapshot(),expected);assert.deepEqual(next.save({version:1,kind:'court-cash-wheel-probabilities',weights:saved}).weights,expected);
 const edit={...expected,p001:Math.round((expected.p001-.01)*100)/100,p309:.01};assert.equal(next.save({version:1,kind:'court-cash-wheel-probabilities',weights:edit}).weights.p309,.01);assert.deepEqual(createWheelStore({root,players:historicAll,preferPublishedDefaults:true}).snapshot(),edit);
 const incomplete={...expected};delete incomplete.p309;assert.throws(()=>validateWeights(expandLegacyWeights(incomplete,all),all),/exactly/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('new published 309-player odds supersede previous zero-weight Batch 5 defaults; later admin edits persist',()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'cc-batch5-published-'));
 try{const previous=createWheelStore({root,players:historicAll,preferPublishedDefaults:true});const saved=previous.snapshot();saved.p001=Math.round((saved.p001-.01)*100)/100;saved.p002=Math.round((saved.p002+.01)*100)/100;previous.save({version:1,kind:'court-cash-wheel-probabilities',weights:saved});const next=createWheelStore({root,players:all,preferPublishedDefaults:true});assert.deepEqual(next.snapshot(),approved);const edit={...approved,p001:.29,p309:.31};next.save({version:1,kind:'court-cash-wheel-probabilities',weights:edit});assert.deepEqual(createWheelStore({root,players:all,preferPublishedDefaults:true}).snapshot(),edit);}
 finally{rmSync(root,{recursive:true,force:true});}
});
