// api/_lib/backup/adminUi.js - Página /admin/settings/backups: clave, conexión con Google Drive y copias guardadas.
// La clave se crea en el navegador y solo se envía su mitad pública: el servidor nunca ve la que abre las copias.
import { btn, head } from '../panel/layout.js';
import { isPublicKey, keyId } from './cipher.js';
import { KEEP, PAGE, isLate, isReady, listCopies, patchState, readState, runBackup } from './run.js';

const API_URL = 'https://console.cloud.google.com/apis/library/drive.googleapis.com?project=capa-cero-3d';
const AUDIENCE_URL = 'https://console.cloud.google.com/auth/audience?project=capa-cero-3d';

export const BACKUP_JS = `(function(){
var C={name:'ECDH',namedCurve:'P-256'},S=window.crypto&&crypto.subtle,$=function(i){return document.getElementById(i)};
function hex(b){return Array.prototype.map.call(b,function(x){return ('0'+x.toString(16)).slice(-2)}).join('')}
function un64(s){s=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)})}
function b64(b){return btoa(String.fromCharCode.apply(null,b))}
function url(b){return b64(b).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}
function old(t){var a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();return ok}
function copy(t){return navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t).then(function(){return true},function(){return old(t)}):Promise.resolve(old(t))}
var make=$('k-make');
if(make)make.addEventListener('click',function(){
make.disabled=true;
S.generateKey(C,true,['deriveBits']).then(function(p){return Promise.all([S.exportKey('jwk',p.privateKey),S.exportKey('raw',p.publicKey)])}).then(function(r){
var d=un64(r[0].d),key=hex(d).match(/.{4}/g).join('-');
$('k-text').textContent=key;$('k-pub').value=b64(new Uint8Array(r[1]));$('k-start').hidden=true;$('k-new').hidden=false;
}).catch(function(){make.disabled=false;$('k-msg').textContent='Este navegador no puede crear la clave. Prueba con Safari o Chrome actualizados.'})});
var cp=$('k-copy');
if(cp)cp.addEventListener('click',function(){copy('Clave de las copias de capacero3d.com: '+$('k-text').textContent).then(function(ok){cp.textContent=ok?'¡Copiada! Pégala donde la guardes':'No se pudo: selecciona el texto';if(ok)$('k-done').disabled=false;else $('k-text').addEventListener('copy',function(){$('k-done').disabled=false})})});
var test=$('k-test');
if(test)test.addEventListener('click',function(){
var out=$('k-out'),m=/(?:[0-9a-f]{4}-){15}[0-9a-f]{4}/i.exec($('k-in').value),pub=un64(test.dataset.pub);
function say(ok,t){out.className=ok?'ok':'bad';out.textContent=t}
if(!m)return say(false,'Eso no es una clave completa.');
var d=Uint8Array.from(m[0].replace(/-/g,'').match(/../g),function(h){return parseInt(h,16)}),tmp;
S.generateKey(C,true,['deriveBits']).then(function(p){tmp=p;return Promise.all([S.importKey('jwk',{kty:'EC',crv:'P-256',d:url(d),x:url(pub.slice(1,33)),y:url(pub.slice(33))},C,false,['deriveBits']),S.importKey('raw',pub,C,false,[])])})
.then(function(k){return Promise.all([S.deriveBits({name:'ECDH',public:tmp.publicKey},k[0],256),S.deriveBits({name:'ECDH',public:k[1]},tmp.privateKey,256)])})
.then(function(s){var ok=hex(new Uint8Array(s[0]))===hex(new Uint8Array(s[1]));say(ok,ok?'Es la clave correcta.':'No es la clave de estas copias.')})
.catch(function(){say(false,'No es la clave de estas copias.')}).then(function(){$('k-in').value=''})});
[].forEach.call(document.querySelectorAll('form[data-wait]'),function(f){f.addEventListener('submit',function(){var b=f.querySelector('button');setTimeout(function(){b.disabled=true;b.textContent=f.dataset.wait},0)})});
})();`;

const size = (b) => b >= 1048576 ? `${(b / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

/** h = { esc, fmtDate, num, flashBox, audit } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeBackupAdmin(h) {
  const { esc, fmtDate, num, flashBox, audit } = h;
  const csrf = (ctx) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">`;
  const outside = 'target="_blank" rel="noopener"'; // Google no deja abrir su consola dentro de otra página

  const keyMaker = (ctx, again) => `<div id="k-start"><button type="button" id="k-make"${again ? ' class="sec"' : ''}>${again ? 'Crear una clave nueva' : 'Crear mi clave'}</button> <span id="k-msg" class="bad"></span></div>
    <div id="k-new" hidden><p>Guárdala donde guardas tus contraseñas, <b>no en Google Drive</b>. Solo se ve esta vez.</p>
    <p><code id="k-text" style="display:block;padding:14px;font-size:15px;line-height:1.7"></code></p>
    <form method="post" action="${PAGE}/key">${csrf(ctx)}<input type="hidden" name="key" id="k-pub">
    <p style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:0"><button type="button" id="k-copy">Copiar la clave</button><button id="k-done" class="sec" disabled>Ya la he guardado</button></p></form></div>`;

  async function pageBackups(pool, ctx) {
    const s = await readState(pool), ready = isReady(s);
    const intro = head('Copias de seguridad', { sub: `Cada noche se guarda en tu Google Drive una copia cifrada de la base de datos. Se conservan las últimas ${KEEP}.`, back: ['/admin/settings', 'Ajustes'] }) + flashBox(ctx.query);
    if (!s.publicKey) return `${intro}<div class="card"><h2>1. Crea tu clave</h2><p class="mut">Con ella se abren las copias. Solo la tendrás tú: si la pierdes, las copias no se pueden abrir.</p>${keyMaker(ctx)}</div>`;

    let copies = null, error = s.error;
    if (s.tokenEnc) copies = await listCopies(s).catch((err) => { error = err.message; return null; });
    const apiOff = s.errorCode === 'api_off' && !s.lastOkAt;
    const connect = `<a href="/api/auth/drive"${s.tokenEnc ? '' : ' class="main"'}>${s.tokenEnc ? 'Volver a conectar' : 'Conectar Google Drive'}</a>`;
    const now = `<form method="post" action="${PAGE}/run" data-wait="Guardando la copia…">${csrf(ctx)}<button class="main">Hacer una copia ahora</button></form>`;
    const kid = await keyId(s.publicKey);
    return `${intro}
  ${s.tokenExpires ? `<div class="flash err">Google caducará este permiso a los 7 días porque la app está en pruebas. <a href="${AUDIENCE_URL}" ${outside}>Publícala aquí</a> y vuelve a conectar.</div>` : ''}
  ${!ready ? `<div class="card"><h2>2. Conecta tu Google Drive</h2><p class="mut">La web solo podrá ver los archivos que ella misma cree, nada más de tu Drive.</p><div class="acts left">${connect}</div></div>`
    : `<div class="card"><h2>Estado</h2><ul class="state">
    <li class="${s.lastOkAt ? isLate(s) ? 'no' : '' : 'off'}"><span>Última copia: ${s.lastOkAt ? `${fmtDate(s.lastOkAt)}<div class="mut">${num(s.last?.tables)} tablas, ${num(s.last?.rows)} filas, ${size(s.last?.size || 0)}</div>` : 'todavía ninguna'}</span></li>
    ${error && !apiOff ? `<li class="no"><span class="bad">${esc(error)}</span></li>` : ''}
    <li><span>Google Drive: ${esc(s.account || 'conectado')}</span></li></ul>
    ${apiOff ? `<p>Falta activar Google Drive en tu proyecto de Google (es gratis). Pulsa «Habilitar» en la página que se abre, espera un minuto y vuelve aquí a hacer la copia.</p><div class="acts left"><a class="main" href="${API_URL}" ${outside}>Activar Google Drive</a>${now}</div>` : `<div class="acts left" style="margin-top:12px">${now}${connect}</div>`}</div>
  ${copies ? `<div class="card scroll"><h2>Copias guardadas (${num(copies.length)})</h2><table class="rows"><tr><th>Fecha</th><th class="num">Tamaño</th><th>Clave</th></tr>
  ${copies.map((c) => `<tr><td data-s="${new Date(c.createdTime).getTime()}"><b>${fmtDate(c.createdTime)}</b></td><td class="num" data-l="Tamaño" data-s="${Number(c.size)}">${size(Number(c.size))}</td><td class="mut" data-l="Clave">${c.appProperties?.kid === kid ? 'La actual' : 'Una anterior'}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Todavía no hay ninguna.</td></tr>'}</table></div>` : ''}`}
  <details class="card"><summary>Mi clave</summary><label for="k-in">Pega tu clave para comprobar que es la buena. No sale de este dispositivo.</label>
    <input id="k-in" autocomplete="off" autocapitalize="off" spellcheck="false"><p><button type="button" class="sec" id="k-test" data-pub="${esc(s.publicKey)}">Comprobar</button> <span id="k-out"></span></p>
    <hr><p class="mut">Si la has perdido, crea otra. Las copias nuevas irán con ella; las que ya hay solo se abren con la anterior.</p>${keyMaker(ctx, true)}</details>`;
  }

  return {
    views: { 'settings/backups': pageBackups },
    actions: {
      async 'settings/backups/key'(pool, ctx) {
        const key = String(ctx.body.key || '');
        if (!await isPublicKey(key)) return [PAGE, 'e', 'La clave no ha llegado bien. Inténtalo de nuevo.'];
        await patchState(pool, { publicKey: key });
        await audit(pool, ctx.session, 'backup_key_created', { kid: await keyId(key) }, ctx.ip);
        return [PAGE, 'm', 'Clave guardada.'];
      },
      async 'settings/backups/run'(pool, ctx) {
        const r = await runBackup(pool);
        await audit(pool, ctx.session, 'backup_now', { ok: r.ok, error: r.error }, ctx.ip);
        return [PAGE, r.ok ? 'm' : 'e', r.ok ? `Copia guardada en tu Google Drive (${size(r.size)}).` : r.error];
      }
    },
    /** Pendiente para Inicio, o null si todo va bien. */
    async todo(pool) {
      return isLate(await readState(pool)) ? [`<a href="${PAGE}">La copia de la base de datos</a> lleva más de un día sin guardarse.`, PAGE, 'Ver'] : null;
    }
  };
}
