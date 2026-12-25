import test from 'node:test'; import assert from 'node:assert/strict';
test('aceptar cookies después', async()=>{ const box={},ls={getItem:k=>box[k]??null,setItem:(k,v)=>{box[k]=v},removeItem:k=>{delete box[k]}};
 globalThis.localStorage=ls; globalThis.sessionStorage=ls; const w=new EventTarget(); globalThis.window=w; globalThis.location={pathname:'/guia',hostname:'x'}; globalThis.document=Object.assign(new EventTarget(),{title:'T',cookie:''});
 const out=[]; Object.defineProperty(globalThis,'navigator',{value:{sendBeacon:(u,b)=>{out.push(b);return true}},configurable:true});
 const t=await import('../src/utils/webTrail.js'), c=await import('../src/utils/cookieConsent.js');
 t.startTrail('a'.repeat(32)); t.addStep('click','x'); t.flushTrail(); assert.equal(out.length,0); assert.equal(box.capa_cero_trail,undefined);
 c.setConsent(true); t.flushTrail(); assert.equal(out.length,1); assert.match(await out[0].text(),/"kind":"page"/); assert.doesNotMatch(await out[0].text(),/click/);
 c.setConsent(false); assert.equal(box.capa_cero_trail,undefined); t.addStep('click','y'); t.flushTrail(); assert.equal(out.length,1);});
