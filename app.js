import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const $=id=>document.getElementById(id),cfg=window.MAGAZZINO_CONFIG;let db,user,profile,shelves=[],items=[],moves=[],people=[],selected='',current=null;
const show=(id,on)=>$(id).classList.toggle('hidden',!on),element=(tag,text,cls)=>{let n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n},button=(label,fn,cls)=>{let b=element('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
function notice(t){$('notice').textContent=t;clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('notice').textContent='',7000)}
async function query(p){let {data,error}=await p;if(error)throw error;return data}const isAdmin=()=>profile?.role==='admin';
async function load(){[shelves,items,moves,people]=await Promise.all([query(db.from('shelves').select('*').order('code')),query(db.from('items').select('*').order('shelf_code').order('name').limit(5000)),query(db.from('movements').select('*').order('happened_at',{ascending:false}).limit(5000)),query(db.from('profiles').select('*'))]);profile=people.find(p=>p.id===user.id);if(!shelves.some(s=>s.code===selected))selected=shelves[0]?.code||'';render()}
function navigate(page){if(page==='users'&&!isAdmin())return;document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));document.querySelectorAll('.page').forEach(s=>show(s.id,s.id===page));$('pageTitle').textContent={dashboard:'Dashboard',shelves:'Ripiani',inventory:'Inventario',history:'Movimenti',users:'Utenti'}[page]}
function shelfButtons(box,search=''){box.replaceChildren();for(let s of shelves){let count=items.filter(i=>i.shelf_code===s.code),match=s.code.toLowerCase().includes(search)||count.some(x=>(x.name+' '+x.sku+' '+x.notes).toLowerCase().includes(search));if(search&&!match)continue;let b=button(s.code,()=>{selected=s.code;renderShelves();navigate('shelves')},'slot'+(selected===s.code?' selected':''));const state=s.pallet_state||'empty';
 const label=state==='out'?'PALLET ESTRATTO':state==='present'?'PALLET PRESENTE':'VUOTO';
 b.append(element('span',label,'shelf-status '+(state==='out'?'shelf-status-out':state==='present'?'shelf-status-present':'shelf-status-empty')));
 if(state==='out')b.classList.add('pallet-out');box.append(b)}}
function itemRow(x){const blocked=shelves.find(s=>s.code===x.shelf_code)?.pallet_state==='out';let r=element('div',undefined,'row'),d=element('div',undefined,'details');d.append(element('strong',x.name),element('small','Ripiano '+x.shelf_code+(x.sku?' · Codice '+x.sku:'')));d.append(element('span','Presenti: '+x.present_qty,'pill green'),element('span','Estratti: '+x.extracted_qty,'pill orange'));if(x.notes)d.append(element('small',x.notes));let a=element('div',undefined,'actions');let editBtn=button('Modifica',()=>edit(x));editBtn.disabled=blocked;a.append(editBtn);for(let [label,action,qty] of [['Preleva oggetto','ESTRATTO',x.present_qty],['Restituisci','RESTITUITO',x.extracted_qty],['Sposta','SPOSTAMENTO',1]]){let b=button(label,()=>movement(x,action));b.disabled=!qty||blocked;a.append(b)}if(isAdmin()){let del=button('Elimina',()=>remove(x),'danger');del.disabled=blocked;a.append(del)}r.append(d,a);return r}
function renderList(box,list){box.replaceChildren(...list.map(itemRow));if(!list.length)box.append(element('p','Nessun articolo in questa selezione.','sub'))}
function renderShelves(){shelfButtons($('shelfGrid'),$('shelfSearch').value.toLowerCase().trim());shelfButtons($('dashboardGrid'));$('shelfTitle').textContent='Ripiano '+selected;renderPalletControls();renderList($('shelfItems'),items.filter(x=>x.shelf_code===selected))}

function renderPalletControls(){
 const box=$('palletControls');if(!box)return;box.replaceChildren();
 const s=shelves.find(x=>x.code===selected);if(!s)return;
 const state=s.pallet_state||'empty';
 box.append(element('span',state==='out'?'● PALLET PRELEVATO':state==='present'?'● PALLET PRESENTE':'● RIPIANO LIBERO','pallet-state '+state));
 $('addItem').disabled=state==='out';
 if(state==='present'){
  box.append(button('Preleva pallet',()=>palletAction('take')));
  box.append(button('Sposta pallet',()=>palletAction('transfer')));
 }else if(state==='out')box.append(button('Restituisci pallet',()=>palletAction('return')));
 else box.append(button('Aggiungi pallet',()=>palletAction('create')));
}
function palletAction(kind){
 const s=shelves.find(x=>x.code===selected),count=items.filter(x=>x.shelf_code===selected).length;
 if(!s)return;
 if(kind==='transfer'){
  const free=shelves.filter(x=>x.code!==selected&&(x.pallet_state||'empty')==='empty');
  if(!free.length){notice('Nessun ripiano libero');return}
  const d=$('palletDestination');d.replaceChildren(...free.map(x=>new Option(x.code,x.code)));
  $('palletTransferDialog').showModal();return;
 }
 const title={take:'Preleva pallet',return:'Restituisci pallet',create:'Aggiungi pallet'}[kind];
 const next={take:'PALLET PRELEVATO',return:'PALLET PRESENTE',create:'PALLET PRESENTE'}[kind];
 if(!confirm(title+'\nRipiano: '+selected+'\nArticoli associati: '+count+'\nNuovo stato: '+next+'\nConfermi?'))return;
 palletRpc(kind,null);
}
async function palletRpc(kind,destination){
 try{
  await query(db.rpc('pallet_operation',{p_shelf:selected,p_action:kind,p_target:destination||null}));
  $('palletTransferDialog').close();await load();notice('Operazione pallet registrata');
 }catch(e){notice(e.message)}
}
$('palletTransferForm').addEventListener('submit',e=>{
 e.preventDefault();const dest=$('palletDestination').value;
 if(!confirm('Conferma spostamento europallet\nOrigine: '+selected+'\nDestinazione: '+dest+'\nArticoli associati: '+items.filter(x=>x.shelf_code===selected).length+'\nTutti gli oggetti seguiranno il pallet.'))return;
 palletRpc('transfer',dest);
});

function inventoryFiltered(){let term=$('itemSearch').value.toLowerCase().trim(),status=$('itemState').value;return items.filter(x=>(x.name+' '+x.sku+' '+x.shelf_code+' '+x.notes).toLowerCase().includes(term)&&(status==='all'||(status==='present'&&x.present_qty>0)||(status==='extracted'&&x.extracted_qty>0)))}
function renderInventory(){renderList($('allItems'),inventoryFiltered())}
function filteredMoves(){let term=$('historySearch').value.toLowerCase().trim(),type=$('historyType').value,who=$('historyUser').value,from=$('historyFrom').value,to=$('historyTo').value;return moves.filter(m=>!['RETTIFICA+','RETTIFICA-'].includes(m.action)&&(m.item_name+' '+m.shelf_code+' '+(m.destination||'')).toLowerCase().includes(term)&&(!type||m.action===type)&&(!who||m.actor===who)&&(!from||m.happened_at.slice(0,10)>=from)&&(!to||m.happened_at.slice(0,10)<=to))}
function renderHistory(){let box=$('historyRows');box.replaceChildren(...filteredMoves().map(m=>{let row=element('div',undefined,'row'),p=people.find(x=>x.id===m.actor);row.append(element('div',m.action+' · '+m.item_name+' · '+m.shelf_code+' · '+m.quantity+(m.destination?' · '+m.destination:'')),element('small',new Date(m.happened_at).toLocaleString('it-IT')+' · '+(p?.display_name||m.actor||'Sistema')));return row}));if(!box.childNodes.length)box.append(element('p','Nessun movimento.'))}
function filters(){let t=$('historyType'),u=$('historyUser'),oldT=t.value,oldU=u.value;t.replaceChildren(new Option('Tutte le operazioni',''),...Array.from(new Set(moves.filter(m=>!['RETTIFICA+','RETTIFICA-'].includes(m.action)).map(m=>m.action))).sort().map(x=>new Option(x,x)));u.replaceChildren(new Option('Tutti gli operatori',''),...people.map(p=>new Option(p.display_name||p.id,p.id)));t.value=oldT;u.value=oldU}
function renderUsers(){
  const box=$('userRows');
  box.replaceChildren();
  if(!isAdmin())return;
  for(const p of people){
    const row=element('div',undefined,'row');
    const details=element('div',undefined,'user-details');
    const name=element('strong',p.display_name||p.id);
    const badge=element('span',p.role==='admin'?'★ AMMINISTRATORE':'OPERATORE',p.role==='admin'?'role-admin':'role-operator');
    details.append(name,badge);
    const select=element('select');
    select.setAttribute('aria-label','Ruolo di '+(p.display_name||p.id));
    select.append(new Option('Operatore','operator'),new Option('Amministratore','admin'));
    select.value=p.role;
    select.addEventListener('change',async()=>{
      if(p.id===user.id&&!confirm('Vuoi cambiare il tuo ruolo?')){select.value=p.role;return}
      try{
        await query(db.from('profiles').update({role:select.value}).eq('id',p.id));
        await load();
        notice('Ruolo aggiornato');
      }catch(e){notice(e.message);select.value=p.role}
    });
    row.append(details,select);
    box.append(row);
  }
}

function render(){let sum=k=>items.reduce((n,x)=>n+(x[k]||0),0);$('stats').replaceChildren(...[['Ripiani',shelves.length],['Articoli',items.length],['Pezzi presenti',sum('present_qty')],['Pezzi estratti',sum('extracted_qty')]].map(([label,n])=>{let d=element('div',undefined,'stat');d.append(element('small',label),element('b',n));return d}));$('identity').replaceChildren(element('span',profile?.display_name||user.email),button('Esci',()=>db.auth.signOut()));document.querySelector('[data-page="users"]').style.display=isAdmin()?'':'none';renderShelves();renderInventory();filters();renderHistory();renderUsers()}
function options(id){$(id).replaceChildren(...shelves.map(s=>new Option(s.code,s.code)))}
function edit(x){if(shelves.find(s=>s.code===(x?.shelf_code||selected))?.pallet_state==='out'){notice('Pallet prelevato: operazione bloccata');return}$('editForm').reset();$('editId').value=x?.id||'';$('editTitle').textContent=x?'Modifica articolo':'Nuovo articolo';options('editShelf');$('editShelf').value=x?.shelf_code||selected;$('editShelf').disabled=!!x;$('editName').value=x?.name||'';$('editSku').value=x?.sku||'';$('editNotes').value=x?.notes||'';$('verified').checked=x?.qty_verified||false;show('initialBox',!x);show('correctionBox',false);$('editDialog').showModal()}
function movement(x,action){current={x,action};$('moveForm').reset();$('moveTitle').textContent=({ESTRATTO:'Preleva',RESTITUITO:'Restituisci',SPOSTAMENTO:'Sposta'})[action]+' · '+x.name;show('moveQtyBox',action!=='SPOSTAMENTO');show('moveShelfBox',action==='SPOSTAMENTO');$('moveQty').required=action!=='SPOSTAMENTO';$('moveQty').max=action==='RESTITUITO'?x.extracted_qty:x.present_qty;options('moveShelf');$('moveShelf').value=shelves.find(s=>s.code!==x.shelf_code)?.code||x.shelf_code;$('moveDialog').showModal()}
async function remove(x){if(!confirm('Eliminare definitivamente "'+x.name+'"? Lo storico resta conservato.'))return;try{await query(db.from('items').delete().eq('id',x.id));await load();notice('Articolo eliminato')}catch(e){notice(e.message)}}
$('editForm').addEventListener('submit',async e=>{e.preventDefault();let id=$('editId').value,qty=Number($('initialQty').value),delta=Number($('qtyDelta').value);if(!id&&(!Number.isInteger(qty)||qty<0||qty>1000000)){notice('Quantità iniziale non valida');return}if(id&&(!Number.isInteger(delta)||Math.abs(delta)>1000000)){notice('Rettifica non valida');return}try{let common={p_name:$('editName').value,p_sku:$('editSku').value,p_notes:$('editNotes').value,p_verified:$('verified').checked};if(id)await query(db.rpc('edit_item_v21',{p_id:id,...common,p_delta:0,p_reason:$('editReason').value}));else await query(db.rpc('add_item',{...common,p_shelf:$('editShelf').value,p_qty:qty}));$('editDialog').close();await load();notice('Articolo salvato')}catch(err){notice(err.message)}});
$('moveForm').addEventListener('submit',async e=>{e.preventDefault();let {x,action}=current,n=Number($('moveQty').value);if(action!=='SPOSTAMENTO'&&(!Number.isInteger(n)||n<1||n>Number($('moveQty').max))){notice('Quantità non disponibile');return}try{if(action==='SPOSTAMENTO')await query(db.rpc('transfer_item',{p_id:x.id,p_shelf:$('moveShelf').value}));else await query(db.rpc('move_item',{p_id:x.id,p_action:action,p_qty:n,p_destination:''}));$('moveDialog').close();await load();notice('Movimento registrato')}catch(err){notice(err.message)}});
function exportCsv(name,headers,rows){const escape=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};let text='\ufeff'+[headers,...rows].map(r=>r.map(escape).join(';')).join('\r\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('exportItems').addEventListener('click',()=>exportCsv('Magazzino55_inventario',['Ripiano','Articolo','Codice','Presenti','Estratti','Note'],inventoryFiltered().map(x=>[x.shelf_code,x.name,x.sku,x.present_qty,x.extracted_qty,x.notes])));
$('exportHistory').addEventListener('click',()=>exportCsv('Magazzino55_movimenti',['Data','Azione','Articolo','Ripiano','Quantità','Dettaglio','Operatore'],filteredMoves().map(m=>[new Date(m.happened_at).toLocaleString('it-IT'),m.action,m.item_name,m.shelf_code,m.quantity,m.destination,people.find(p=>p.id===m.actor)?.display_name||m.actor])));
for(let id of ['shelfSearch','itemSearch','itemState','historySearch','historyType','historyUser','historyFrom','historyTo'])$(id).addEventListener('input',id==='shelfSearch'?renderShelves:id.startsWith('history')?renderHistory:renderInventory);
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));$('goShelves').addEventListener('click',()=>navigate('shelves'));$('addItem').addEventListener('click',()=>edit(null));document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();try{await query(db.auth.signInWithPassword({email:$('email').value,password:$('password').value}))}catch(err){notice(err.message)}});
async function session(){try{let {data:{user:u},error}=await db.auth.getUser();if(error&&error.name!=='AuthSessionMissingError')throw error;user=u;show('login',!user);show('app',!!user);if(user)await load();else $('identity').replaceChildren()}catch(e){notice('Errore connessione: '+e.message)}}
if(!cfg?.supabaseUrl?.startsWith('https://')||!cfg?.supabaseAnonKey||cfg.supabaseAnonKey.startsWith('INSERISCI'))show('setup',true);else{db=createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);db.auth.onAuthStateChange(()=>setTimeout(session,0));session();setInterval(()=>{if(user)load().catch(e=>notice(e.message))},20000)}
