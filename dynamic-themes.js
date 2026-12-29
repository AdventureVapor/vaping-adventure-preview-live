/* Device-local theme rotation; independent of diary and cloud storage. */
(() => {
"use strict";
const KEY="mva_dynamic_theme_v1", THEME="mva_theme", modes=["fixed","random","periodic"], speeds=["login","day","week","month"];
const defaults=()=>({mode:"fixed",scope:"all",selected:[],speed:"login",lastPeriod:null});
const enumValue=(value,allowed,fallback)=>allowed.includes(value)?value:fallback;
function normalize(raw,ids){
 const r=raw&&typeof raw==="object"?raw:{};
 const selected=Array.isArray(r.selected)?[...new Set(r.selected.filter(x=>ids.includes(x)))]:[];
 return {mode:enumValue(r.mode,modes,"fixed"),scope:r.scope==="selected"&&selected.length?"selected":"all",selected,speed:enumValue(r.speed,speeds,"login"),lastPeriod:Number.isSafeInteger(r.lastPeriod)?r.lastPeriod:null};
}
function period(speed,date=new Date()){
 const day=Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
 return speed==="day"?day:speed==="week"?Math.floor((day+3)/7):speed==="month"?date.getFullYear()*12+date.getMonth():null;
}
function nextTheme(config,ids,current,steps=1,rng=Math.random,reset=false){
 const pool=config.scope==="selected"?config.selected:ids;
 if(!pool.length||config.mode==="fixed")return ids.includes(current)?current:ids[0];
 if(config.mode==="random"){
  const choices=pool.length>1?pool.filter(id=>id!==current):pool;
  return choices[Math.min(choices.length-1,Math.floor(rng()*choices.length))];
 }
 const currentIndex=pool.indexOf(current);
 return pool[reset||currentIndex<0?0:(currentIndex+Math.max(1,steps))%pool.length];
}
const copy={
 de:{title:"Dynamische Design-Modi",mode:"Design-Modus",fixed:"Festes Design",random:"Random Design Mode (zufällig)",periodic:"Periodic Design Change (Reihenfolge)",scope:"Theme-Auswahl",all:"Alle Themes",selected:"Nur ausgewählte Themes",speed:"Design wechseln",login:"Bei jeder Anmeldung",day:"Jeden Tag",week:"Jede Woche",month:"Jeden Monat",available:"Alle verfügbaren Themes",chosen:"Ausgewählte Themes",theme:"Theme",add:"Zur Auswahl hinzufügen",remove:"Aus Auswahl entfernen",up:"Nach oben",down:"Nach unten",save:"Übernehmen",active:"Aktives Design",empty:"Keine Themes ausgewählt",required:"Wähle mindestens ein Theme aus.",local:"Die Einstellungen gelten auf diesem Gerät. Bei festem Design wähle wie gewohnt eines der Designs. Die Auswahl wird erst mit Übernehmen gespeichert.",order:"Der periodische Wechsel nutzt die Reihenfolge der ausgewählten Themes von oben nach unten. Die Reihe wiederholt sich.",saved:"Gespeichert",select:"Auswählen",loginNote:"Der Wechsel bei Anmeldung erfolgt erst nach einer erfolgreichen Cloud-Anmeldung."},
 en:{title:"Dynamic design modes",mode:"Design mode",fixed:"Fixed design",random:"Random design mode",periodic:"Periodic design change (in order)",scope:"Theme selection",all:"All themes",selected:"Selected themes only",speed:"Change design",login:"Every sign-in",day:"Every day",week:"Every week",month:"Every month",available:"All available themes",chosen:"Selected themes",theme:"Theme",add:"Add to selection",remove:"Remove from selection",up:"Move up",down:"Move down",save:"Apply",active:"Active design",empty:"No themes selected",required:"Select at least one theme.",local:"Settings apply to this device. Choose a fixed design as usual. Changes are saved when you select Apply.",order:"Periodic mode follows the selected themes from top to bottom and repeats.",saved:"Saved",select:"Select",loginNote:"Sign-in changes occur only after a successful cloud sign-in."},
 fr:{title:"Modes de thème dynamiques",mode:"Mode de thème",fixed:"Thème fixe",random:"Thème aléatoire",periodic:"Changement périodique (dans l’ordre)",scope:"Sélection de thèmes",all:"Tous les thèmes",selected:"Thèmes sélectionnés uniquement",speed:"Changer le thème",login:"À chaque connexion",day:"Chaque jour",week:"Chaque semaine",month:"Chaque mois",available:"Tous les thèmes disponibles",chosen:"Thèmes sélectionnés",theme:"Thème",add:"Ajouter à la sélection",remove:"Retirer de la sélection",up:"Monter",down:"Descendre",save:"Appliquer",active:"Thème actif",empty:"Aucun thème sélectionné",required:"Sélectionnez au moins un thème.",local:"Les réglages s’appliquent à cet appareil. Choisissez un thème fixe comme d’habitude. Les changements sont enregistrés avec Appliquer.",order:"Le mode périodique suit les thèmes sélectionnés de haut en bas puis recommence.",saved:"Enregistré",select:"Sélectionner",loginNote:"Le changement à la connexion intervient après une connexion cloud réussie."}
};
function create(options,onTheme){
 const ids=options.map(t=>t.id),themeName=id=>options.find(t=>t.id===id)?.name||id;
 let activeSession=null, timer=null;
 function read(){try{return normalize(JSON.parse(localStorage.getItem(KEY)||"null"),ids)}catch{return defaults()}}
 function write(c){localStorage.setItem(KEY,JSON.stringify(c))}
 function current(){const t=localStorage.getItem(THEME);return ids.includes(t)?t:ids[0]}
 function setTheme(id){if(ids.includes(id)&&current()!==id){localStorage.setItem(THEME,id);onTheme();return true}return false}
 function status(){document.querySelectorAll("[data-dynamic-active]").forEach(node=>{node.textContent=themeName(current())})}
 function tick(kind="clock",now=new Date()){
  const c=read();if(c.mode==="fixed")return false;
  const p=period(c.speed,now);
  let change=false,steps=1;
  if(c.speed==="login"){change=kind==="login"}
  else if(c.lastPeriod===null){c.lastPeriod=p;write(c)}
  else if(p>c.lastPeriod){steps=p-c.lastPeriod;c.lastPeriod=p;write(c);change=true}
  else if(p<c.lastPeriod){c.lastPeriod=p;write(c)} // clock correction, no unexpected switch
  if(change)setTheme(nextTheme(c,ids,current(),steps));
  status();return change;
 }
 function syncSession(session){
  if(session&&session!==activeSession){activeSession=session;tick("login")}
  else if(!session)activeSession=null;
 }
 function configure(draft){
  const old=read(), c=normalize(draft,ids);
  const changed=old.mode!==c.mode||old.scope!==c.scope||old.speed!==c.speed||JSON.stringify(old.selected)!==JSON.stringify(c.selected);
  c.lastPeriod=changed?period(c.speed):old.lastPeriod;
  write(c);
  if(changed&&c.mode!=="fixed"){const pool=c.scope==="selected"?c.selected:ids;
   // Starting a periodic sequence sets the first theme; random chooses a new one.
   const reset=c.mode==="periodic"&&(old.mode!==c.mode||old.scope!==c.scope||JSON.stringify(old.selected)!==JSON.stringify(c.selected));
   if(reset||old.mode!==c.mode||!pool.includes(current()))setTheme(nextTheme(c,ids,current(),1,Math.random,reset));
  }
  status();
 }
 function fixed(id){
  if(!ids.includes(id))return;
  const c=read();c.mode="fixed";c.lastPeriod=null;write(c);
  localStorage.setItem(THEME,id);onTheme();refresh();
 }
 function mount(host,lang){
  if(!host)return;
  host.dataset.dynamicThemeHost=lang||"de";
  const l=copy[lang]||copy.de;
  let draft=read(),left=new Set(),right=new Set();
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
  const btn=(txt,label,fn)=>{const b=el("button","dt-button",txt);b.type="button";b.setAttribute("aria-label",label);b.onclick=fn;return b};
  function render(note=""){
   host.replaceChildren();const h=el("h3","dt-title",l.title);host.append(h);
   const fields=el("div","dt-fields");
   function select(key,label,values,callback){const wrapper=el("label","dt-field");wrapper.append(el("span","",label));const control=el("select","dt-select");
    for(const value of values){const option=el("option","",l[value]);option.value=value;control.append(option)}control.value=draft[key];control.onchange=()=>{draft[key]=control.value;callback?.();render()};wrapper.append(control);fields.append(wrapper)}
   select("mode",l.mode,modes);
   if(draft.mode!=="fixed"){select("scope",l.scope,["all","selected"]);select("speed",l.speed,speeds)}
   host.append(fields);
   if(draft.mode!=="fixed"&&draft.scope==="selected"){
    const layout=el("div","dt-transfer");
    function table(title,rows,marked){
     const wrap=el("div","dt-list");wrap.append(el("h4","",title));
     const table=el("table","dt-table");table.setAttribute("aria-label",title);
     const head=table.createTHead().insertRow();for(const name of ["",l.theme]){const th=el("th","",name);th.scope="col";head.append(th)}
     const body=table.createTBody();
     for(const id of rows){const row=body.insertRow(),cell=row.insertCell(),label=el("label","dt-checkbox");const input=el("input");input.type="checkbox";input.checked=marked.has(id);input.setAttribute("aria-label",l.select+" "+themeName(id));input.onchange=()=>{input.checked?marked.add(id):marked.delete(id);updateButtons()};label.append(input);cell.append(label);const name=row.insertCell();const opt=options.find(t=>t.id===id);const swatch=el("span","dt-swatch");swatch.style.background=opt.swatches[2];swatch.setAttribute("aria-hidden","true");name.append(swatch,document.createTextNode(themeName(id)))}
     if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=2;cell.textContent=l.empty}
     wrap.append(table);return wrap
    }
    const available=ids.filter(id=>!draft.selected.includes(id));const actions=el("div","dt-transfer-actions");
    const add=btn("→",l.add,()=>{draft.selected.push(...available.filter(id=>left.has(id)));left.clear();render()});
    const remove=btn("←",l.remove,()=>{draft.selected=draft.selected.filter(id=>!right.has(id));right.clear();render()});
    const up=btn("↑",l.up,()=>{for(let i=1;i<draft.selected.length;i++)if(right.has(draft.selected[i])&&!right.has(draft.selected[i-1]))[draft.selected[i-1],draft.selected[i]]=[draft.selected[i],draft.selected[i-1]];render()});
    const down=btn("↓",l.down,()=>{for(let i=draft.selected.length-2;i>=0;i--)if(right.has(draft.selected[i])&&!right.has(draft.selected[i+1]))[draft.selected[i+1],draft.selected[i]]=[draft.selected[i],draft.selected[i+1]];render()});
    function updateButtons(){add.disabled=!available.some(id=>left.has(id));remove.disabled=!right.size;up.disabled=!draft.selected.some((id,i)=>i>0&&right.has(id)&&!right.has(draft.selected[i-1]));down.disabled=!draft.selected.some((id,i)=>i<draft.selected.length-1&&right.has(id)&&!right.has(draft.selected[i+1]))}
    actions.append(add,remove);const selected=table(l.chosen,draft.selected,right);const order=el("div","dt-order");order.append(up,down);selected.append(order);
    layout.append(table(l.available,available,left),actions,selected);host.append(layout);updateButtons();
   }
   if(draft.mode==="periodic")host.append(el("p","dt-hint",l.order));
   if(draft.mode!=="fixed"&&draft.speed==="login")host.append(el("p","dt-hint",l.loginNote));
   const footer=el("div","dt-footer"),active=el("span","dt-active",l.active+": ");const value=el("strong","",themeName(current()));value.dataset.dynamicActive="";active.append(value);
   const save=btn(l.save,l.save,()=>{if(draft.mode!=="fixed"&&draft.scope==="selected"&&!draft.selected.length){render(l.required);return}configure(draft);refresh(host);draft=read();render(l.saved)});
   save.classList.add("dt-save");footer.append(save,active);host.append(footer,el("p","dt-hint",l.local));
   if(note){const msg=el("p","dt-message",note);msg.setAttribute("role","status");host.append(msg)}
  }
  render();
 }
 function refresh(except){document.querySelectorAll("[data-dynamic-theme-host]").forEach(h=>{if(h!==except)mount(h,h.dataset.dynamicThemeHost)})}
 function start(){
  tick();if(timer===null)timer=setInterval(()=>tick(),30000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()});
  window.addEventListener("storage",e=>{if(e.key===KEY||e.key===THEME){onTheme();status();refresh()}});
 }
 return Object.freeze({start,syncSession,fixed,mount,read,tick,status,refresh,configure});
}
window.MVADynamicThemes=Object.freeze({create,normalize,period,nextTheme});
})();
