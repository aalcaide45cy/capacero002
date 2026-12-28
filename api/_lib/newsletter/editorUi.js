// api/_lib/newsletter/editorUi.js - /admin/emails/editor: escribir un email por bloques viendo al lado cómo llegará.
// El texto se guarda en el mismo formato que las plantillas (ver bodyToHtml en core.js) y la vista previa la monta campaignEmail,
// el mismo código que envía los emails: lo que se ve es lo que sale.
import { GUIDE_URL, TEST_ID, campaignEmail, oneLine, unsubUrl, youtubeUrl } from './core.js';
import { JOIN_URL } from '../access/core.js';
import { getConfig } from './config.js';
import { campaignVideo } from './campaigns.js';
import { head } from '../panel/layout.js';

export const EDITOR = '/admin/emails/editor';
const BACK = '/admin/emails';
const LIMIT = 20000;

/** Imagen de un email: una de las propias (public/email) o una dirección https. Cualquier otra cosa se descarta. */
export const cleanImage = (v) => { const s = String(v || '').trim(); return /^\/email\/[\w.-]{1,150}\.(?:jpe?g|png|webp|gif)$/i.test(s) || (/^https:\/\/[^\s"'<>]{4,490}$/.test(s)) ? s : null; };
/** Imágenes que deciden cómo se monta el email (felicitación, guía, canal): en una plantilla no se cambian desde el editor. */
export const lockedImage = (t) => /^\/email\/(fiestas|guia|canal)-/.test(String(t?.image || ''));
/** Plantillas de vídeo nuevo: el vídeo es el que toque al enviarlas, no uno fijo. */
export const autoVideo = (t) => String(t?.kind || '').startsWith('video');
export const cleanVideo = (v) => /^[\w-]{11}$/.test(String(v || '')) ? String(v) : null;

// Estilos solo de esta pantalla. Se sirven con el resto de la hoja del panel (page, opción css).
export const EDITOR_CSS = String.raw`
main:has(.ed){max-width:1500px}
.ed{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}
.ed-l .card{margin-bottom:14px}.ed-h{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:15px;font-weight:700}.ed-h .mut{font-weight:400;font-size:13px}
.ed-r{position:sticky;top:16px;display:flex;flex-direction:column;height:calc(100vh - 32px);min-height:480px;border:1px solid var(--line);border-radius:var(--r);background:var(--card);overflow:hidden}
.ed-bar{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line)}.ed-bar b{margin-right:auto}.ed-bar .mut{font-size:13px}
.ed-seg{display:inline-flex;padding:3px;border-radius:9px;background:var(--sec)}.ed-seg button{padding:5px 12px;border-radius:7px;font-size:13px;background:none;color:var(--mut);box-shadow:none}.ed-seg button[aria-pressed=true]{background:var(--card);color:var(--text);box-shadow:0 1px 2px var(--shadow)}
.ed-inbox{display:flex;gap:12px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line);font-size:13.5px;min-width:0}.ed-inbox img{width:30px;height:30px;border-radius:50%;background:#0a0b10;flex:none}
.ed-inbox div{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ed-inbox b{display:block;overflow:hidden;text-overflow:ellipsis}.ed-inbox span{color:var(--mut)}
.ed-frame{position:relative;flex:1;min-height:0;background:#eef1f6;display:flex;justify-content:center}
.ed-frame iframe{position:absolute;top:0;bottom:0;left:50%;transform:translateX(-50%);width:100%;height:100%;border:0;background:#eef1f6;visibility:hidden}.ed-frame iframe.on{visibility:visible}
.ed-frame.m iframe{width:390px;max-width:100%;box-shadow:0 0 0 1px #cfd4e0}
.ed-hero{display:flex;gap:14px;align-items:center;flex-wrap:wrap}.ed-hero .th{width:200px;aspect-ratio:16/9;border-radius:9px;background:var(--input) center/cover no-repeat;border:1px dashed var(--line2);display:flex;align-items:center;justify-content:center;color:var(--mut);font-size:13px;flex:none}
.ed-hero .th.has{border-style:solid}.ed-hero .do{display:flex;gap:8px;flex-wrap:wrap}.ed-hero>div:last-child{flex:1 1 200px;min-width:0}
.ed-b{border:1px solid var(--line);border-radius:11px;background:var(--card2);margin:0 0 10px;transition:border-color .15s,box-shadow .15s}.ed-b.on{border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 16%,transparent)}
.ed-b>header{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 12px;color:var(--mut);font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;cursor:grab}.ed-b>header .ic{width:16px;height:16px}.ed-b>header span{margin-right:auto}
.ed-b>header button{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border-radius:8px;background:none;color:var(--mut);box-shadow:none}.ed-b>header button:hover{background:var(--hover);color:var(--text);filter:none}.ed-b>header button:disabled{opacity:.3;cursor:default}
.ed-b>div{padding:0 12px 12px}.ed-b label{margin-top:8px}.ed-b label:first-child{margin-top:0}.ed-b.drag{opacity:.45}.ed-b.over{border-color:var(--acc)}
.ed-rich{min-height:46px;background:var(--input);border:1px solid var(--line2);border-radius:9px;padding:10px 12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;outline:0}.ed-rich:focus{border-color:var(--acc)}
.ed-rich:empty:before{content:attr(data-ph);color:var(--mut)}.ed-rich a{color:var(--acc)}
.ed-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px}.ed-tools button{padding:5px 11px;font-size:13px;border-radius:8px}.ed-tools input{flex:1 1 180px;width:auto;padding:6px 10px;font-size:13.5px}
.ed-note{margin:0;color:var(--mut);font-size:13.5px;line-height:1.5}.ed-box{padding:14px 16px;border-radius:10px;background:#0a1730;color:#dbe7ff;font-size:14px}.ed-box b{display:block;color:#fff;margin-bottom:4px}
.ed-pic{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.ed-pic .th{width:150px;aspect-ratio:16/9;border-radius:8px;background:var(--input) center/cover no-repeat;border:1px solid var(--line2);flex:none}
.ed-add{position:sticky;bottom:0;z-index:2;margin:16px -20px -20px;padding:12px 20px 14px;border-top:1px solid var(--line);background:var(--card);border-radius:0 0 var(--r) var(--r);box-shadow:0 -8px 16px -12px var(--shadow)}.ed-add .ed-h{margin-bottom:8px}.ed-car{display:flex;align-items:center;gap:6px}.ed-car>button{flex:none;width:34px;height:64px;padding:0;border-radius:9px}
.ed-strip{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;scroll-behavior:smooth;padding:4px 2px;flex:1;scrollbar-width:thin}
.ed-strip button{flex:none;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:104px;height:72px;padding:6px;border-radius:11px;background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2);font-size:12.5px;font-weight:600;line-height:1.2;text-align:center}
.ed-strip button:hover{background:var(--sec2);filter:none}.ed-strip button .ic{color:var(--acc)}.ed-strip button:disabled{opacity:.4;cursor:default}
.ed-end{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.ed-count{margin-left:auto;color:var(--mut);font-size:13px}
.ed-dlg{width:min(1040px,96vw);height:min(820px,92vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:var(--card);color:var(--text);overflow:hidden}.ed-dlg[open]{display:flex;flex-direction:column}.ed-dlg::backdrop{background:rgba(5,7,14,.65)}
.ed-dlg header{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:14px 16px;border-bottom:1px solid var(--line)}.ed-dlg header b{font-size:16px;margin-right:auto}.ed-dlg header input{flex:1 1 220px;width:auto}.ed-dlg header select{flex:0 1 220px;width:auto}
.ed-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;padding:16px;align-content:start;grid-auto-rows:max-content}
.ed-grid button{display:block;padding:0;border-radius:11px;overflow:hidden;background:var(--card2);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2);text-align:left;font-weight:500}.ed-grid button:hover{box-shadow:inset 0 0 0 2px var(--acc);filter:none}
.ed-grid img,.ed-grid i{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:var(--input)}.ed-grid span{display:block;padding:8px 10px;font-size:13px;line-height:1.35}.ed-grid small{display:block;color:var(--mut);font-size:11.5px;margin-top:2px}
.ed-grid p{grid-column:1/-1;color:var(--mut);margin:0}
@media(max-width:1080px){.ed{grid-template-columns:minmax(0,1fr)}.ed-r{position:static;height:76vh}}
@media(max-width:640px){.ed-dlg{width:100vw;height:100dvh;border-radius:0}.ed-grid{grid-template-columns:repeat(auto-fill,minmax(140px,1fr));padding:10px}.ed-strip button{width:92px}.ed-add .ed-h .mut{display:none}}
`;

// Del texto guardado a bloques, y vuelta. Va aparte para poder probarlo con todas las plantillas: abrir y guardar no debe cambiar el email.
export const BLOCKS_JS = String.raw`var BTN=/^\[\[([^\]\n]+)\]\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/,IMG=/^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/;
function parse(body){return String(body||'').replace(/\r\n?/g,'\n').split(/\n{2,}/).map(function(b){return b.trim()}).filter(Boolean).map(function(b){
  var m,lines=b.split('\n');
  if(b==='{video}')return {t:'video'};if(b==='{miembros}')return {t:'box'};if(/^-{3,}$/.test(b))return {t:'hr'};
  if((m=BTN.exec(b)))return {t:'btn',label:m[1],url:m[2]};if((m=IMG.exec(b)))return {t:'img',alt:m[1],url:m[2]};
  if(lines.length===1&&/^##\s+/.test(b))return {t:'h',text:b.replace(/^##\s+/,'')};
  if(lines.every(function(l){return /^[-*]\s+/.test(l)}))return {t:'ul',text:lines.map(function(l){return l.replace(/^[-*]\s+/,'')}).join('\n')};
  return {t:'p',text:b}})}
function one(s){return String(s||'').replace(/\s+/g,' ').trim()}
function okUrl(u){return /^(https:\/\/[^\s)]+|\/[^\s)]*)$/.test(u||'')}
function write(b,auto){
  if(b.t==='video')return auto||b.id?'{video}':'';if(b.t==='box')return '{miembros}';if(b.t==='hr')return '---';
  if(b.t==='btn')return one(b.label)&&okUrl(b.url)?'[['+one(b.label).replace(/[\[\]]/g,'')+']]('+b.url+')':'';
  if(b.t==='img')return okUrl(b.url)?'!['+one(b.alt).replace(/[\[\]]/g,'')+']('+b.url+')':'';
  if(b.t==='h')return one(b.text)?'## '+one(b.text):'';
  if(b.t==='ul')return b.text.split('\n').map(one).filter(Boolean).map(function(l){return '- '+l}).join('\n');
  return String(b.text||'').replace(/\n{3,}/g,'\n\n').trim()}`;

// Guion del editor. Es texto (String.raw), no el texto de una función: al publicar, el empaquetador reescribe las funciones y su texto deja de valer en el navegador (PR #126).
export const EDITOR_JS = String.raw`(function(){
var root=document.getElementById('ed');if(!root)return;
var D=JSON.parse(root.dataset.ed),form=document.getElementById('ed-form'),pv=document.getElementById('ed-pv'),list=document.getElementById('ed-blocks'),strip=document.getElementById('ed-strip');
var F=form.elements,blocks=[],active=-1,dirty=false,timer=0,ICON=D.icons;
var NAMES={p:'Texto',h:'Título',ul:'Lista',btn:'Botón',img:'Imagen',video:'Vídeo',box:'Hazte miembro',hr:'Línea'};
var LINK=/\[([^\]\n]+)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)/g;
function el(tag,attrs,kids){var n=document.createElement(tag),k;for(k in attrs||{}){if(k==='text')n.textContent=attrs[k];else if(k==='html')n.innerHTML=attrs[k];else if(attrs[k]!==false&&attrs[k]!=null)n.setAttribute(k,attrs[k]===true?'':attrs[k])}(kids||[]).forEach(function(c){if(c)n.appendChild(c)});return n}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

__BLOCKS__
var first=null;
function fresh(){return blocks.map(function(b){return write(b,D.autoVideo)}).filter(Boolean).join('\n\n')}
// Si los bloques están como al abrir, se guarda el texto tal cual estaba: ni un espacio cambia.
function body(){var now=fresh();return first!==null&&now===first[0]&&videoId()===first[1]?D.body:now}
function videoId(){if(D.autoVideo)return '';var v=blocks.filter(function(b){return b.t==='video'})[0];return v&&v.id||''}

// ----- Texto con negrita y enlaces: se edita viéndolo y se guarda como **negrita** y [texto](enlace) -----
function toRich(text){var out='',last=0,m;LINK.lastIndex=0;function plain(s){return esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>')}
  while((m=LINK.exec(text))){out+=plain(text.slice(last,m.index))+'<a href="'+esc(m[2])+'">'+plain(m[1])+'</a>';last=m.index+m[0].length}
  return (out+plain(text.slice(last))).replace(/\n/g,'<br>')}
function fromRich(node,bold){var out='';[].forEach.call(node.childNodes,function(n){
  if(n.nodeType===3){var t=n.nodeValue.replace(/\u00a0/g,' ');if(bold&&t.trim()){var m=/^(\s*)([\s\S]*?)(\s*)$/.exec(t);t=m[1]+'**'+m[2].replace(/\*/g,'')+'**'+m[3]}out+=t;return}
  if(n.nodeType!==1)return;var tag=n.tagName,isB=tag==='B'||tag==='STRONG'||(n.style&&(n.style.fontWeight==='bold'||Number(n.style.fontWeight)>=600));
  if(tag==='BR'){out+='\n';return}
  var inner=fromRich(n,bold||isB);
  if(tag==='A'){var u=n.getAttribute('href')||'';out+=okUrl(u)&&inner.trim()?'['+inner.replace(/[\[\]\n]/g,' ').trim()+']('+u+')':inner;return}
  if((tag==='DIV'||tag==='P')&&out&&!/\n$/.test(out))out+='\n';out+=inner});return out}

// ----- Vista previa: la monta el servidor con el mismo código que envía. Dos marcos: el nuevo carga oculto y luego se cambia, sin parpadeo -----
var frames=[].slice.call(document.querySelectorAll('.ed-frame iframe')),front=0,busy=false,again=false;
function sync(){F.body.value=body();F.youtube_id.value=videoId();var n=F.body.value.length,c=document.getElementById('ed-count');c.textContent=n>D.limit*0.8?n+' de '+D.limit+' letras':'';
}
function inbox(sub,pre){document.getElementById('ed-in-s').textContent=sub||'(sin asunto)';document.getElementById('ed-in-p').textContent=pre?' · '+pre:''}
function refresh(){if(busy){again=true;return}busy=true;sync();if(!F.body.value&&D.tpl){busy=false;return}['subject','preheader','body','image','youtube_id'].forEach(function(k){pv.elements[k].value=F[k].value});pv.target=frames[1-front].name;pv.submit();
  setTimeout(function(){if(busy){busy=false;if(again){again=false;refresh()}}},8000)}
frames.forEach(function(f,i){f.addEventListener('load',function(){if(i===front||!busy)return;var doc=null,y=0;
  try{y=frames[front].contentWindow.scrollY||0;doc=f.contentDocument;f.contentWindow.scrollTo(0,y);doc.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a'))e.preventDefault()});var pre=doc.body.firstElementChild;inbox(doc.title,pre&&pre.tagName==='DIV'?pre.textContent:'')}catch(e){}
  frames[front].classList.remove('on');f.classList.add('on');front=i;busy=false;if(again){again=false;refresh()}})});
function changed(){dirty=true;sync();clearTimeout(timer);timer=setTimeout(refresh,450)}

// ----- Bloques -----
function setActive(i){active=i;[].forEach.call(list.children,function(c,k){c.classList.toggle('on',k===i)})}
function field(label,node){var l=el('label',{text:label});return [l,node]}
function thumb(url){return url&&url.charAt(0)==='/'?'url("'+url.replace(/"/g,'')+'")':''}
function editor(b,i){var kids=[],inp;
  if(b.t==='p'){var rich=el('div',{class:'ed-rich',contenteditable:'true','data-ph':'Escribe aquí…',html:toRich(b.text||'')}),linkIn=el('input',{type:'url',placeholder:'https://… y pulsa Intro',hidden:true,'aria-label':'Dirección del enlace'}),saved=null;
    var keep=function(){b.text=fromRich(rich,false);changed()};
    var tool=function(label,fn,title){var x=el('button',{type:'button',class:'sec',title:title||label,text:label});x.addEventListener('mousedown',function(e){e.preventDefault()});x.addEventListener('click',fn);return x};
    var bold=tool('Negrita',function(){rich.focus();document.execCommand('bold');keep()});bold.style.fontWeight='800';
    var link=tool('Enlace',function(){var s=getSelection();if(!s.rangeCount||s.isCollapsed||!rich.contains(s.anchorNode)){linkIn.hidden=false;linkIn.placeholder='Selecciona antes el texto que llevará el enlace';linkIn.disabled=true;setTimeout(function(){linkIn.hidden=true;linkIn.disabled=false},2200);return}
      saved=s.getRangeAt(0).cloneRange();linkIn.placeholder='https://… y pulsa Intro';linkIn.hidden=false;linkIn.value='';linkIn.focus()});
    var unlink=tool('Quitar enlace',function(){rich.focus();document.execCommand('unlink');keep()});
    var name=tool('Su nombre',function(){rich.focus();document.execCommand('insertText',false,'{nombre}');keep()},'Pone el nombre de cada persona');
    linkIn.addEventListener('keydown',function(e){if(e.key==='Escape'){linkIn.hidden=true;rich.focus()}if(e.key!=='Enter')return;e.preventDefault();var u=linkIn.value.trim();if(u&&!/^https?:\/\//.test(u)&&u.charAt(0)!=='/')u='https://'+u;u=u.replace(/^http:/,'https:');
      if(!okUrl(u)||!saved)return;rich.focus();var s=getSelection();s.removeAllRanges();s.addRange(saved);document.execCommand('createLink',false,u);linkIn.hidden=true;keep()});
    rich.addEventListener('input',keep);rich.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();document.execCommand('insertLineBreak')}});
    rich.addEventListener('paste',function(e){e.preventDefault();document.execCommand('insertText',false,(e.clipboardData||window.clipboardData).getData('text/plain'))});
    kids=[el('div',{class:'ed-tools'},[bold,link,unlink,name,linkIn]),rich]}
  else if(b.t==='h'){inp=el('input',{maxlength:'150',placeholder:'Un título dentro del email','aria-label':'Título'});inp.value=b.text||'';inp.addEventListener('input',function(){b.text=inp.value;changed()});kids=[inp]}
  else if(b.t==='ul'){inp=el('textarea',{rows:'4',placeholder:'Un punto en cada línea','aria-label':'Lista'});inp.value=b.text||'';inp.addEventListener('input',function(){b.text=inp.value;changed()});kids=[inp]}
  else if(b.t==='btn'){var lab=el('input',{maxlength:'60',placeholder:'Lo que dice el botón'}),url=el('input',{type:'url',placeholder:'https://…'}),pick=el('select',{'aria-label':'Enlaces frecuentes'});
    lab.value=b.label||'';url.value=b.url||'';pick.appendChild(el('option',{value:'',text:'Elegir un enlace frecuente…'}));
    D.links.forEach(function(l,k){pick.appendChild(el('option',{value:'l'+k,text:l[0]}))});var g=el('optgroup',{label:'Un vídeo'});D.videos.forEach(function(v,k){g.appendChild(el('option',{value:'v'+k,text:v[1]}))});if(D.videos.length)pick.appendChild(g);
    lab.addEventListener('input',function(){b.label=lab.value;changed()});url.addEventListener('input',function(){b.url=url.value.trim();changed()});
    pick.addEventListener('change',function(){var v=pick.value,k=Number(v.slice(1));if(!v)return;if(v.charAt(0)==='l'){b.url=D.links[k][1];if(!one(lab.value))b.label=D.links[k][2]}else{b.url=D.watch+D.videos[k][0];if(!one(lab.value))b.label='Ver el vídeo en YouTube'}lab.value=b.label||'';url.value=b.url;pick.value='';changed()});
    kids=field('Texto del botón',lab).concat(field('A dónde lleva',url),[el('div',{style:'margin-top:8px'},[pick])])}
  else if(b.t==='img'){var th=el('div',{class:'th'}),alt=el('input',{maxlength:'150',placeholder:'Qué se ve, para quien no carga imágenes'}),u2=el('input',{type:'url',placeholder:'o pega la dirección https de una imagen'}),ch=el('button',{type:'button',class:'sec',text:'Elegir imagen'});
    var paint=function(){th.style.backgroundImage=thumb(b.url);u2.value=b.url&&b.url.charAt(0)!=='/'?b.url:''};alt.value=b.alt||'';paint();
    ch.addEventListener('click',function(){gallery('img',function(t){b.url=t.image;if(!one(alt.value)){b.alt=t.subject;alt.value=b.alt}paint();changed()})});
    alt.addEventListener('input',function(){b.alt=alt.value;changed()});u2.addEventListener('change',function(){var v=u2.value.trim();if(v&&!okUrl(v))return;b.url=v;paint();changed()});
    kids=[el('div',{class:'ed-pic'},[th,ch])].concat(field('Descripción de la imagen',alt),[el('div',{style:'margin-top:8px'},[u2])])}
  else if(b.t==='video'){if(D.autoVideo)kids=[el('p',{class:'ed-note',text:'Aquí va el vídeo nuevo que toque en cada envío, con su miniatura y su botón. En la vista previa sale el último publicado.'})];else if(!D.videos.length&&!b.id)kids=[el('p',{class:'ed-note',text:'Todavía no hay vídeos públicos para elegir.'})];else{var sel=el('select',{'aria-label':'Vídeo'});D.videos.forEach(function(v){sel.appendChild(el('option',{value:v[0],text:v[1]}))});
    if(!b.id||!D.videos.some(function(v){return v[0]===b.id}))b.id=b.id||D.videos[0][0];if(!D.videos.some(function(v){return v[0]===b.id}))sel.insertBefore(el('option',{value:b.id,text:'El vídeo que ya tenía este email'}),sel.firstChild);sel.value=b.id;
    sel.addEventListener('change',function(){b.id=sel.value;changed()});kids=[sel,el('p',{class:'ed-note',style:'margin-top:8px',text:'Sale la miniatura, el título y el botón «Ver el vídeo en YouTube».'})]}}
  else if(b.t==='box')kids=[el('div',{class:'ed-box'},[el('b',{text:'Recuadro «Hazte miembro»'}),document.createTextNode('El recuadro azul de tus emails, con su botón. El texto lo pone solo, según el asunto.')])];
  else kids=[el('p',{class:'ed-note',text:'Una línea fina que separa dos partes del email.'})];
  var act=function(ic,title,fn,off){var x=el('button',{type:'button',title:title,'aria-label':title,html:ICON[ic],disabled:!!off});x.addEventListener('click',function(e){e.stopPropagation();fn()});return x};
  var hd=el('header',{draggable:'true',title:'Arrastra para mover'},[el('span',{html:ICON[b.t]+' '}),act('up','Subir',function(){move(i,i-1)},i===0),act('down','Bajar',function(){move(i,i+1)},i===blocks.length-1),act('copy','Duplicar',function(){dup(i)},b.t==='video'||b.t==='box'),act('x','Quitar',function(){blocks.splice(i,1);draw(Math.min(i,blocks.length-1));changed()})]);
  hd.firstChild.appendChild(document.createTextNode(NAMES[b.t]));hd.firstChild.style.cssText='display:inline-flex;align-items:center;gap:7px';
  var card=el('section',{class:'ed-b','data-i':i},[hd,el('div',{},kids)]);
  card.addEventListener('focusin',function(){setActive(i)});card.addEventListener('click',function(){setActive(i)});
  hd.addEventListener('dragstart',function(e){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));card.classList.add('drag')});hd.addEventListener('dragend',function(){card.classList.remove('drag')});
  card.addEventListener('dragover',function(e){e.preventDefault();card.classList.add('over')});card.addEventListener('dragleave',function(){card.classList.remove('over')});
  card.addEventListener('drop',function(e){e.preventDefault();card.classList.remove('over');var from=Number(e.dataTransfer.getData('text/plain'));if(!isNaN(from)&&from!==i)move(from,i)});
  return card}
function draw(focus){list.replaceChildren.apply(list,blocks.map(editor));if(!blocks.length)list.appendChild(el('p',{class:'ed-note',text:'El email está vacío. Pulsa un bloque de abajo para empezar.'}));
  [].forEach.call(strip.querySelectorAll('[data-once]'),function(x){x.disabled=blocks.some(function(b){return b.t===x.dataset.once})});
  setActive(focus==null?-1:focus);if(focus!=null&&focus>=0&&list.children[focus]){var f=list.children[focus].querySelector('.ed-rich,input,textarea,select');if(f)f.focus({preventScroll:true});list.children[focus].scrollIntoView({block:'nearest'})}}
function move(a,b){if(b<0||b>=blocks.length)return;blocks.splice(b,0,blocks.splice(a,1)[0]);draw(b);changed()}
function dup(i){blocks.splice(i+1,0,JSON.parse(JSON.stringify(blocks[i])));draw(i+1);changed()}
function add(kind){var b=JSON.parse(D.fresh[kind]),at=active>=0&&active<blocks.length?active+1:blocks.length;blocks.splice(at,0,b);draw(at);changed()}
strip.addEventListener('click',function(e){var x=e.target.closest('button[data-add]');if(x&&!x.disabled)add(x.dataset.add)});
[].forEach.call(document.querySelectorAll('[data-slide]'),function(x){x.addEventListener('click',function(){strip.scrollLeft+=Number(x.dataset.slide)*strip.clientWidth*0.8})});

// ----- Imagen de arriba, galería y plantillas -----
var hero=document.getElementById('ed-hero'),heroTh=hero.querySelector('.th'),heroOff=hero.querySelector('[data-off]');
function paintHero(){var v=F.image.value;heroTh.classList.toggle('has',!!v);heroTh.style.backgroundImage=thumb(v);heroTh.textContent=v?(v.charAt(0)==='/'?'':'Imagen de fuera'):'Sin imagen';heroOff.hidden=!v}
if(D.lockHero){hero.querySelector('[data-pick]').hidden=true;heroOff.remove();heroOff=document.createElement('i')}
hero.querySelector('[data-pick]').addEventListener('click',function(){gallery('img',function(t){F.image.value=t.image;paintHero();changed()})});
heroOff.addEventListener('click',function(){F.image.value='';paintHero();changed()});
var dlg=document.getElementById('ed-gal'),grid=dlg.querySelector('.ed-grid'),find=dlg.querySelector('input'),topic=dlg.querySelector('select'),mode='img',done=null;
function fill(){var q=find.value.trim().toLowerCase(),tp=topic.value,seen={},n=0;grid.replaceChildren();
  D.templates.forEach(function(t){if(mode==='img'&&(!t.image||seen[t.image]))return;if(q&&t.subject.toLowerCase().indexOf(q)<0)return;if(tp&&t.topic!==tp)return;if(t.image)seen[t.image]=1;n++;
    var b=el('button',{type:'button'},[t.image?el('img',{src:t.image,alt:'',loading:'lazy',width:'380',height:'190'}):el('i'),el('span',{text:t.subject},[])]);if(t.topic)b.lastChild.appendChild(el('small',{text:t.topic}));
    b.addEventListener('click',function(){dlg.close();if(mode==='tpl'){dirty=false;location.href=D.self+'?t='+t.id}else done(t)});grid.appendChild(b)});
  if(!n)grid.appendChild(el('p',{text:'No hay ninguna con esa búsqueda.'}))}
function gallery(m,fn){mode=m;done=fn;dlg.querySelector('header b').textContent=m==='tpl'?'Empezar desde una plantilla':'Elige una imagen';find.value='';topic.value='';find.placeholder=m==='tpl'?'Buscar por asunto':'Buscar por el asunto del email';fill();dlg.showModal();find.focus()}
find.addEventListener('input',fill);topic.addEventListener('change',fill);dlg.addEventListener('click',function(e){if(e.target===dlg||e.target.closest('[data-x]'))dlg.close()});
var tplBtn=document.getElementById('ed-tpl');if(tplBtn)tplBtn.addEventListener('click',function(){gallery('tpl')});

// ----- Arranque -----
blocks=parse(D.body);if(D.autoVideo){}else if(D.video){var vb=blocks.filter(function(b){return b.t==='video'})[0];if(vb)vb.id=D.video;else blocks.push({t:'video',id:D.video})}else blocks=blocks.filter(function(b){return b.t!=='video'});
[F.subject,F.preheader].forEach(function(x){x.addEventListener('input',changed)});
[].forEach.call(document.querySelectorAll('.ed-seg button'),function(x){x.addEventListener('click',function(){[].forEach.call(x.parentNode.children,function(y){y.setAttribute('aria-pressed',y===x)});document.querySelector('.ed-frame').classList.toggle('m',x.dataset.w==='m')})});
form.addEventListener('submit',function(e){sync();if(!F.body.value){e.preventDefault();var n=document.getElementById('ed-count');n.textContent='Añade algún bloque con contenido antes de guardar.';return}dirty=false});
window.addEventListener('beforeunload',function(e){if(dirty){e.preventDefault();e.returnValue=''}});
paintHero();draw();first=[fresh(),videoId()];root.hidden=false;refresh();if(D.fresh_start)dirty=true;
})();`.replace('__BLOCKS__', () => BLOCKS_JS);

/** Quien tenga fijado o guardado el enlace antiguo (/admin/emails#escribir) llega al editor. */
export const OLD_WRITE_JS = `if(location.hash==='#escribir')location.replace('${EDITOR}');`;

const ICONS = {
  p: '<path d="M5 6h14M5 12h14M5 18h9"/>', h: '<path d="M6 5v14M18 5v14M6 12h12"/>', ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  btn: '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M9 12h6"/>', img: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>', box: '<path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.3l6-.7z"/>', hr: '<path d="M4 12h16"/>',
  hi: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
  up: '<path d="M6 14l6-6 6 6"/>', down: '<path d="M6 10l6 6 6-6"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  prev: '<path d="M14 6l-6 6 6 6"/>', next: '<path d="M10 6l6 6-6 6"/>'
};
const svg = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

// La tira de bloques: [clave, icono, nombre, bloque nuevo, solo uno por email]
const STRIP = [
  ['p', 'p', 'Texto', { t: 'p', text: '' }],
  ['hi', 'hi', 'Saludo con su nombre', { t: 'p', text: 'Hola, {nombre}:' }],
  ['h', 'h', 'Título', { t: 'h', text: '' }],
  ['ul', 'ul', 'Lista', { t: 'ul', text: '' }],
  ['btn', 'btn', 'Botón', { t: 'btn', label: '', url: '' }],
  ['join', 'btn', 'Botón «Hazte miembro»', { t: 'btn', label: 'Hazte miembro', url: JOIN_URL }],
  ['guide', 'btn', 'Botón de la guía', { t: 'btn', label: 'Descargar la guía', url: GUIDE_URL }],
  ['video', 'video', 'Vídeo', { t: 'video' }, 'video'],
  ['img', 'img', 'Imagen', { t: 'img', alt: '', url: '' }],
  ['box', 'box', 'Recuadro «Hazte miembro»', { t: 'box' }, 'box'],
  ['hr', 'hr', 'Línea', { t: 'hr' }]
];

/** De dónde se vino a editar una plantilla (la lista, con sus filtros y su página), para volver allí. Solo direcciones de esa lista. */
export const tplBack = (v) => /^\/admin\/emails\/templates(\?[\w=&%.+-]{0,300})?$/.test(String(v || '')) ? String(v) : TPL;
const TPL = '/admin/emails/templates';

export function makeEditorAdmin({ esc, num, flashBox, field, getCampaign, getTemplate, fillTemplate, renderTemplate, framed, AUDIENCES, CAN_RECEIVE }) {
  async function view(pool, ctx) {
    const [aud, videos, tpl, edit, base] = await Promise.all([
      pool.query(`SELECT count(*)::int "all", count(*) FILTER (WHERE 'curso' = ANY(interests))::int curso FROM subscribers s WHERE ${CAN_RECEIVE}`),
      pool.query(`SELECT youtube_id, title FROM videos WHERE NOT hidden AND yt_public AND NOT is_scheduled AND NOT is_short ORDER BY published_at DESC LIMIT 60`),
      pool.query(`SELECT id, subject, topic, image FROM email_templates WHERE NOT discarded ORDER BY position, id`),
      ctx.query.id ? getCampaign(pool, ctx.query.id) : null,
      ctx.query.t ? getTemplate(pool, ctx.query.t) : null
    ]);
    // Editar una plantilla en su sitio: se abre su texto tal cual, con sus marcas, y se guarda sobre ella.
    const own = ctx.query.tpl ? await getTemplate(pool, ctx.query.tpl) : null;
    if (ctx.query.tpl && !own) return `${head('Esa plantilla no existe', { back: [TPL, 'Plantillas'] })}`;
    const back = tplBack(ctx.query.back);
    if (edit && edit.status !== 'draft') return `${head('Ese email ya se envió', { back: [BACK, 'Envíos'], sub: 'Un email enviado no se puede cambiar.' })}`;
    const from = !edit && base ? (await fillTemplate(pool, base)).mail : null;
    const c = own || edit || (from && { ...from, audience: 'all' }) || { subject: '', preheader: '', body: '', image: null, youtube_id: null, audience: 'all' };
    const n = aud.rows[0];
    const topics = [...new Set(tpl.rows.map(t => t.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const data = {
      body: c.body, video: c.youtube_id || '', limit: LIMIT, self: EDITOR, watch: youtubeUrl(''), fresh_start: Boolean(from), tpl: Boolean(own), autoVideo: autoVideo(own), lockHero: lockedImage(own),
      videos: videos.rows.map(v => [v.youtube_id, v.title]),
      links: [['Hazte miembro', JOIN_URL, 'Hazte miembro'], ['Descargar la guía', GUIDE_URL, 'Descargar la guía']],
      templates: tpl.rows.map(t => ({ id: Number(t.id), subject: t.subject, topic: t.topic || '', image: cleanImage(t.image)?.startsWith('/') ? t.image : '' })),
      fresh: Object.fromEntries(STRIP.map(([k, , , b]) => [k, JSON.stringify(b)])),
      icons: Object.fromEntries(Object.keys(ICONS).map(k => [k, svg(k)]))
    };
    const hidden = (name, value) => `<input type="hidden" name="${name}" value="${esc(value ?? '')}">`;
    const code = (s) => `<code>${s}</code>`;
    const marks = own && [`${code('{nombre}')} pone el nombre de cada persona`,
      own.yearly && `${code('{año}')} el año del envío y ${code('{año_nuevo}')} el siguiente`, own.yearly && `lo escrito entre ${code('{solo 2026}')} y ${code('{/solo}')} sale solo si se envía ese año`,
      autoVideo(own) && `${code('{titulo}')}, ${code('{resumen}')} y ${code('{puntos}')} salen de la descripción del vídeo en YouTube`,
      own.kind === 'unica' && `${code('{suscriptores}')} son los del canal, a la centena de abajo`].filter(Boolean);
    const top = own ? head('Editar plantilla', { back: [back, 'Plantillas'], sub: 'Lo montas por bloques y ves al lado el email tal como llegará. Los cambios valen para los próximos envíos.' })
      : head(edit ? 'Editar borrador' : 'Escribir un email', { back: [BACK, 'Envíos'], sub: 'Lo montas por bloques y ves al lado el email tal como llegará.', actions: `<button type="button" class="sec" id="ed-tpl">Empezar desde una plantilla</button>` });
    return `${top}${flashBox(ctx.query)}
<noscript><div class="flash err">El editor necesita JavaScript.</div></noscript>
<div class="ed" id="ed" hidden data-ed="${esc(JSON.stringify(data))}">
<form class="ed-l" id="ed-form" method="post" action="/admin/emails/${own ? 'template-save' : 'save'}">${field(ctx, own?.id || edit?.id)}${hidden('from', 'editor')}${own ? hidden('back', back) : ''}${hidden('body', c.body)}${hidden('image', c.image)}${hidden('youtube_id', c.youtube_id)}
  <div class="card" data-loose><label for="es">Asunto</label><input id="es" name="subject" required maxlength="150" value="${esc(c.subject)}">
    <label for="ep">Texto de vista previa (opcional, sale junto al asunto)</label><input id="ep" name="preheader" maxlength="150" value="${esc(c.preheader)}"></div>
  <div class="card" data-loose><div class="ed-h">Imagen de arriba <span class="mut">opcional</span></div>
    <div class="ed-hero" id="ed-hero"><div class="th"></div><div><div class="do"><button type="button" class="sec" data-pick>Elegir imagen</button><button type="button" class="sec" data-off hidden>Quitar</button></div>
    <p class="ed-note" style="margin-top:8px">${lockedImage(own) ? 'La imagen de este email va con su tipo y no se cambia aquí.' : 'Va a todo el ancho, encima del texto.'}</p></div></div></div>
  <div class="card" data-loose><div class="ed-h">Contenido</div>${marks ? `<p class="ed-note" style="margin:0 0 12px">Marcas que se rellenan solas: ${marks.join(' · ')}. Déjalas escritas tal cual.</p>` : ''}<div id="ed-blocks"></div>
    <div class="ed-add"><div class="ed-h">Añadir un bloque <span class="mut">se pone debajo del que tengas marcado</span></div>
    <div class="ed-car"><button type="button" class="sec" data-slide="-1" aria-label="Ver bloques anteriores">${svg('prev')}</button>
      <div class="ed-strip" id="ed-strip">${STRIP.map(([k, ic, label, , once]) => `<button type="button" data-add="${k}"${once ? ` data-once="${once}"` : ''}>${svg(ic)}${esc(label)}</button>`).join('')}</div>
      <button type="button" class="sec" data-slide="1" aria-label="Ver más bloques">${svg('next')}</button></div></div></div>
  ${own ? `<div class="card" data-loose><p class="ed-note" style="margin:0 0 14px">Guardar no envía nada ni cambia si está aprobada. La despedida y el enlace de baja se añaden solos.</p>
    <div class="ed-end"><button name="then" value="">Guardar plantilla</button><button class="sec" name="then" value="test">Guardar y enviarme una prueba</button><span class="ed-count" id="ed-count" role="status"></span></div></div>` : `<div class="card" data-loose><label for="ea">Para quién</label><select id="ea" name="audience">${Object.entries(AUDIENCES).map(([k, l]) => `<option value="${k}"${k === c.audience ? ' selected' : ''}>${l} (${num(n[k])})</option>`).join('')}</select>
    <p class="ed-note" style="margin:10px 0 14px">Guardar no envía nada. El enlace de baja se añade solo. Se envía desde la lista de Envíos.</p>
    <div class="ed-end"><button name="then" value="">Guardar borrador</button><button class="sec" name="then" value="test">Guardar y enviarme una prueba</button><span class="ed-count" id="ed-count" role="status"></span></div></div>`}
</form>
<div class="ed-r"><div class="ed-bar"><b>Así llegará</b><div class="ed-seg" role="group" aria-label="Tamaño de la vista previa"><button type="button" data-w="d" aria-pressed="true">Ordenador</button><button type="button" data-w="m" aria-pressed="false">Móvil</button></div></div>
  <div class="ed-inbox"><img src="/logo-emblem.png" alt=""><div><b>Capa Cero 3D</b><span id="ed-in-s"></span><span id="ed-in-p"></span></div></div>
  <div class="ed-frame"><iframe name="edpv0" title="Vista previa del email" class="on"></iframe><iframe name="edpv1" title="Vista previa del email"></iframe></div></div>
</div>
<form id="ed-pv" method="post" action="/admin/emails/render" target="edpv1" hidden>${field(ctx, own ? 0 : edit?.id)}${own ? hidden('tpl', own.id) : ''}${['subject', 'preheader', 'body', 'image', 'youtube_id'].map(k => hidden(k, '')).join('')}</form>
<dialog class="ed-dlg" id="ed-gal"><header><b></b><input type="search" aria-label="Buscar"><select aria-label="Tema"><option value="">Todos los temas</option>${topics.map(t => `<option>${esc(t)}</option>`).join('')}</select><button type="button" class="sec" data-x>Cerrar</button></header><div class="ed-grid"></div></dialog>`;
  }

  // El asunto ya relleno viaja en el título de la vista previa, para enseñarlo encima como se verá en la bandeja de entrada.
  const titled = (mail) => mail.html.replace('<head>', `<head><title>${esc(mail.subject)}</title>`);
  /** La vista previa del editor: el email montado con lo que hay escrito ahora mismo, sin guardar nada. Enlaces y baja de prueba. */
  async function render(pool, ctx, res) {
    const b = ctx.body || {};
    const own = b.tpl ? await getTemplate(pool, b.tpl) : null;
    if (own) { // una plantilla: con sus marcas rellenas como al enviarla (vídeo, año, cifra) y su recuadro de miembros
      const t = { ...own, subject: oneLine(b.subject, 150), preheader: oneLine(b.preheader, 150), body: String(b.body || '').replace(/\r\n?/g, '\n').slice(0, LIMIT), image: lockedImage(own) ? own.image : cleanImage(b.image), youtube_id: autoVideo(own) ? own.youtube_id : cleanVideo(b.youtube_id) };
      return framed(res, titled(await renderTemplate(pool, t)));
    }
    const saved = b.id ? await getCampaign(pool, b.id) : null;
    const c = { subject: oneLine(b.subject, 150), preheader: oneLine(b.preheader, 150), body: String(b.body || '').replace(/\r\n?/g, '\n').slice(0, LIMIT), image: cleanImage(b.image), youtube_id: cleanVideo(b.youtube_id) };
    const members = Boolean(saved && (saved.kind !== 'manual' || saved.template_id)) && (await getConfig(pool)).members;
    const mail = campaignEmail(c, await campaignVideo(pool, c.youtube_id), unsubUrl(TEST_ID), { name: 'Alfonso', delivery: TEST_ID, members });
    return framed(res, titled(mail));
  }

  return { view, render };
}
