/* Ricettario di famiglia — app statica per GitHub Pages.
 * Le ricette sono condivise tra i telefoni con Firebase (lo stesso progetto di MenuCasa):
 * accesso anonimo + Firestore, sotto families/<codice famiglia>/ricette.
 * Senza codice famiglia l'app mostra in sola lettura le ricette di partenza (ricette.json).
 */
{
const CATS=['Antipasti','Primi','Secondi','Contorni','Pizza e focacce','Pane','Dolci','Salse','Bevande','Altro'];
const OLD={'Pane e lievitati':'Pane'};
const COL={Antipasti:'#3f8f5a',Primi:'#e08a1e',Secondi:'#a5372a',Contorni:'#5e9a2e','Pizza e focacce':'#d9541e',Pane:'#a8742f',Dolci:'#c9527a',Salse:'#c9301f',Bevande:'#2f7fae',Altro:'#7a6a60'};
const FB_VER='10.12.2';
const LS='ricettario.v2';

const $=s=>document.querySelector(s);
const app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lines=t=>String(t||'').split('\n').map(s=>s.trim()).filter(Boolean);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const fmt=m=>{m=+m||0;if(!m)return'';const h=Math.floor(m/60),r=m%60;return h?`${h} h${r?' '+r+' min':''}`:`${r} min`};
const isSec=t=>/:\s*$/.test(t);
const yieldTxt=(n,r)=>`${n} ${r.yieldUnit}`;
const thumbOk=u=>typeof u==='string'&&u.startsWith('data:image/');

// ---------- stato locale (solo su questo telefono) ----------
let S={family:'',cache:[]};
try{S={...S,...JSON.parse(localStorage.getItem(LS)||'{}')}}catch{}
const saveLocal=()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch{}};

let recipes=[],starter=[],loaded=false,loadErr='',filt={q:'',cat:''};
const canWrite=()=>!!S.family&&Sync.on;

function norm(id,d){return{id,title:String(d.title||'Senza titolo'),category:CATS.includes(d.category)?d.category:OLD[d.category]||'Altro',
  servings:+d.servings||4,yieldUnit:String(d.yieldUnit||'porzioni'),prepTime:+d.prepTime||0,cookTime:+d.cookTime||0,difficulty:String(d.difficulty||'Facile'),
  ingredients:Array.isArray(d.ingredients)?d.ingredients.map(String):[],steps:Array.isArray(d.steps)?d.steps.map(String):[],
  tags:Array.isArray(d.tags)?d.tags.map(String):[],thumb:thumbOk(d.thumb)?d.thumb:'',hasPhoto:!!d.hasPhoto,
  source:String(d.source||''),notes:String(d.notes||''),author:String(d.author||''),favorite:!!d.favorite,
  createdAt:String(d.createdAt||''),updatedAt:String(d.updatedAt||'')}}

function toast(m){document.querySelectorAll('.toast').forEach(x=>x.remove());const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.append(t);setTimeout(()=>t.remove(),2600)}
function ask(msg,yes,ok){const m=document.createElement('div');m.className='modal';
  m.innerHTML=`<div role="dialog" aria-modal="true"><p>${esc(msg)}</p><div class="tools"><button class="btn" data-a="no">Annulla</button><button class="btn main" data-a="yes">${esc(yes)}</button></div></div>`;
  m.onclick=e=>{const a=e.target.dataset.a;if(e.target===m||a==='no')m.remove();if(a==='yes'){m.remove();ok()}};
  document.body.append(m);m.querySelector('[data-a=no]').focus()}

// quantità scalate: "200 g", "1/2", "1 1/2", "1,5"
function scale(t,f){if(f===1)return null;const m=t.match(/^\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(.*)$/);if(!m)return null;
  const n=m[1].trim().split(/\s+/).reduce((a,p)=>{if(p.includes('/')){const[x,y]=p.split('/');return a+x/y}return a+ +p.replace(',','.')},0)*f;
  return[String(n>=10?Math.round(n):Math.round(n*100)/100).replace('.',','),m[2]]}

// ---------- codice famiglia (stesso formato di MenuCasa) ----------
const ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(){const a=new Uint32Array(12);crypto.getRandomValues(a);const s=[...a].map(n=>ALPHA[n%ALPHA.length]).join('');return`${s.slice(0,4)}-${s.slice(4,8)}-${s.slice(8,12)}`}
const normCode=c=>(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/(.{4})(?=.)/g,'$1-');
const familyLink=()=>`${location.origin}${location.pathname}#famiglia=${S.family}`;

// ---------- sincronizzazione Firebase ----------
const Sync={
  on:false,state:'off',fs:null,db:null,col:null,unsub:null,
  get available(){return!!window.RC_FIREBASE},
  async start(){
    if(!this.available||!S.family||this.on)return;
    this.set('connecting');
    try{
      const base=`https://www.gstatic.com/firebasejs/${FB_VER}`;
      const[{initializeApp,getApps},auth,fs]=await Promise.all([import(`${base}/firebase-app.js`),import(`${base}/firebase-auth.js`),import(`${base}/firebase-firestore.js`)]);
      const fb=getApps()[0]||initializeApp(window.RC_FIREBASE);
      await auth.signInAnonymously(auth.getAuth(fb));
      let db;try{db=fs.initializeFirestore(fb,{localCache:fs.persistentLocalCache()})}catch{db=fs.getFirestore(fb)}
      Object.assign(this,{fs,db,col:fs.collection(db,'families',S.family,'ricette'),on:true});
      this.unsub=fs.onSnapshot(this.col,{includeMetadataChanges:true},q=>{
        recipes=q.docs.map(d=>norm(d.id,d.data()));
        loaded=true;loadErr='';
        this.set(q.metadata.fromCache?'offline':'ok');
        S.cache=recipes;saveLocal();
        refresh();
      },e=>{console.error(e);this.set('error');loaded=true;loadErr='Le ricette condivise non sono raggiungibili.';refresh()});
    }catch(e){console.error(e);this.on=false;this.set('error');loaded=true;refresh()}
  },
  stop(){this.unsub?.();this.unsub=null;this.on=false;this.set('off')},
  set(s){this.state=s;const el=$('#sync');if(el)paintSync(el)},
  ref(id){return this.fs.doc(this.col,id)},
  photoRef(id){return this.fs.doc(this.db,'families',S.family,'foto',id)},
  save(r){const{id,...b}=r;return this.fs.setDoc(this.ref(id),b)},
  async del(id){await this.fs.deleteDoc(this.ref(id));await this.fs.deleteDoc(this.photoRef(id))},
  savePhoto(id,data){return data?this.fs.setDoc(this.photoRef(id),{data}):this.fs.deleteDoc(this.photoRef(id))},
  async photo(id){try{const s=await this.fs.getDoc(this.photoRef(id));const d=s.exists()&&s.data().data;return thumbOk(d)?d:''}catch{return''}},
  async addMany(list){
    for(let i=0;i<list.length;i+=400){const b=this.fs.writeBatch(this.db);
      list.slice(i,i+400).forEach(r=>{const{id,...x}=r;b.set(this.ref(id),x)});await b.commit()}
  }
};
const SYNC_TXT={off:['#999','Non collegato: si vedono solo le ricette di partenza'],connecting:['#e0a020','Collegamento…'],ok:['#3f9a4a','Sincronizzato con la famiglia'],offline:['#e0a020','Offline: le modifiche partiranno appena torna la rete'],error:['#c9301f','Errore di collegamento']};
function paintSync(el){const[c,t]=SYNC_TXT[Sync.state]||SYNC_TXT.off;el.style.setProperty('--c',c);el.textContent=t}

// ---------- schermo sempre acceso ----------
// Prima il Wake Lock del browser; se manca, un video muto minuscolo in loop
// (tecnica e video da NoSleep.js di Rich Tibbett, licenza MIT).
const NOSLEEP_MP4='data:video/mp4;base64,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';
const awake={on:false,lock:null,video:null};
async function lockScreen(){
  try{if('wakeLock' in navigator){awake.lock=await navigator.wakeLock.request('screen');return true}}catch{}
  try{
    if(!awake.video){const v=document.createElement('video');v.muted=true;v.loop=true;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('aria-hidden','true');
      v.style.cssText='position:fixed;bottom:0;left:0;width:1px;height:1px;opacity:.01;pointer-events:none';v.src=NOSLEEP_MP4;document.body.append(v);awake.video=v}
    await awake.video.play();return true}catch{return false}
}
const paintAwake=()=>document.querySelectorAll('[data-awake]').forEach(b=>{b.setAttribute('aria-pressed',awake.on);b.title='Schermo sempre acceso: '+(awake.on?'attivo':'spento')});
document.addEventListener('click',async e=>{
  if(!e.target.closest('[data-awake]'))return;
  if(awake.on){awake.on=false;try{await awake.lock?.release()}catch{}awake.lock=null;awake.video?.pause();paintAwake();toast('Lo schermo può spegnersi di nuovo');return}
  if(await lockScreen()){awake.on=true;paintAwake();toast('Lo schermo resterà acceso')}else toast('Questo telefono non permette di tenere lo schermo acceso')
});
document.addEventListener('visibilitychange',()=>{if(awake.on&&document.visibilityState==='visible')lockScreen()});

// ---------- routing (#nuova, #r-ID, #modifica-ID, #famiglia) ----------
function route(){
  const h=location.hash.slice(1);
  $('#listhead').hidden=!!h;
  $('#fab').hidden=!!h||!canWrite();
  $('#add-top').hidden=!canWrite()||h==='nuova';
  if(h==='famiglia')return family();
  if(h==='nuova')return canWrite()?form():list();
  if(h.startsWith('modifica-'))return canWrite()?form(h.slice(9)):detail(h.slice(9));
  if(h.startsWith('r-'))return detail(h.slice(2));
  list();
}
// ridisegna dopo nuovi dati, senza disturbare un modulo aperto
function refresh(){
  if($('#f')||document.querySelector('.modal'))return;
  const h=location.hash.slice(1);
  if(h.startsWith('r-')){const y=scrollY;route();scrollTo(0,y)}else route();
}
addEventListener('hashchange',()=>{if(location.hash.startsWith('#famiglia='))return joinFromLink();scrollTo(0,0);route()});
$('#home').onclick=()=>{location.hash=''};
$('#fab').onclick=()=>{location.hash='nuova'};
const all=()=>S.family?recipes:starter;

// ---------- elenco ----------
function chips(){
  const used=CATS.filter(c=>all().some(r=>r.category===c));
  const opts=[['','Tutte'],['*','Preferite'],...used.map(c=>[c,c])];
  $('#chips').innerHTML=opts.map(([v,l])=>`<button data-c="${esc(v)}" aria-pressed="${filt.cat===v}">${esc(l)}</button>`).join('');
}
$('#chips').onclick=e=>{const b=e.target.closest('button');if(!b)return;filt.cat=b.dataset.c;chips();grid()};
$('#q').oninput=e=>{filt.q=e.target.value;grid()};

const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const hay=r=>fold([r.title,r.category,r.author,r.source,r.notes,...r.tags,...r.ingredients,...r.steps].join(' '));
function shown(){const q=fold(filt.q.trim());
  return all().filter(r=>!filt.cat||(filt.cat==='*'?r.favorite:r.category===filt.cat))
    .filter(r=>!q||q.split(/\s+/).every(w=>hay(r).includes(w)))
    .sort((a,b)=>a.title.localeCompare(b.title,'it'))}

function list(){
  chips();
  const banner=!S.family?`<div class="banner"><p><b>Ricette di partenza, in sola lettura.</b> Collega la famiglia (anche con lo stesso codice di MenuCasa) per aggiungere, modificare e condividere le ricette.</p><a class="btn main" href="#famiglia">Collega la famiglia</a></div>`
    :(loaded&&!recipes.length&&Sync.state==='ok'?`<div class="banner"><p><b>Il ricettario di famiglia è vuoto.</b> Vuoi caricare le ${starter.length} ricette di partenza?</p><button class="btn main" id="seed">Carica le ricette</button></div>`:'');
  app.innerHTML=`${banner}<p class="sync" id="sync"></p><p class="status" id="st"></p><section class="grid" id="grid"></section>`;
  paintSync($('#sync'));
  $('#seed')&&($('#seed').onclick=seed);
  grid();
}
function grid(){
  const g=$('#grid');if(!g)return;
  const st=$('#st'),L=shown(),N=all().length;
  if(S.family&&!loaded){st.textContent=loadErr||'Caricamento delle ricette…';g.innerHTML='';return}
  st.textContent=loadErr||`${L.length} ${L.length===1?'ricetta':'ricette'}${L.length!==N?' su '+N:''}`;
  if(!N){g.innerHTML=`<div class="empty"><h2>Nessuna ricetta</h2>${canWrite()?'<a class="btn main" href="#nuova">+ Nuova ricetta</a>':''}</div>`;return}
  if(!L.length){g.innerHTML='<p class="empty">Nessuna ricetta corrisponde alla ricerca.</p>';return}
  const row=r=>{const t=r.prepTime+r.cookTime;return`<button class="card" data-id="${esc(r.id)}">
    <span class="thumb" style="--c:${COL[r.category]};${r.thumb?`background-image:url('${esc(r.thumb)}')`:''}">${r.thumb?'':esc(r.title[0]||'')}</span>
    <span class="tx"><b>${esc(r.title)}</b><span class="meta">${filt.q.trim()||filt.cat==='*'?`<span>${esc(r.category)}</span>`:''}${t?`<span>${fmt(t)}</span>`:''}<span>${esc(yieldTxt(r.servings,r))}</span></span></span>
    ${r.favorite?'<span class="fav" aria-label="Preferita">★</span>':''}</button>`};
  // senza ricerca né filtro: raggruppate per categoria
  if(!filt.q.trim()&&!filt.cat){
    g.innerHTML=CATS.map(c=>{const rs=L.filter(r=>r.category===c);return rs.length?`<h3 class="group">${esc(c)} <small>${rs.length}</small></h3>${rs.map(row).join('')}`:''}).join('');
  }else g.innerHTML=L.map(row).join('');
}
app.addEventListener('click',e=>{const c=e.target.closest('.card');if(c)location.hash='r-'+c.dataset.id});

async function seed(){
  const have=new Set(recipes.map(r=>r.id));
  const add=starter.filter(r=>!have.has(r.id));
  if(!add.length){toast('Le ricette di partenza ci sono già tutte');return}
  try{await Sync.addMany(add);toast(`Caricate ${add.length} ricette`)}catch(e){console.error(e);toast('Caricamento non riuscito')}
}

// ---------- dettaglio ----------
let cur=null;
function detail(id){
  const r=all().find(x=>x.id===id);
  if(!r){app.innerHTML=(loaded||!S.family)?'<p class="empty">Ricetta non trovata. <a href="#">Torna all\'elenco</a></p>':'<p class="status">Caricamento…</p>';return}
  const keep=cur&&cur.id===id?cur:{id,serv:r.servings,ing:new Set(),st:new Set(),photo:null};cur=keep;
  const w=canWrite();
  const cover=keep.photo||r.thumb;
  app.innerHTML=`<article class="detail">
    ${cover?`<img class="cover" id="cover" src="${esc(cover)}" alt="">`:`<div class="cover ph" style="--c:${COL[r.category]}">${esc(r.title[0]||'')}</div>`}
    <div class="dhead"><h2>${esc(r.title)}</h2><button class="star" id="fav" aria-label="Preferita" aria-pressed="${r.favorite}" ${w?'':'disabled'}>${r.favorite?'★':'☆'}</button></div>
    <div class="meta"><span>${esc(r.category)}</span><span>${esc(r.difficulty)}</span>
      ${r.prepTime?`<span>Preparazione ${fmt(r.prepTime)}</span>`:''}${r.cookTime?`<span>Cottura ${fmt(r.cookTime)}</span>`:''}
      ${r.author?`<span>Aggiunta da ${esc(r.author)}</span>`:''}</div>
    ${r.tags.length?`<div class="tags">${r.tags.map(x=>`<span class="tag">${esc(x)}</span>`).join('')}</div>`:''}
    <div class="tools"><a class="btn" href="#">← Elenco</a><button class="btn" id="print">Stampa</button>${w?`<a class="btn" href="#modifica-${esc(r.id)}">Modifica</a><button class="btn warn" id="del">Elimina</button>`:''}</div>
    <div class="cols">
      <section><h3>Ingredienti</h3>
        <div class="serv"><span id="su"></span> <button class="btn sm" id="less" aria-label="Diminuisci">−</button><b id="sv"></b><button class="btn sm" id="more" aria-label="Aumenta">+</button></div>
        <ul class="ing" id="ing"></ul></section>
      <section><h3>Procedimento</h3>${r.steps.length?'<p class="hint">Tocca un passaggio per segnarlo come fatto.</p>':'<p class="hint">Procedimento non ancora scritto.</p>'}
        <ol class="steps" id="steps">${r.steps.map((s,i)=>isSec(s)?`<li class="sec">${esc(s.replace(/:\s*$/,''))}</li>`:`<li data-i="${i}" class="${keep.st.has(i)?'done':''}">${esc(s)}</li>`).join('')}</ol>
        ${r.notes?`<h3 style="margin-top:22px">Note</h3><div class="notes">${esc(r.notes)}</div>`:''}
        ${r.source?`<p class="hint" style="margin-top:14px">Fonte: ${/^https:\/\//.test(r.source)?`<a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(r.source)}</a>`:esc(r.source)}</p>`:''}
      </section></div></article>`;
  const drawIng=()=>{const f=keep.serv/r.servings;$('#sv').textContent=keep.serv;$('#su').textContent=r.yieldUnit.charAt(0).toUpperCase()+r.yieldUnit.slice(1);
    $('#ing').innerHTML=r.ingredients.map((t,i)=>{if(isSec(t))return`<li class="sec">${esc(t.replace(/:\s*$/,''))}</li>`;const s=scale(t,f);
      return`<li><label><input type="checkbox" data-i="${i}" ${keep.ing.has(i)?'checked':''}><span>${s?`<span class="q">${esc(s[0])}</span>${esc(s[1])}`:esc(t)}</span></label></li>`}).join('')};
  drawIng();
  $('#less').onclick=()=>{if(keep.serv>1){keep.serv--;drawIng()}};
  $('#more').onclick=()=>{keep.serv++;drawIng()};
  $('#print').onclick=()=>print();
  $('#ing').onchange=e=>{const i=+e.target.dataset.i;e.target.checked?keep.ing.add(i):keep.ing.delete(i)};
  $('#steps').onclick=e=>{const li=e.target.closest('li');if(!li||li.classList.contains('sec'))return;const i=+li.dataset.i;keep.st.has(i)?keep.st.delete(i):keep.st.add(i);li.classList.toggle('done')};
  // foto grande, caricata a parte
  if(r.hasPhoto&&!keep.photo&&Sync.on)Sync.photo(r.id).then(p=>{if(p&&cur===keep){keep.photo=p;const c=$('#cover');if(c)c.src=p}});
  if(w){
    $('#fav').onclick=()=>Sync.save({...r,favorite:!r.favorite}).catch(()=>toast('Non salvato, riprova'));
    $('#del').onclick=()=>ask(`Eliminare "${r.title}" dal ricettario?`,'Elimina',()=>{
      Sync.del(r.id).catch(()=>toast('Non è stato possibile eliminarla'));toast('Ricetta eliminata');location.hash=''});
  }
}

// ---------- nuova / modifica ----------
const F=['title','category','difficulty','servings','yieldUnit','prepTime','cookTime','ingredients','steps','tags','author','source','notes'];
let photo=null; // null = invariata; {thumb,full} = nuova; {thumb:'',full:''} = tolta
function form(id){
  const ex=id?recipes.find(x=>x.id===id):null;
  if(id&&!ex){app.innerHTML=loaded?'<p class="empty">Ricetta non trovata.</p>':'<p class="status">Caricamento…</p>';return}
  const r=ex||norm('',{});
  photo=null;
  app.innerHTML=`<form id="f" autocomplete="off" novalidate>
    <h2>${ex?'Modifica ricetta':'Nuova ricetta'}</h2>
    ${ex?'':`<details class="paste" id="paste" ${shared?'open':''}><summary>Incolla una ricetta da Instagram o da un sito</summary>
      <p class="hint" id="pastemsg">Copia il testo della ricetta (su Instagram la descrizione del post), incollalo qui e tocca <b>Compila i campi</b>. Poi controlla prima di salvare.</p>
      <textarea id="pastetext" aria-label="Testo della ricetta" placeholder="Incolla qui il testo della ricetta…"></textarea>
      <div class="inline"><button type="button" class="btn" id="clip">Incolla dagli appunti</button><button type="button" class="btn main" id="fill">Compila i campi</button>
      <a class="btn" id="openpost" target="_blank" rel="noopener" hidden>Apri il post</a></div></details>`}
    <label>Titolo<input id="title" required value="${esc(ex?r.title:'')}" placeholder="Es. Lasagne della nonna"></label>
    <div class="row">
      <label>Categoria<select id="category">${CATS.map(c=>`<option ${c===r.category?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
      <label>Difficoltà<select id="difficulty">${['Facile','Media','Difficile'].map(d=>`<option ${d===r.difficulty?'selected':''}>${d}</option>`).join('')}</select></label>
      <label>Quantità <small>resa</small><input id="servings" type="number" inputmode="numeric" min="1" value="${r.servings}"></label>
      <label>Unità <small>porzioni, pezzi, pagnotte…</small><input id="yieldUnit" value="${esc(r.yieldUnit)}"></label>
      <label>Preparazione <small>minuti</small><input id="prepTime" type="number" inputmode="numeric" min="0" value="${r.prepTime||''}"></label>
      <label>Cottura <small>minuti</small><input id="cookTime" type="number" inputmode="numeric" min="0" value="${r.cookTime||''}"></label>
    </div>
    <div><b style="font-size:15px">Foto</b><div class="photo" style="margin-top:6px">
      <img id="pimg" alt="" ${r.thumb?`src="${esc(r.thumb)}"`:'hidden'}>
      <span class="btn"><span id="plbl">${r.thumb?'Cambia foto':'Aggiungi foto'}</span><input type="file" id="pfile" accept="image/*"></span>
      <button type="button" class="btn warn" id="prm" ${r.thumb?'':'hidden'}>Togli foto</button>
    </div></div>
    <label>Ingredienti <small>Uno per riga, con la quantità all'inizio (es. "200 g farina"): così si ricalcolano le dosi. Una riga che finisce con ":" diventa un sottotitolo (es. "Per il sugo:")</small>
      <textarea id="ingredients">${esc(r.ingredients.join('\n'))}</textarea></label>
    <label>Procedimento <small>Un passaggio per riga; "Cottura:" diventa un sottotitolo</small><textarea id="steps">${esc(r.steps.join('\n'))}</textarea></label>
    <div class="row">
      <label>Tag <small>separati da virgola</small><input id="tags" value="${esc(r.tags.join(', '))}" placeholder="vegetariano, veloce, natale"></label>
      <label>Aggiunta da<input id="author" value="${esc(r.author)}"></label>
    </div>
    <label>Fonte <small>libro, sito, persona…</small><input id="source" value="${esc(r.source)}"></label>
    <label>Note<textarea id="notes" style="min-height:90px">${esc(r.notes)}</textarea></label>
    <div class="actions"><a class="btn" href="${ex?'#r-'+esc(r.id):'#'}">Annulla</a><button class="btn main" id="savebtn">Salva ricetta</button></div>
  </form>`;
  const draftKey='ricettario.draft.'+(ex?r.id:'nuova');
  try{const d=JSON.parse(sessionStorage.getItem(draftKey)||'null');if(d)F.forEach(k=>{if(k in d)$('#'+k).value=d[k]})}catch{}
  $('#f').oninput=()=>{try{sessionStorage.setItem(draftKey,JSON.stringify(Object.fromEntries(F.map(k=>[k,$('#'+k).value]))))}catch{}};
  $('#pfile').onchange=upload;
  if(!ex)setupPaste();
  $('#prm').onclick=()=>{photo={thumb:'',full:''};showPhoto('')};
  $('#f').onsubmit=e=>{e.preventDefault();
    const v=Object.fromEntries(F.map(k=>[k,$('#'+k).value]));
    if(!v.title.trim()){toast('Scrivi il titolo della ricetta');$('#title').focus();return}
    const now=new Date().toISOString(),id=ex?r.id:uid();
    const data=norm(id,{...r,...v,title:v.title.trim(),yieldUnit:v.yieldUnit.trim()||'porzioni',ingredients:lines(v.ingredients),steps:lines(v.steps),
      tags:v.tags.split(',').map(t=>t.trim().toLowerCase()).filter(Boolean),author:v.author.trim(),source:v.source.trim(),notes:v.notes.trim(),
      thumb:photo?photo.thumb:r.thumb,hasPhoto:photo?!!photo.full:r.hasPhoto,createdAt:r.createdAt||now,updatedAt:now});
    // con la cache offline di Firestore la modifica è subito visibile: non si aspetta la rete
    Sync.save(data).catch(err=>{console.error(err);toast('Salvataggio non riuscito: controlla la connessione')});
    if(photo)Sync.savePhoto(id,photo.full).catch(()=>toast('Foto non salvata'));
    try{sessionStorage.removeItem(draftKey)}catch{}
    if(cur&&cur.id===id)cur.photo=photo?photo.full||null:cur.photo;
    toast('Ricetta salvata');location.hash='r-'+id};
}
// ---------- incolla / condividi una ricetta ----------
let shared=null; // {text,url} arrivati da Condividi
function setupPaste(){
  const ta=$('#pastetext'),msg=$('#pastemsg'),op=$('#openpost');
  const fill=()=>{
    const p=parseRecipe(ta.value,shared?.url||'');
    if(!p.title&&!p.ingredients.length&&!p.steps.length){toast('Non trovo una ricetta in questo testo');return}
    const set=(k,v)=>{if(v!==''&&v!=null&&v!==0)$('#'+k).value=v};
    set('title',p.title);set('ingredients',p.ingredients.join('\n'));set('steps',p.steps.join('\n'));
    set('notes',p.notes.join('\n'));set('tags',p.tags.join(', '));set('source',p.source);
    set('servings',p.servings);set('yieldUnit',p.yieldUnit);set('prepTime',p.prepTime);set('cookTime',p.cookTime);
    if(p.category)$('#category').value=p.category;
    $('#f').dispatchEvent(new Event('input'));
    $('#paste').open=false;toast('Campi compilati: controlla e salva');$('#title').focus();
  };
  $('#fill').onclick=fill;
  $('#clip').onclick=async()=>{try{const t=await navigator.clipboard.readText();if(!t){toast('Gli appunti sono vuoti');return}ta.value=t;fill()}catch{toast('Incolla a mano nel riquadro (tieni premuto → Incolla)');ta.focus()}};
  if(!shared)return;
  const{text,url}=shared;shared=null;
  const body=text.replace(url,'').replace(/https?:\/\/\S+/g,'').trim();
  if(url){$('#source').value=url;op.href=url;op.hidden=false}
  if(body.length>40){ta.value=text;fill();return}
  // da Instagram arriva solo il link: il testo va copiato dal post
  $('#paste').open=true;
  msg.innerHTML=/instagram\.com/i.test(url)?'Da Instagram arriva solo il link, che ho messo nella Fonte. Apri il post, copia la descrizione (tieni premuto sul testo → Copia) e torna qui: tocca <b>Incolla dagli appunti</b>.'
    :'È arrivato solo il link, che ho messo nella Fonte. Copia il testo della ricetta dalla pagina e tocca <b>Incolla dagli appunti</b>. Suggerimento: nel browser seleziona il testo e usa Condividi → Ricettario.';
  if(body)$('#title').value=body.split('\n')[0].slice(0,80);
}
function readShare(){
  const q=new URLSearchParams(location.search);
  const text=[q.get('title'),q.get('text')].filter(Boolean).join('\n').trim(),url0=q.get('url')||'';
  if(!text&&!url0)return false;
  const url=url0||(text.match(/https?:\/\/\S+/)||[''])[0];
  history.replaceState(null,'',location.pathname+'#nuova');
  shared={text,url};
  try{sessionStorage.removeItem('ricettario.draft.nuova')}catch{}
  return true;
}

function showPhoto(u){const i=$('#pimg');i.hidden=!u;if(u)i.src=u;$('#prm').hidden=!u;$('#plbl').textContent=u?'Cambia foto':'Aggiungi foto'}
// le foto vanno nel database come JPEG compressi: una miniatura nella ricetta, la foto grande a parte
async function jpeg(bmp,max,q){const k=Math.min(1,max/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
  c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)}
async function upload(e){const f=e.target.files[0];e.target.value='';if(!f)return;
  $('#plbl').textContent='Preparo la foto…';
  try{const bmp=await createImageBitmap(f);
    let full=await jpeg(bmp,1400,.8);for(const[m,q]of[[1200,.72],[1000,.65],[800,.6]])if(full.length>700000)full=await jpeg(bmp,m,q);
    photo={thumb:await jpeg(bmp,360,.7),full};showPhoto(photo.thumb)}
  catch{toast('Questa immagine non si può usare');showPhoto($('#pimg').hidden?'':$('#pimg').src)}}

// ---------- famiglia e impostazioni ----------
function family(){
  const on=!!S.family;
  app.innerHTML=`<h2 style="font-size:32px;margin:4px 0 16px">Famiglia e telefoni</h2>
    <p class="sync" id="sync"></p>
    ${!Sync.available?'<div class="banner"><p>Sincronizzazione non configurata (manca firebase-config.js).</p></div>':''}
    ${on?`<section class="panel"><h3>Codice famiglia</h3><div class="code">${esc(S.family)}</div>
        <p>Chi ha questo codice vede e modifica tutte le ricette. Tenetelo per voi.</p>
        <div class="inline"><button class="btn main" id="share">Invia il link a un altro telefono</button><button class="btn" id="copy">Copia il codice</button></div></section>
      <section class="panel"><h3>Ricette</h3><p>${recipes.length} ricette nel ricettario di famiglia.</p>
        <div class="inline"><button class="btn" id="seed2">Carica le ricette di partenza mancanti</button><button class="btn" id="export">Scarica una copia (JSON)</button>
        <span class="btn filebtn">Importa da file JSON<input type="file" id="import" accept="application/json,.json"></span></div></section>
      <section class="panel"><h3>Questo telefono</h3><p>Scollegando, le ricette restano nel ricettario di famiglia per gli altri.</p>
        <div class="inline"><button class="btn warn" id="leave">Scollega questo telefono</button></div></section>`
    :`<section class="panel"><h3>Avete già un codice famiglia?</h3><p>Potete usare lo stesso codice di MenuCasa (Impostazioni → Famiglia e telefoni) oppure quello di un altro telefono del ricettario.</p>
        <form class="inline" id="joinf"><input id="code" placeholder="ABCD-EFGH-JKLM" autocomplete="off" aria-label="Codice famiglia"><button class="btn main">Collega</button></form></section>
      <section class="panel"><h3>Nuovo ricettario di famiglia</h3><p>Crea un codice nuovo e carica le ricette di partenza. Poi invia il link agli altri telefoni.</p>
        <div class="inline"><button class="btn main" id="create">Crea il ricettario di famiglia</button></div></section>`}
    <p><a class="btn" href="#">← Torna alle ricette</a></p>`;
  paintSync($('#sync'));
  if(on){
    $('#share').onclick=async()=>{const t=`Ricettario di famiglia: apri questo link per collegare il telefono\n${familyLink()}`;
      if(navigator.share){try{await navigator.share({title:'Ricettario',text:t})}catch{}return}
      try{await navigator.clipboard.writeText(familyLink());toast('Link copiato')}catch{toast(familyLink())}};
    $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(S.family);toast('Codice copiato')}catch{toast(S.family)}};
    $('#seed2').onclick=seed;
    $('#export').onclick=()=>{const data=recipes.map(({thumb,hasPhoto,...r})=>r);
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
      a.download='ricette.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
    $('#import').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
      try{const d=JSON.parse(await f.text());if(!Array.isArray(d))throw 0;
        const have=new Map(recipes.map(r=>[r.id,r]));
        const add=d.map(x=>norm(x.id||uid(),x)).filter(r=>!have.has(r.id)||r.updatedAt>have.get(r.id).updatedAt).map(r=>({...r,thumb:have.get(r.id)?.thumb||'',hasPhoto:have.get(r.id)?.hasPhoto||false}));
        await Sync.addMany(add);toast(`Importate ${add.length} ricette`)}catch{toast('File non valido')}};
    $('#leave').onclick=()=>ask('Scollegare questo telefono dal ricettario di famiglia?','Scollega',()=>{Sync.stop();S.family='';S.cache=[];recipes=[];loaded=false;saveLocal();family()});
  }else{
    $('#joinf').onsubmit=e=>{e.preventDefault();join($('#code').value)};
    $('#create').onclick=async()=>{if(!Sync.available)return;S.family=newCode();saveLocal();loaded=false;await Sync.start();
      if(Sync.on){await seed();toast('Ricettario di famiglia creato')}family()};
  }
}
async function join(code){
  code=normCode(code);
  if(code.replace(/-/g,'').length!==12){toast('Codice non valido: sono 12 caratteri');return}
  if(!Sync.available){toast('Sincronizzazione non configurata');return}
  Sync.stop();S.family=code;S.cache=[];recipes=[];loaded=false;saveLocal();
  await Sync.start();toast('Telefono collegato');location.hash='';route();
}
function joinFromLink(){
  const m=location.hash.match(/famiglia=([A-Za-z0-9-]+)/);
  history.replaceState(null,'',location.pathname+location.search);
  if(!m)return route();
  const code=normCode(m[1]);
  if(code===S.family){toast('Questo telefono è già collegato');return route()}
  route();
  ask(`Collego questo telefono al ricettario di famiglia ${code}?`,'Collega',()=>join(code));
}

// ---------- avvio ----------
(async()=>{
  if(S.family&&Array.isArray(S.cache)&&S.cache.length){recipes=S.cache.map(r=>norm(r.id,r));loaded=true}
  try{const res=await fetch('ricette.json',{cache:'no-cache'});starter=(await res.json()).map(r=>norm(r.id,r))}catch{starter=[]}
  const fromShare=readShare();
  if(location.hash.startsWith('#famiglia='))joinFromLink();else route();
  if(fromShare&&!S.family)toast('Collega prima la famiglia per salvare le ricette');
  Sync.start();
  if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
}
