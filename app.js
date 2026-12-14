{
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const todayStr=()=>dstr(new Date());
const parseD=(s,t)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return null;const[y,m,d]=s.split('-').map(Number);const[h,mi]=/^\d{1,2}:\d{2}$/.test(t||'')?t.split(':').map(Number):[0,0];return new Date(y,m-1,d,h,mi)};
const fmtDay=s=>{const d=parseD(s);return d?d.toLocaleDateString('he-IL',{weekday:'long',day:'numeric',month:'long'}):''};
const fmtShort=s=>{const d=parseD(s);return d?d.toLocaleDateString('he-IL',{day:'numeric',month:'short'}):''};
const money=(n,c)=>(c==='EUR'?'€':'₪')+Math.round(n).toLocaleString('he-IL');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---------- storage: records in localStorage, file contents in IndexedDB ---------- */
const COLS=['places','bookings','files','expenses'];
const S={places:[],bookings:[],files:[],expenses:[]};
let trip={start:'',end:'',budget:0,rate:3.9};
const LS='romeapp.';
function save(c){try{localStorage.setItem(LS+c,JSON.stringify(c==='trip'?trip:S[c]))}catch(e){note('אין מקום לשמירה במכשיר')}}
function load(){for(const c of COLS){try{S[c]=JSON.parse(localStorage.getItem(LS+c)||'[]')}catch(e){S[c]=[]}}try{trip={...trip,...JSON.parse(localStorage.getItem(LS+'trip')||'{}')}}catch(e){}}
const byId=(c,id)=>S[c].find(x=>x.id===id);
function add(c,data){const id=uid();S[c].push({id,createdAt:Date.now(),...data});save(c);refresh();return id}
function upd(c,id,patch){const x=byId(c,id);if(x)Object.assign(x,patch);save(c);refresh()}
function del(c,id){S[c]=S[c].filter(x=>x.id!==id);save(c);refresh()}
function saveTrip(p){trip={...trip,...p};save('trip');refresh()}
let idb=null;
function db(){return idb||(idb=new Promise((res,rej)=>{const r=indexedDB.open('romeapp',1);r.onupgradeneeded=()=>r.result.createObjectStore('blobs');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))}
async function blobPut(id,blob){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('blobs','readwrite');t.objectStore('blobs').put(blob,id);t.oncomplete=res;t.onerror=()=>rej(t.error)})}
async function blobGet(id){const d=await db();return new Promise((res,rej)=>{const r=d.transaction('blobs').objectStore('blobs').get(id);r.onsuccess=()=>res(r.result||null);r.onerror=()=>rej(r.error)})}
async function blobDel(id){const d=await db();return new Promise(res=>{const t=d.transaction('blobs','readwrite');t.objectStore('blobs').delete(id);t.oncomplete=res;t.onerror=res})}
const urls={};
async function fileUrl(f){if(urls[f.id])return urls[f.id];const b=await blobGet(f.id);if(!b)return'';return urls[f.id]=URL.createObjectURL(b)}
function note(t){const n=$('note');n.textContent=t;n.hidden=false;clearTimeout(note.t);note.t=setTimeout(()=>n.hidden=true,3500)}
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}

/* ---------- routing ---------- */
const TABS=['map','reminders','files','expenses'];
let tab='map';
function route(){const h=location.hash.slice(1);tab=TABS.includes(h)?h:'map';
  for(const t of TABS)$('v-'+t).hidden=t!==tab;
  for(const a of $('tabs').children){a.removeAttribute('aria-current');if(a.dataset.t===tab)a.setAttribute('aria-current','page')}
  refresh()}
addEventListener('hashchange',route);
function go(t){if(location.hash.slice(1)===t)route();else location.hash=t}

/* ---------- constants ---------- */
const PT={sight:['לראות','#bf3f22'],food:['לאכול','#d98e04'],stay:['לינה','#2a5d8f']};
const BT={flight:['טיסה','#2a5d8f'],stay:['לינה','#6b4fa0'],food:['מסעדה','#c27a00'],tour:['כרטיס / סיור','#bf3f22'],train:['רכבת / הסעה','#2d7a4e'],other:['אחר','#6b6157']};
const FC={flight:'טיסות',stay:'לינה',tickets:'כרטיסי כניסה',insurance:'ביטוח',id:'דרכון ומסמכים',other:'אחר'};
const EC={food:['אוכל','#d98e04'],transport:['תחבורה','#2a5d8f'],stay:['לינה','#6b4fa0'],sights:['אטרקציות','#bf3f22'],shop:['קניות','#c2417a'],flight:['טיסות','#3c8d93'],other:['אחר','#8a7f72']};
const ROME={lat:41.897,lng:12.478};

/* ---------- header ---------- */
function upcoming(){const now=Date.now();return S.bookings.map(b=>({...b,_t:parseD(b.date,b.time)})).filter(b=>b._t&&(b._t.getTime()>now-3*3600e3||(b.endDate&&parseD(b.endDate)>now))).sort((a,b)=>(a._t-(a.time?0:-86399e3))-(b._t-(b.time?0:-86399e3)))}
function until(d){const ms=d-Date.now();const days=Math.round((new Date(d).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/864e5);
  if(ms<0)return'עכשיו';if(ms<3600e3)return`בעוד ${Math.max(1,Math.round(ms/6e4))} דק׳`;if(days===0)return`היום, בעוד ${Math.round(ms/3600e3)} שע׳`;if(days===1)return'מחר';return`בעוד ${days} ימים`}
function header(){const s=parseD(trip.start),e=parseD(trip.end);const t0=new Date().setHours(0,0,0,0);let txt='הטיול שלי';
  if(s&&s>t0){const n=Math.round((s-t0)/864e5);txt=n===1?'טסים מחר!':`עוד ${n} ימים לרומא`}
  else if(s&&e&&t0<=e)txt=`יום ${Math.round((t0-s)/864e5)+1} מתוך ${Math.round((e-s)/864e5)+1} ברומא`;
  else if(e&&t0>e)txt='הטיול הסתיים, ארריבדרצ׳י';
  $('hsub').textContent=txt;
  const up=upcoming();const soon=up.filter(b=>b._t-Date.now()<48*3600e3).length;$('rbadge').hidden=!soon;$('rbadge').textContent=soon;
  const f=$('nextfloat');const n=up[0];f.hidden=!n||!!pick;
  if(n)f.innerHTML=`<small>ההזמנה הבאה · ${esc(until(n._t))}</small><b>${esc(BT[n.type]?.[0]||'')}: ${esc(n.title)}</b>`}

/* ---------- Google map ---------- */
let G=null,map=null,markers=new Map(),filter='all',pick=null,PlaceCls=null;
const KEY='romeapp.gkey';
const getKey=()=>{try{return localStorage.getItem(KEY)||''}catch(e){return''}};
function keyCard(err){const c=$('keycard');c.hidden=false;
  c.innerHTML=`<div class="in"><h2>חיבור לגוגל מפות</h2>
  ${err?`<p class="bad">${esc(err)}</p>`:''}
  <p>כדי לראות כאן את המפה של גוגל ולחפש מקומות ישר מגוגל, צריך מפתח (API key) חינמי מגוגל. עושים את זה פעם אחת:</p>
  <ol>
  <li>להיכנס ל-<a href="https://console.cloud.google.com/google/maps-apis/start" target="_blank" rel="noopener">Google Maps Platform</a> עם חשבון הגוגל שלך, וליצור פרויקט. גוגל תבקש כרטיס אשראי, אבל לשימוש אישי כזה לא אמור להיות חיוב.</li>
  <li>להפעיל את <b>Maps JavaScript API</b> ואת <b>Places API (New)</b>.</li>
  <li>ב-Credentials ליצור API key, ולהגביל אותו ל-Websites עם הכתובת של האתר הזה: <b dir="ltr">${esc(location.origin)}/*</b></li>
  <li>להדביק את המפתח כאן:</li></ol>
  <input class="inp" id="kin" dir="ltr" placeholder="AIza…" value="${esc(getKey())}">
  <div class="acts"><button class="btn pri" data-a="savekey">חיבור</button><button class="btn" data-a="nokey">בינתיים בלי מפה</button></div>
  <p class="sub" style="margin-top:12px">המפתח נשמר רק בדפדפן הזה ולא עולה ל-GitHub.</p></div>`}
window.gm_authFailure=()=>{G=null;keyCard('גוגל דחתה את המפתח. בדקי שהוא הועתק נכון, ששני ה-API מופעלים, ושהכתובת של האתר מורשית בהגבלות של המפתח.')};
function loadGoogle(){const k=getKey();if(!k){keyCard();return}
  if(window.google&&window.google.maps){initMap();return}
  window.__gmInit=()=>initMap();
  const s=document.createElement('script');s.async=true;
  s.src=`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(k)}&v=weekly&language=iw&region=IT&loading=async&libraries=places,marker&callback=__gmInit`;
  s.onerror=()=>keyCard('לא הצלחתי לטעון את גוגל מפות. בדקי את החיבור לאינטרנט.');document.head.appendChild(s)}
async function initMap(){G=google.maps;$('keycard').hidden=true;
  const{Map}=await G.importLibrary('maps');await G.importLibrary('marker');const places=await G.importLibrary('places');PlaceCls=places.Place;
  map=new Map($('gmap'),{center:ROME,zoom:14,mapId:'DEMO_MAP_ID',gestureHandling:'greedy',disableDefaultUI:true,zoomControl:true,clickableIcons:true});
  map.addListener('click',e=>{if(e.placeId&&!pick){e.stop();openGooglePlace(e.placeId)}});
  try{const ac=new places.PlaceAutocompleteElement({includedRegionCodes:['it'],locationBias:{center:ROME,radius:20000}});
    ac.id='mac';ac.setAttribute('placeholder','חיפוש בגוגל מפות');$('acwrap').replaceChildren(ac);
    const onPick=async p=>{if(!p)return;try{await p.fetchFields({fields:GF});showGoogle(p)}catch(e){note('לא הצלחתי לקבל את פרטי המקום')}};
    ac.addEventListener('gmp-select',e=>onPick(e.placePrediction&&e.placePrediction.toPlace()));
    ac.addEventListener('gmp-placeselect',e=>onPick(e.place))}catch(e){}
  drawMarkers();if(S.places.length)fitAll()}
const GF=['id','displayName','formattedAddress','location','googleMapsURI','rating','userRatingCount','types'];
async function openGooglePlace(id){try{const p=new PlaceCls({id});await p.fetchFields({fields:GF});showGoogle(p)}catch(e){note('לא הצלחתי לקבל את פרטי המקום')}}
const guessType=t=>(t||[]).some(x=>/restaurant|cafe|bar|bakery|food|meal|ice_cream|pizza|coffee/.test(x))?'food':(t||[]).some(x=>/lodging|hotel/.test(x))?'stay':'sight';
function gToRec(p){return{name:p.displayName||'',address:p.formattedAddress||'',lat:p.location.lat(),lng:p.location.lng(),gid:p.id,gurl:p.googleMapsURI||'',rating:p.rating||null,type:guessType(p.types)}}
let gRes=null;
function showGoogle(p){gRes=gToRec(p);const have=S.places.find(x=>x.gid&&x.gid===gRes.gid);
  if(map){map.panTo({lat:gRes.lat,lng:gRes.lng});if(map.getZoom()<16)map.setZoom(16)}
  if(have){showPlace(have.id);return}
  open(head(gRes.name)+`<p class="sub">${esc(gRes.address)}${gRes.rating?` · <span class="rating">★ ${esc(gRes.rating)}</span>${p.userRatingCount?` (${esc(p.userRatingCount)})`:''}`:''}</p>
  <p style="margin:0 0 6px;font-weight:500">להוסיף לטיול בתור:</p>
  <div class="acts" style="margin-top:0">${Object.entries(PT).map(([k,v])=>`<button class="btn ${k===gRes.type?'pri':''}" data-a="gadd" data-k="${k}">${v[0]}</button>`).join('')}</div>
  <div class="acts"><a class="btn dark" href="${esc(gUrl(gRes))}" target="_blank" rel="noopener">פתיחה בגוגל מפות</a></div>`)}
function drawMarkers(){if(!map)return;const{AdvancedMarkerElement,PinElement}=G.marker;const seen=new Set();
  for(const p of S.places){if(!isFinite(p.lat)||!isFinite(p.lng))continue;seen.add(p.id);const show=filter==='all'||p.type===filter;
    const sig=[p.lat,p.lng,p.type,p.visited,p.name].join('|');let m=markers.get(p.id);
    if(m&&m.sig!==sig){m.map=null;markers.delete(p.id);m=null}
    if(!m){const c=(PT[p.type]||PT.sight)[1];const pin=new PinElement({background:c,borderColor:'#ffffff',glyphColor:'#ffffff',glyph:p.visited?'✓':'',scale:1.1});
      m=new AdvancedMarkerElement({position:{lat:p.lat,lng:p.lng},content:pin.element,title:p.name});m.sig=sig;m.addListener('click',()=>showPlace(p.id));markers.set(p.id,m)}
    m.map=show?map:null}
  for(const[id,m]of markers)if(!seen.has(id)){m.map=null;markers.delete(id)}}
function fitAll(){if(!map)return;const pts=S.places.filter(p=>isFinite(p.lat));if(!pts.length){map.setCenter(ROME);map.setZoom(14);return}
  const b=new G.LatLngBounds();for(const p of pts)b.extend({lat:p.lat,lng:p.lng});map.fitBounds(b,{top:120,bottom:110,left:40,right:40});if(pts.length===1)map.setZoom(16)}
function focus(p){if(!map||!isFinite(p.lat))return;map.panTo({lat:p.lat,lng:p.lng});if(map.getZoom()<16)map.setZoom(16)}
$('seg').onclick=e=>{const b=e.target.closest('button');if(!b)return;filter=b.dataset.f;for(const x of $('seg').children)x.setAttribute('aria-pressed',x===b);drawMarkers()};

/* ---------- sheet ---------- */
const sheet=$('sheet'),scrim=$('scrim');
function open(html){sheet.innerHTML='<div class="grab"></div>'+html;sheet.hidden=false;scrim.hidden=false;sheet.scrollTop=0}
function close(){sheet.hidden=true;scrim.hidden=true;sheet.oninput=null}
scrim.onclick=close;
const head=t=>`<div class="sh"><h2>${esc(t)}</h2><button class="x" data-a="close" aria-label="סגירה">✕</button></div>`;
const gUrl=p=>p.gid?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.gid)}`:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([p.name,p.address,'Roma'].filter(Boolean).join(' '));
const gmapsQ=q=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q);

/* ---------- places ---------- */
function showPlace(id,confirmDel){const p=byId('places',id);if(!p)return;
  open(head(p.name)+`<p class="sub">${esc(PT[p.type]?.[0]||'')}${p.address?' · '+esc(p.address):''}${p.rating?` · <span class="rating">★ ${esc(p.rating)}</span>`:''}${p.approx?' · <span class="bad">מיקום משוער</span>':''}</p>
  <label class="vis"><input type="checkbox" id="pvis" ${p.visited?'checked':''}> ${p.type==='food'?'אכלתי שם':p.type==='stay'?'ישנתי שם':'ביקרתי'}</label>
  <dl style="margin:0">${p.tip?`<div class="fact"><dt>${p.type==='food'?'מה לאכול':'טיפ'}</dt><dd>${esc(p.tip)}</dd></div>`:''}${p.notes?`<div class="fact"><dt>הערות</dt><dd>${esc(p.notes)}</dd></div>`:''}</dl>
  <div class="acts"><a class="btn dark" href="${esc(gUrl(p))}" target="_blank" rel="noopener">פתיחה בגוגל מפות</a><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.name)}${p.gid?'&destination_place_id='+encodeURIComponent(p.gid):''}&travelmode=walking" target="_blank" rel="noopener">ניווט ברגל</a><button class="btn" data-a="editplace" data-id="${esc(p.id)}">עריכה</button>
  ${confirmDel?`<button class="btn pri" data-a="delplaceok" data-id="${esc(p.id)}">כן, למחוק</button><button class="btn" data-a="showplace" data-id="${esc(p.id)}">ביטול</button>`:`<button class="btn warn" data-a="delplace" data-id="${esc(p.id)}">מחיקה</button>`}</div>
  <p class="sub" style="margin-top:12px">כדי שהמקום יופיע גם ברשימות של גוגל מפות: "פתיחה בגוגל מפות" ואז "שמירה".</p>`);
  $('pvis').onchange=e=>upd('places',id,{visited:e.target.checked})}
let routeSel=null;
function showList(){const v=S.places.filter(p=>filter==='all'||p.type===filter);const r=!!routeSel;
  open(head(r?'מסלול בגוגל מפות':'המקומות שלי')+(r?`<p class="sub">סמני מקומות לפי סדר ההליכה. עד 10 מקומות.</p>`:`<input class="inp" id="q" placeholder="חיפוש" style="margin-top:10px">`)+
  `<div id="lst">${Object.keys(PT).map(t=>{const a=v.filter(p=>p.type===t);return a.length?`<h2 class="sec">${PT[t][0]}<small>${a.filter(p=>p.visited).length} מתוך ${a.length}</small></h2>`+a.map(p=>`<button class="item" data-a="${r?'rtoggle':'goplace'}" data-id="${esc(p.id)}" data-q="${esc((p.name+' '+(p.tip||'')+' '+(p.address||'')).toLowerCase())}">${r?`<b style="width:26px;height:26px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:14px;${routeSel.includes(p.id)?'background:var(--terra);color:#fff':'border:2px solid var(--line)'}">${routeSel.includes(p.id)?routeSel.indexOf(p.id)+1:''}</b>`:`<span class="dot" style="background:${PT[t][1]}"></span>`}<div>${p.visited?'<s>':''}${esc(p.name)}${p.visited?'</s>':''}<small>${esc(p.tip||p.address||'')}</small></div></button>`).join(''):''}).join('')||'<p class="sub">עוד אין מקומות. חפשי בשורת החיפוש או לחצי על +.</p>'}</div>
  <div class="acts">${r?`<button class="btn pri" data-a="rgo" ${routeSel.length<1?'disabled':''}>פתיחת המסלול (${routeSel.length})</button><button class="btn" data-a="rcancel">ביטול</button>`:`<button class="btn dark" data-a="rstart">מסלול בגוגל מפות</button>`}</div>`);
  const q=$('q');if(q)q.oninput=e=>{const s=e.target.value.trim().toLowerCase();for(const el of $('lst').querySelectorAll('.item'))el.hidden=!!s&&!el.dataset.q.includes(s)}}
function openRoute(){const ps=routeSel.map(id=>byId('places',id)).filter(Boolean);if(!ps.length)return;
  const nm=p=>p.name+(p.address?', '+p.address:', Roma');const dest=ps[ps.length-1],mid=ps.slice(0,-1);
  let u=`https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${encodeURIComponent(nm(dest))}`+(dest.gid?`&destination_place_id=${encodeURIComponent(dest.gid)}`:'');
  if(mid.length){u+=`&waypoints=${encodeURIComponent(mid.map(nm).join('|'))}`;if(mid.every(p=>p.gid))u+=`&waypoint_place_ids=${encodeURIComponent(mid.map(p=>p.gid).join('|'))}`}
  window.open(u,'_blank','noopener')}
let draft=null;
function showPlaceForm(id){
  draft=id?{...byId('places',id)}:draft&&!draft.id?draft:{name:'',type:filter==='all'?'sight':filter,address:'',tip:'',notes:'',visited:false,lat:null,lng:null};
  const d=draft,has=d.lat!=null;
  open(head(d.id?'עריכת מקום':'מקום חדש')+`${d.id||d.gid?'':`<div class="box"><h3>הכי קל: חיפוש בגוגל</h3><p>סגרי את החלון והקלידי את שם המקום בשורת החיפוש שעל המפה, או לחצי על מקום במפה עצמה.</p></div>`}
  <form id="pf"><label class="f">סוג</label><div class="chips" id="ptype">${Object.entries(PT).map(([k,v])=>`<button type="button" data-k="${k}" aria-pressed="${d.type===k}">${v[0]}</button>`).join('')}</div>
  <label class="f" for="f_name">שם המקום *</label><input class="inp" id="f_name" required value="${esc(d.name)}">
  <label class="f" for="f_addr">כתובת</label><input class="inp" id="f_addr" value="${esc(d.address)}">
  <div class="row" style="align-items:center;margin-top:8px;font-size:15px"><span style="flex:1" class="${has?(d.approx?'bad':'okc'):'bad'}">${has?(d.approx?'מיקום משוער':'יש מיקום'):'עדיין אין מיקום'}</span>${map?`<button type="button" class="btn" data-a="pick">${has?'תיקון על המפה':'סימון על המפה'}</button>`:''}</div>
  <label class="f" for="f_tip">מה לאכול / טיפ</label><input class="inp" id="f_tip" value="${esc(d.tip)}" placeholder="למשל: קרבונרה, להזמין מקום מראש">
  <label class="f" for="f_notes">הערות</label><textarea class="inp" id="f_notes">${esc(d.notes)}</textarea>
  <div class="msg bad" id="ferr"></div><div class="acts"><button class="btn pri" type="submit">שמירה</button></div></form>`);
  const sync=()=>{draft.name=$('f_name').value.trim();draft.address=$('f_addr').value.trim();draft.tip=$('f_tip').value.trim();draft.notes=$('f_notes').value.trim()};
  sheet.oninput=sync;
  $('ptype').onclick=e=>{const b=e.target.closest('button');if(!b)return;draft.type=b.dataset.k;for(const x of $('ptype').children)x.setAttribute('aria-pressed',x===b)};
  $('pf').onsubmit=e=>{e.preventDefault();sync();if(!draft.name)return;
    if(draft.lat==null&&map){$('ferr').textContent='צריך מיקום: חפשי את המקום בגוגל או סמני על המפה.';return}
    const{id,...data}=draft;if(id){upd('places',id,data);showPlace(id)}else{const nid=add('places',data);draft=null;showPlace(nid);focus(data)}}}
function startPick(){pick=true;close();$('cross').hidden=false;$('pickbar').hidden=false;$('dock').hidden=true;$('acwrap').hidden=true;header();if(draft.lat!=null)focus(draft)}
function endPick(ok){if(ok&&map){const c=map.getCenter();draft.lat=+c.lat().toFixed(6);draft.lng=+c.lng().toFixed(6);draft.approx=false}pick=null;$('cross').hidden=true;$('pickbar').hidden=true;$('dock').hidden=false;$('acwrap').hidden=false;header();showPlaceForm(draft.id)}

/* ---------- reminders ---------- */
function gcal(b){const d=parseD(b.date,b.time);if(!d)return'';const f=x=>`${x.getFullYear()}${pad(x.getMonth()+1)}${pad(x.getDate())}`+(b.time?`T${pad(x.getHours())}${pad(x.getMinutes())}00`:'');
  let e=b.endDate?parseD(b.endDate,b.endTime||b.time):null;if(!e||e<=d)e=new Date(d.getTime()+(b.time?2*3600e3:864e5));
  const det=[b.code?'אישור: '+b.code:'',b.notes].filter(Boolean).join('\n');
  return'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent((BT[b.type]?.[0]||'')+': '+b.title)+'&dates='+f(d)+'/'+f(e)+(b.where?'&location='+encodeURIComponent(b.where):'')+(det?'&details='+encodeURIComponent(det):'')}
function icsFor(b){const d=parseD(b.date,b.time);let e=b.endDate?parseD(b.endDate,b.endTime||b.time):null;if(!e||e<=d)e=new Date(d.getTime()+(b.time?2*3600e3:864e5));
  const f=x=>x.getUTCFullYear()+pad(x.getUTCMonth()+1)+pad(x.getUTCDate())+'T'+pad(x.getUTCHours())+pad(x.getUTCMinutes())+'00Z';
  const t=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
  return['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//rome-trip//HE','BEGIN:VEVENT','UID:'+b.id+'@rome-trip','DTSTAMP:'+f(new Date()),'DTSTART:'+f(d),'DTEND:'+f(e),'SUMMARY:'+t((BT[b.type]?.[0]||'')+': '+b.title),'LOCATION:'+t(b.where),'DESCRIPTION:'+t([b.code?'אישור: '+b.code:'',b.notes].filter(Boolean).join('\n')),
    'BEGIN:VALARM','TRIGGER:-PT3H','ACTION:DISPLAY','DESCRIPTION:'+t(b.title),'END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n')}
function download(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
const tagB=t=>`<span class="tag" style="background:${(BT[t]||BT.other)[1]}">${esc((BT[t]||BT.other)[0])}</span>`;
function bkRow(b){const left=b._t?until(b._t):'';const soon=b._t&&b._t-Date.now()<48*3600e3&&b._t>Date.now();
  return`<button class="bk" data-a="showbk" data-id="${esc(b.id)}"><span class="t">${esc(b.time||'—')}<small>${esc(fmtShort(b.date))}</small></span><div>${tagB(b.type)}${esc(b.title)}<small>${esc([b.where,b.code?'אישור '+b.code:''].filter(Boolean).join(' · '))}</small></div>${left?`<span class="left ${soon?'soon':''}">${esc(left)}</span>`:''}</button>`}
function renderRem(){const up=upcoming();const ids=new Set(up.map(b=>b.id));const past=S.bookings.filter(b=>!ids.has(b.id)).map(b=>({...b,_t:parseD(b.date,b.time)})).sort((a,b)=>(b._t||0)-(a._t||0));
  const n=up[0];let h='';
  if(n){const fl=S.files.filter(f=>f.bookingId===n.id);
    h+=`<div class="hero"><div class="k">ההזמנה הבאה · ${esc((BT[n.type]||BT.other)[0])}</div><h3>${esc(n.title)}</h3><div class="cd">${esc(until(n._t))}</div><div class="when">${esc(fmtDay(n.date))}${n.time?' · '+esc(n.time):''}${n.where?' · '+esc(n.where):''}</div>${n.code?`<span class="code">${esc(n.code)}</span>`:''}
    <div class="acts">${fl.map(f=>`<button class="btn pri" data-a="openfile" data-id="${esc(f.id)}">${esc(f.name.length>18?f.name.slice(0,16)+'…':f.name)}</button>`).join('')}<button class="btn" data-a="ics" data-id="${esc(n.id)}">הוספה ליומן</button><button class="btn" data-a="showbk" data-id="${esc(n.id)}">פרטים</button></div></div>`}
  else h+=`<div class="empty"><b>אין הזמנות קרובות</b>הוסיפי טיסות, מלון, מסעדות וכרטיסים, ותופיע פה ספירה לאחור לכל אחת.</div>`;
  h+=`<div class="addrow" style="grid-template-columns:repeat(2,minmax(0,1fr))"><button class="btn pri" data-a="addbk"><b>הוספת הזמנה</b>ידנית</button><label class="btn" style="cursor:pointer"><b>ייבוא קובץ יומן</b>‎.ics מחברת התעופה<input type="file" accept=".ics,text/calendar" id="icsin" hidden></label></div>`;
  if(up.length){h+=`<h2 class="sec">מה מחכה לי<small>${up.length} הזמנות</small></h2>`;let last='';for(const b of up){if(b.date!==last){h+=`<div class="day">${esc(fmtDay(b.date))}</div>`;last=b.date}h+=bkRow(b)}}
  if(past.length)h+=`<details class="past"><summary>הזמנות שעברו (${past.length})</summary>${past.map(bkRow).join('')}</details>`;
  h+=`<p class="sub" style="margin-top:22px">כדי לקבל התראה בטלפון, לחצי "הוספה ליומן" על כל הזמנה. כל אירוע נוסף עם התראה 3 שעות לפני.</p>`;
  $('rem').innerHTML=h;
  $('icsin').onchange=async e=>{const f=e.target.files[0];if(!f)return;importIcs(await f.text(),f)}}
function parseIcs(txt){const lines=txt.replace(/\r?\n[ \t]/g,'').split(/\r?\n/);const ev=[];let cur=null;
  const un=s=>s.replace(/\\n/gi,'\n').replace(/\\([,;\\])/g,'$1');
  const dt=v=>{const m=v.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);if(!m)return null;const d=m[4]?(m[7]?new Date(Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5])):new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5])):new Date(+m[1],m[2]-1,+m[3]);return{d,timed:!!m[4]}};
  for(const l of lines){if(l==='BEGIN:VEVENT')cur={};else if(l==='END:VEVENT'){if(cur)ev.push(cur);cur=null}else if(cur){const i=l.indexOf(':');if(i<0)continue;const k=l.slice(0,i).split(';')[0],v=l.slice(i+1);
    if(k==='SUMMARY')cur.title=un(v);else if(k==='LOCATION')cur.where=un(v);else if(k==='DESCRIPTION')cur.notes=un(v);else if(k==='DTSTART')cur.s=dt(v);else if(k==='DTEND')cur.e=dt(v)}}
  return ev.filter(e=>e.s&&e.s.d).map(e=>{const tm=x=>`${pad(x.getHours())}:${pad(x.getMinutes())}`;const t=e.title||'אירוע';
    const fl=/flight|טיסה|✈|→/i.test(t);const st=/hotel|check.?in|מלון/i.test(t);
    return{type:fl?'flight':st?'stay':'other',title:t,date:dstr(e.s.d),time:e.s.timed?tm(e.s.d):'',endDate:e.e?dstr(e.e.d):'',endTime:e.e&&e.e.timed?tm(e.e.d):'',where:e.where||'',code:((e.notes||'').match(/(?:order|booking|confirmation|PNR|הזמנה)[^\w]*([A-Z0-9]{5,})/i)||[])[1]||'',amount:'',currency:'EUR',notes:e.notes||''}})}
async function importIcs(txt,file){const ev=parseIcs(txt);if(!ev.length){note('לא מצאתי אירועים בקובץ');return}
  let fid='';if(file){fid=uid();try{await blobPut(fid,file);S.files.push({id:fid,name:file.name,type:file.type||'text/calendar',size:file.size,cat:ev[0].type==='flight'?'flight':'other',bookingId:'',createdAt:Date.now()});save('files')}catch(e){fid=''}}
  let first='';for(const b of ev){const id=add('bookings',b);if(!first)first=id}
  if(fid&&first)upd('files',fid,{bookingId:first});
  note(`נוספו ${ev.length} הזמנות. כדאי לבדוק את השעות ואת השמות.`)}
function showBk(id,confirmDel){const b=byId('bookings',id);if(!b)return;const fl=S.files.filter(f=>f.bookingId===id);const t=parseD(b.date,b.time);
  open(head(b.title)+`<p class="sub">${tagB(b.type)}${t?esc(until(t)):''}</p><dl style="margin:0">
  <div class="fact"><dt>מתי</dt><dd>${esc(fmtDay(b.date))}${b.time?' · '+esc(b.time):''}${b.endDate?` ← ${esc(fmtDay(b.endDate))}${b.endTime?' · '+esc(b.endTime):''}`:''}</dd></div>
  ${b.where?`<div class="fact"><dt>איפה</dt><dd>${esc(b.where)} · <a href="${esc(gmapsQ(b.where))}" target="_blank" rel="noopener" style="color:var(--terra)">בגוגל מפות</a></dd></div>`:''}
  ${b.code?`<div class="fact"><dt>מספר אישור</dt><dd style="font-weight:700;direction:ltr;text-align:right">${esc(b.code)}</dd></div>`:''}
  ${b.amount?`<div class="fact"><dt>עלות</dt><dd>${esc(money(+b.amount,b.currency))}</dd></div>`:''}
  ${b.notes?`<div class="fact"><dt>הערות</dt><dd style="white-space:pre-line">${esc(b.notes)}</dd></div>`:''}
  <div class="fact"><dt>קבצים מצורפים</dt><dd>${fl.length?fl.map(f=>`<button class="btn" style="margin:4px 0" data-a="openfile" data-id="${esc(f.id)}">${esc(f.name)}</button>`).join(' '):'<span style="color:var(--muted);font-size:15px">אין. אפשר לצרף ממסך הקבצים או בעריכה.</span>'}</dd></div></dl>
  <div class="acts"><button class="btn dark" data-a="ics" data-id="${esc(id)}">הוספה ליומן</button><a class="btn" href="${esc(gcal(b))}" target="_blank" rel="noopener">יומן גוגל</a><button class="btn" data-a="editbk" data-id="${esc(id)}">עריכה</button>
  ${confirmDel?`<button class="btn pri" data-a="delbkok" data-id="${esc(id)}">כן, למחוק</button><button class="btn" data-a="showbk" data-id="${esc(id)}">ביטול</button>`:`<button class="btn warn" data-a="delbk" data-id="${esc(id)}">מחיקה</button>`}</div>`)}
function showBkForm(id){const b=id?{...byId('bookings',id)}:{type:'flight',title:'',date:'',time:'',endDate:'',endTime:'',where:'',code:'',notes:'',amount:'',currency:'EUR'};
  const fl=S.files.filter(f=>f.bookingId===id).map(f=>f.id);
  open(head(id?'עריכת הזמנה':'הזמנה חדשה')+`<form id="bf">
  <label class="f">סוג</label><div class="chips" id="btype">${Object.entries(BT).map(([k,v])=>`<button type="button" data-k="${k}" aria-pressed="${b.type===k}">${v[0]}</button>`).join('')}</div>
  <label class="f" for="b_title">מה הוזמן *</label><input class="inp" id="b_title" required value="${esc(b.title)}" placeholder="למשל: כניסה לקולוסיאום">
  <div class="row"><div><label class="f" for="b_date">תאריך *</label><input class="inp" type="date" id="b_date" required value="${esc(b.date)}"></div><div><label class="f" for="b_time">שעה</label><input class="inp" type="time" id="b_time" value="${esc(b.time)}"></div></div>
  <div class="row"><div><label class="f" for="b_end">עד תאריך (צ׳ק אאוט / נחיתה)</label><input class="inp" type="date" id="b_end" value="${esc(b.endDate)}"></div><div><label class="f" for="b_etime">שעה</label><input class="inp" type="time" id="b_etime" value="${esc(b.endTime||'')}"></div></div>
  <label class="f" for="b_where">איפה</label><input class="inp" id="b_where" value="${esc(b.where)}" placeholder="כתובת, שדה תעופה…">
  <label class="f" for="b_code">מספר אישור / הזמנה</label><input class="inp" id="b_code" dir="ltr" value="${esc(b.code)}">
  <div class="row"><div><label class="f" for="b_amt">עלות</label><input class="inp" id="b_amt" type="number" inputmode="decimal" min="0" step="any" value="${esc(b.amount)}"></div><div style="flex:none"><label class="f">מטבע</label><div class="cur" id="bcur"><button type="button" data-c="EUR" aria-pressed="${b.currency!=='ILS'}">€</button><button type="button" data-c="ILS" aria-pressed="${b.currency==='ILS'}">₪</button></div></div></div>
  ${!id?`<label class="chk" style="border:0"><input type="checkbox" id="b_exp"><span>להוסיף את העלות גם למסך ההוצאות</span></label>`:''}
  <label class="f" for="b_notes">הערות</label><textarea class="inp" id="b_notes">${esc(b.notes)}</textarea>
  ${S.files.length?`<label class="f">קבצים מצורפים</label>${S.files.map(f=>`<label class="chk"><input type="checkbox" class="bfile" value="${esc(f.id)}" ${fl.includes(f.id)?'checked':''}><span>${esc(f.name)}</span></label>`).join('')}`:''}
  <div class="acts"><button class="btn pri" type="submit">שמירה</button></div></form>`);
  let type=b.type,cur=b.currency||'EUR';
  $('btype').onclick=e=>{const x=e.target.closest('button');if(!x)return;type=x.dataset.k;for(const y of $('btype').children)y.setAttribute('aria-pressed',y===x)};
  $('bcur').onclick=e=>{const x=e.target.closest('button');if(!x)return;cur=x.dataset.c;for(const y of $('bcur').children)y.setAttribute('aria-pressed',y===x)};
  $('bf').onsubmit=e=>{e.preventDefault();const data={type,title:$('b_title').value.trim(),date:$('b_date').value,time:$('b_time').value,endDate:$('b_end').value,endTime:$('b_etime').value,where:$('b_where').value.trim(),code:$('b_code').value.trim(),amount:$('b_amt').value,currency:cur,notes:$('b_notes').value.trim()};
    if(!data.title||!data.date)return;const want=[...sheet.querySelectorAll('.bfile')].filter(x=>x.checked).map(x=>x.value);const toExp=$('b_exp')?.checked;
    let bid=id;if(id)upd('bookings',id,data);else bid=add('bookings',data);
    for(const f of S.files){const on=want.includes(f.id);if(on&&f.bookingId!==bid)f.bookingId=bid;else if(!on&&f.bookingId===bid)f.bookingId=''}save('files');
    if(toExp&&+data.amount>0)add('expenses',{title:data.title,amount:+data.amount,currency:cur,cat:{flight:'flight',stay:'stay',food:'food',tour:'sights',train:'transport'}[type]||'other',date:data.date,note:'מתוך הזמנה'});
    showBk(bid)}}

/* ---------- files ---------- */
let fcat='all';
const isImg=f=>/^image\//.test(f.type||'');
async function openFile(id){const f=byId('files',id);if(!f)return;const u=await fileUrl(f);if(!u){note('הקובץ לא נמצא במכשיר הזה');return}
  if(isImg(f)){open(head(f.name)+`<img class="prev" src="${esc(u)}" alt="${esc(f.name)}" style="max-height:75vh">`);return}
  const w=window.open(u,'_blank');if(!w)download(f.name,await blobGet(f.id))}
function renderFiles(){const list=S.files.filter(f=>fcat==='all'||f.cat===fcat).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  const cnt=k=>S.files.filter(f=>f.cat===k).length;
  $('fil').innerHTML=`<label class="drop" id="drop"><b>העלאת קבצים</b><span>כרטיסי טיסה, אישורי מלון, כרטיסי כניסה, ביטוח, צילום דרכון. תמונות ו-PDF. נשמרים במכשיר ועובדים גם בלי אינטרנט.</span><input type="file" id="fup" multiple accept="image/*,application/pdf,.ics" hidden></label>
  <div class="chips" id="fcats" style="margin-top:14px"><button data-k="all" aria-pressed="${fcat==='all'}">הכל (${S.files.length})</button>${Object.entries(FC).filter(([k])=>cnt(k)).map(([k,v])=>`<button data-k="${k}" aria-pressed="${fcat===k}">${v} (${cnt(k)})</button>`).join('')}</div>
  ${list.length?`<div class="grid">${list.map(f=>{const b=f.bookingId&&byId('bookings',f.bookingId);return`<button class="fc" data-a="showfile" data-id="${esc(f.id)}"><div class="th">${isImg(f)?`<img data-fid="${esc(f.id)}" alt="">`:`<span>${/pdf/.test(f.type||'')?'PDF':/calendar|ics/.test(f.type+f.name)?'ICS':'קובץ'}</span>`}</div><div class="nm">${esc(f.name)}<small>${esc(FC[f.cat]||'אחר')}${b?' · '+esc(b.title):''}</small></div></button>`}).join('')}</div>`:`<div class="empty" style="margin-top:14px"><b>${S.files.length?'אין קבצים בקטגוריה הזו':'עוד אין קבצים'}</b>כל מה שתעלי יהיה פה בלי לחפש במייל, ואפשר לצרף כל קובץ להזמנה.</div>`}`;
  for(const im of $('fil').querySelectorAll('img[data-fid]')){const f=byId('files',im.dataset.fid);fileUrl(f).then(u=>{if(u)im.src=u})}
  $('fup').onchange=e=>upload([...e.target.files]);
  const d=$('drop');d.ondragover=e=>{e.preventDefault();d.classList.add('on')};d.ondragleave=()=>d.classList.remove('on');d.ondrop=e=>{e.preventDefault();d.classList.remove('on');upload([...e.dataTransfer.files])};
  $('fcats').onclick=e=>{const b=e.target.closest('button');if(!b)return;fcat=b.dataset.k;renderFiles()}}
async function upload(files){let n=0;for(const f of files){const id=uid();
    try{await blobPut(id,f);const g=/טיס|flight|boarding|\.ics$/i.test(f.name)?'flight':/hotel|מלון|booking|airbnb/i.test(f.name)?'stay':/ticket|כרטיס|colosse|vatican/i.test(f.name)?'tickets':/insur|ביטוח/i.test(f.name)?'insurance':/passport|דרכון/i.test(f.name)?'id':'other';
      S.files.push({id,name:f.name||'קובץ',type:f.type,size:f.size,cat:g,bookingId:'',createdAt:Date.now()});n++}catch(e){note('השמירה נכשלה: אין מספיק מקום במכשיר?')}}
  save('files');refresh();if(n)note(`נשמרו ${n} קבצים. לחצי על קובץ כדי לצרף אותו להזמנה.`)}
function showFile(id,confirmDel){const f=byId('files',id);if(!f)return;
  open(head(f.name)+`${isImg(f)?`<img class="prev" id="fprev" alt="${esc(f.name)}">`:''}
  <div class="acts"><button class="btn dark" data-a="openfile" data-id="${esc(id)}">פתיחת הקובץ</button>${/calendar|\.ics$/i.test(f.type+' '+f.name)?`<button class="btn" data-a="fics" data-id="${esc(id)}">יצירת הזמנות מהקובץ</button>`:''}</div>
  <label class="f" for="fn">שם</label><input class="inp" id="fn" value="${esc(f.name)}">
  <label class="f" for="fcat">קטגוריה</label><select class="inp" id="fcat">${Object.entries(FC).map(([k,v])=>`<option value="${k}" ${f.cat===k?'selected':''}>${v}</option>`).join('')}</select>
  <label class="f" for="fbk">שייך להזמנה</label><select class="inp" id="fbk"><option value="">ללא</option>${S.bookings.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(b=>`<option value="${esc(b.id)}" ${f.bookingId===b.id?'selected':''}>${esc(fmtShort(b.date))} · ${esc(b.title)}</option>`).join('')}</select>
  <div class="acts">${confirmDel?`<button class="btn pri" data-a="delfileok" data-id="${esc(id)}">כן, למחוק לגמרי</button><button class="btn" data-a="showfile" data-id="${esc(id)}">ביטול</button>`:`<button class="btn warn" data-a="delfile" data-id="${esc(id)}">מחיקת הקובץ</button>`}</div>`);
  if(isImg(f))fileUrl(f).then(u=>{const im=$('fprev');if(im&&u)im.src=u});
  $('fn').onchange=e=>e.target.value.trim()&&upd('files',id,{name:e.target.value.trim()});
  $('fcat').onchange=e=>upd('files',id,{cat:e.target.value});
  $('fbk').onchange=e=>upd('files',id,{bookingId:e.target.value})}

/* ---------- expenses ---------- */
let ecur='EUR',ecat='food';
const toILS=e=>e.currency==='EUR'?(+e.amount)*(+trip.rate||3.9):+e.amount;
function renderExp(){const ex=S.expenses.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||0)-(a.createdAt||0));
  const tot=ex.reduce((s,e)=>s+toILS(e),0),rate=+trip.rate||3.9,bud=+trip.budget||0;
  const field=ex.filter(e=>e.cat!=='flight'&&e.cat!=='stay');const days=new Set(field.map(e=>e.date)).size;const daily=field.reduce((s,e)=>s+toILS(e),0);
  const pct=bud?Math.min(100,tot/bud*100):0;
  const byCat=Object.keys(EC).map(k=>[k,ex.filter(e=>e.cat===k).reduce((s,e)=>s+toILS(e),0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);const mx=byCat[0]?.[1]||1;
  let h=`<div class="tot"><div class="sm">סך הכל הוצאתי</div><div class="big">${esc(money(tot,'ILS'))}</div><div class="sm">${esc(money(tot/rate,'EUR'))} · שער ${esc(rate)} ₪ לאירו</div>
  ${bud?`<div class="meter ${tot>bud?'over':''}"><i style="width:${pct.toFixed(1)}%"></i></div><div class="sm" style="margin-top:6px">${tot>bud?`חריגה של ${esc(money(tot-bud,'ILS'))} מהתקציב`:`נשארו ${esc(money(bud-tot,'ILS'))} מתוך ${esc(money(bud,'ILS'))}`}</div>`:`<div class="sm" style="margin-top:10px"><button class="btn" data-a="settings" style="background:rgb(255 255 255/.14);border-color:rgb(255 255 255/.3);color:#fff">הגדרת תקציב</button></div>`}
  <div class="stats"><div><b>${ex.length}</b>הוצאות</div><div><b>${days?esc(money(daily/days,'ILS')):'—'}</b>ממוצע ליום בשטח</div><div><b>${esc(money(ex.filter(e=>e.date===todayStr()).reduce((s,e)=>s+toILS(e),0),'ILS'))}</b>היום</div></div></div>
  <form class="qa" id="qa"><div class="amt"><input class="inp" id="e_amt" type="number" inputmode="decimal" min="0" step="any" placeholder="0" aria-label="סכום" required><div class="cur" id="ecur"><button type="button" data-c="EUR" aria-pressed="${ecur==='EUR'}">€</button><button type="button" data-c="ILS" aria-pressed="${ecur==='ILS'}">₪</button></div></div>
  <div class="chips" id="ecats">${Object.entries(EC).map(([k,v])=>`<button type="button" data-k="${k}" aria-pressed="${ecat===k}">${v[0]}</button>`).join('')}</div>
  <div class="row" style="margin-top:4px"><input class="inp" id="e_title" placeholder="על מה? (למשל: ג׳לטו בטרסטוורה)" style="flex:2 1 180px"><input class="inp" id="e_date" type="date" value="${todayStr()}" aria-label="תאריך"></div>
  <div class="acts"><button class="btn pri" type="submit" style="flex:1">הוספת הוצאה</button></div></form>`;
  if(byCat.length)h+=`<h2 class="sec">לאן הלך הכסף</h2><div class="bars">${byCat.map(([k,v])=>`<div class="r"><span>${EC[k][0]}</span><div class="tr"><i style="width:${(v/mx*100).toFixed(1)}%;background:${EC[k][1]}"></i></div><b>${esc(money(v,'ILS'))}</b></div>`).join('')}</div>`;
  if(ex.length){h+=`<h2 class="sec">כל ההוצאות</h2>`;let last=null;for(const e of ex){if(e.date!==last){const ds=ex.filter(x=>x.date===e.date).reduce((s,x)=>s+toILS(x),0);h+=`<div class="day" style="display:flex;justify-content:space-between"><span>${esc(fmtDay(e.date)||'בלי תאריך')}</span><span>${esc(money(ds,'ILS'))}</span></div>`;last=e.date}
    h+=`<button class="ex" data-a="showexp" data-id="${esc(e.id)}"><span class="dot" style="background:${(EC[e.cat]||EC.other)[1]}"></span><div>${esc(e.title||(EC[e.cat]||EC.other)[0])}<small>${esc((EC[e.cat]||EC.other)[0])}${e.note?' · '+esc(e.note):''}</small></div><b>${esc(money(+e.amount,e.currency))}${e.currency==='EUR'?`<small>${esc(money(toILS(e),'ILS'))}</small>`:''}</b></button>`}}
  else h+=`<div class="empty" style="margin-top:18px"><b>עוד לא נרשמו הוצאות</b>רשמי כל קפה, כרטיס ומונית, ותראי כמה הוצאת ועל מה.</div>`;
  $('exp').innerHTML=h;
  $('ecur').onclick=e=>{const b=e.target.closest('button');if(!b)return;ecur=b.dataset.c;for(const x of $('ecur').children)x.setAttribute('aria-pressed',x===b)};
  $('ecats').onclick=e=>{const b=e.target.closest('button');if(!b)return;ecat=b.dataset.k;for(const x of $('ecats').children)x.setAttribute('aria-pressed',x===b)};
  $('qa').onsubmit=e=>{e.preventDefault();const a=+$('e_amt').value;if(!(a>0))return;add('expenses',{title:$('e_title').value.trim(),amount:a,currency:ecur,cat:ecat,date:$('e_date').value||todayStr(),note:''});note('נוספה הוצאה')}}
function showExp(id,confirmDel){const e=byId('expenses',id);if(!e)return;
  open(head('עריכת הוצאה')+`<form id="ef"><div class="row"><div><label class="f" for="x_amt">סכום</label><input class="inp" id="x_amt" type="number" step="any" min="0" value="${esc(e.amount)}"></div><div style="flex:none"><label class="f">מטבע</label><div class="cur" id="xcur"><button type="button" data-c="EUR" aria-pressed="${e.currency==='EUR'}">€</button><button type="button" data-c="ILS" aria-pressed="${e.currency!=='EUR'}">₪</button></div></div></div>
  <label class="f" for="x_title">על מה</label><input class="inp" id="x_title" value="${esc(e.title)}">
  <label class="f" for="x_cat">קטגוריה</label><select class="inp" id="x_cat">${Object.entries(EC).map(([k,v])=>`<option value="${k}" ${e.cat===k?'selected':''}>${v[0]}</option>`).join('')}</select>
  <label class="f" for="x_date">תאריך</label><input class="inp" type="date" id="x_date" value="${esc(e.date)}">
  <div class="acts"><button class="btn pri" type="submit">שמירה</button>${confirmDel?`<button type="button" class="btn pri" data-a="delexpok" data-id="${esc(id)}">כן, למחוק</button>`:`<button type="button" class="btn warn" data-a="delexp" data-id="${esc(id)}">מחיקה</button>`}</div></form>`);
  let cur=e.currency==='EUR'?'EUR':'ILS';
  $('xcur').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;cur=b.dataset.c;for(const x of $('xcur').children)x.setAttribute('aria-pressed',x===b)};
  $('ef').onsubmit=ev=>{ev.preventDefault();upd('expenses',id,{amount:+$('x_amt').value||0,currency:cur,title:$('x_title').value.trim(),cat:$('x_cat').value,date:$('x_date').value});close()}}

/* ---------- settings & backup ---------- */
function showSettings(){open(head('הגדרות')+`<form id="sf"><div class="row"><div><label class="f" for="s_start">יציאה</label><input class="inp" type="date" id="s_start" value="${esc(trip.start)}"></div><div><label class="f" for="s_end">חזרה</label><input class="inp" type="date" id="s_end" value="${esc(trip.end)}"></div></div>
  <label class="f" for="s_bud">תקציב לטיול (₪)</label><input class="inp" id="s_bud" type="number" min="0" step="any" value="${esc(trip.budget||'')}" placeholder="למשל 8000">
  <label class="f" for="s_rate">שער האירו בשקלים</label><input class="inp" id="s_rate" type="number" min="0" step="0.01" value="${esc(trip.rate)}">
  <div class="acts"><button class="btn pri" type="submit">שמירה</button></div></form>
  <h2 class="sec">גוגל מפות</h2><p class="sub" style="margin:0">${G?'מחובר.':'לא מחובר.'}</p><div class="acts"><button class="btn" data-a="changekey">${getKey()?'החלפת מפתח':'חיבור לגוגל מפות'}</button></div>
  <h2 class="sec">גיבוי</h2><p class="sub" style="margin:0">הנתונים והקבצים נשמרים רק במכשיר הזה. כדאי לשמור גיבוי, ובעזרתו להעביר הכל לטלפון אחר.</p>
  <div class="acts"><button class="btn dark" data-a="export">שמירת גיבוי</button><label class="btn" style="cursor:pointer">טעינת גיבוי<input type="file" id="impin" accept=".json,application/json" hidden></label></div><div id="impmsg"></div>`);
  $('sf').onsubmit=e=>{e.preventDefault();saveTrip({start:$('s_start').value,end:$('s_end').value,budget:+$('s_bud').value||0,rate:+$('s_rate').value||3.9});close()};
  $('impin').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const n=await importBackup(JSON.parse(await f.text()));$('impmsg').innerHTML=`<p class="msg okc">נטענו ${n} פריטים.</p>`}catch(err){$('impmsg').innerHTML='<p class="msg bad">הקובץ לא נראה כמו גיבוי של האפליקציה.</p>'}}}
const b64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
async function exportBackup(){const files=[];for(const f of S.files){const b=await blobGet(f.id).catch(()=>null);files.push({...f,data:b?await b64(b):''})}
  const out={app:'rome-trip',v:1,trip,places:S.places,bookings:S.bookings,expenses:S.expenses,files};
  download(`rome-backup-${todayStr()}.json`,new Blob([JSON.stringify(out)],{type:'application/json'}))}
async function importBackup(d){if(!d||d.app!=='rome-trip')throw new Error('bad');let n=0;
  if(d.trip)trip={...trip,...d.trip};
  for(const c of['places','bookings','expenses']){for(const x of d[c]||[]){if(!x||!x.id)continue;const i=S[c].findIndex(y=>y.id===x.id);if(i>=0)S[c][i]=x;else S[c].push(x);n++}}
  for(const f of d.files||[]){if(!f||!f.id)continue;const{data,...rec}=f;if(data){const blob=await (await fetch(data)).blob();await blobPut(f.id,blob)}const i=S.files.findIndex(y=>y.id===f.id);if(i>=0)S.files[i]=rec;else S.files.push(rec);n++}
  for(const c of[...COLS,'trip'])save(c);refresh();if(map)fitAll();return n}

/* ---------- clicks ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,id=b.dataset.id;
  const act={close,settings:showSettings,tab:()=>go(b.dataset.t),list:()=>{routeSel=null;showList()},addplace:()=>{draft=null;showPlaceForm()},showplace:()=>showPlace(id),editplace:()=>showPlaceForm(id),delplace:()=>showPlace(id,true),delplaceok:()=>{del('places',id);close()},
   goplace:()=>{const p=byId('places',id);showPlace(id);focus(p)},pick:startPick,pickok:()=>endPick(true),pickcancel:()=>endPick(false),
   gadd:()=>{if(!gRes)return;const nid=add('places',{...gRes,type:b.dataset.k,tip:'',notes:'',visited:false});showPlace(nid)},
   rstart:()=>{routeSel=[];showList()},rcancel:()=>{routeSel=null;showList()},rtoggle:()=>{const i=routeSel.indexOf(id);if(i>=0)routeSel.splice(i,1);else if(routeSel.length<10)routeSel.push(id);showList()},rgo:openRoute,
   addbk:()=>showBkForm(),showbk:()=>showBk(id),editbk:()=>showBkForm(id),delbk:()=>showBk(id,true),delbkok:()=>{for(const f of S.files)if(f.bookingId===id)f.bookingId='';save('files');del('bookings',id);close()},
   ics:()=>{const x=byId('bookings',id);if(x)download((x.title||'booking').replace(/[^\w֐-׿ -]/g,'')+'.ics',new Blob([icsFor(x)],{type:'text/calendar'}))},
   openfile:()=>openFile(id),showfile:()=>showFile(id),delfile:()=>showFile(id,true),delfileok:async()=>{await blobDel(id);if(urls[id]){URL.revokeObjectURL(urls[id]);delete urls[id]}del('files',id);close()},
   fics:async()=>{const bl=await blobGet(id);if(bl){await importIcs(await bl.text());close();go('reminders')}},
   showexp:()=>showExp(id),delexp:()=>showExp(id,true),delexpok:()=>{del('expenses',id);close()},
   savekey:()=>{const k=$('kin').value.trim();if(!k)return;try{localStorage.setItem(KEY,k)}catch(e){}if(window.google&&window.google.maps)location.reload();else loadGoogle()},
   nokey:()=>{$('keycard').hidden=true;showList()},changekey:()=>{close();go('map');keyCard()},export:exportBackup};
  act[a]?.()});

function refresh(){header();drawMarkers();if(tab==='reminders')renderRem();else if(tab==='files')renderFiles();else if(tab==='expenses'){const f=document.activeElement;if(f&&$('exp').contains(f)&&f.matches('input'))return;renderExp()}}
setInterval(()=>{header();if(tab==='reminders'&&sheet.hidden)renderRem()},60000);

/* ---------- boot ---------- */
load();route();loadGoogle();
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
