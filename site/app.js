import {DEFAULT_CHARACTER,characterId,characterEntries,CATEGORIES,PROFILE,STORAGE_KEY,LIMIT,taipeiToday,parseAmount,formatAmount,validateEntry,parseBackup,backupData,mergeEntries,summarize,filterEntries,categoryTotals,escapeHtml,csvData} from './ledger-core.js';
const $=id=>document.getElementById(id);
const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const categoryIcons=['sword','scissors','face','heart','scroll','paw','coin'];
const categoryBadge=category=>{const i=Math.max(0,CATEGORIES.indexOf(category));return `<span class="category-tag c${i}">${icon(categoryIcons[i])}${escapeHtml(category)}</span>`;};
let entries=[],versions={},cloudReady=false,editing=null,editingVersion=0,undo=null,toastTimer,pendingImport=null,mutating=false,readSequence=0;
let characters=[DEFAULT_CHARACTER],activeCharacter=DEFAULT_CHARACTER.id;
const currentCharacter=()=>characters.find(c=>c.id===activeCharacter)||DEFAULT_CHARACTER;
const currentEntries=()=>characterEntries(entries,activeCharacter);
const filters={month:taipeiToday().slice(0,7),query:'',category:'',currency:'',type:''};
$('month').value=filters.month;
const options=CATEGORIES.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
$('entry-category').innerHTML=options;$('filter-category').insertAdjacentHTML('beforeend',options);
$('character-image').src='https://open.api.nexon.com/static/maplestorytw/character/look/LKHPHIIEJHFFKKHBIJFGGAIMOOEPFLJMACCIGIIIFHGPDDHEECPGDJIDCGGHALMDGHOCGJKHMAKONBGFNBCOCLOMHIBPMHDHKBECIEBEBMPKIDPHDAOFMECOEBLDONPNOCJAKMFNMCBFJFGANDGMNDLAHFLPHELFMJGFABNDOOEOIOACHKFOHOGFICIKCCCKGNNIHOJKDCEIPCNEEEJOMPAGIAPLNJODEGIPPFOAJPHANFAHCCEDJACAHKBKBMNKMODKGILOIKLBPAHGIHEJFMMIANPDJMPEIIMIJIABAJJPMPNAHLMDCCIKNEEHKNGFGODEHODGPPBJPIIJCLOLIDFBDPEKLEAJGBCDGLCOJCAADBGEPCJMLGPEKNHLJCAKIKCCDPCEDDJMMMKLAJBFHIMCHGFJAEHJPCNHMMDLGNKBCGNMAJEJGIDABJFIENFNCBKPFPAIFHEPLFEBCMMNICDFJMHFHCFHLEIIPHIGIIHEKAILLHAMICILKIJHPHFFLCGHKDFOELHCGCAAFOEOPCBMDFMNHDONIOKLDDMCBBBHEEPGLHMCBMKFBMOFCOGJGOLCEFABJLKIALLLFPCONMMMMNFPDCPIAAAPEOCHDLJJLEHDNGMECOCKJDOODEPICJAFLFNDNDOMPOFDHJLLHKFEGCGOEMHMOBJFLJAGPBDHIFHOOAFIJJBOEHNPMNKHLAAPDHBABANNLKDJBCPLBHNLLIEDDCEEHPFDDEFBHFHGCAGJMJFAJIKIJEFJJDGPPMFNICIIMCAAJKFAIPAPHPOOMKOJHBCBIKDOOGLKIBABMHJKCAOAGBHDMPBPBCAGMDNGMOOMALGIIFBAAFFJDJDEAOBIOMGOGJNGKOAJLHPNFOCCGHFMKCPIMOJEPGMCMJGNNMEAPEBFIJNDHCGLCPACJPIDEBNBACIKINNBCFONHAABIALMMOABGFNHDIMHMIMFAGCAKILBEFHIIBKOFOGAJAAPGDBGALGGKBAMIEAHKKGEMCNCMBOOGEJFHHBB';
$('character-image').addEventListener('load',()=>{if(activeCharacter===DEFAULT_CHARACTER.id){$('character-image').hidden=false;$('character-fallback').setAttribute('hidden','');}});
$('character-image').addEventListener('error',()=>{$('character-image').hidden=true;$('character-fallback').removeAttribute('hidden');});
async function api(body){
  const response=await fetch('/api/entries',{cache:'no-store',credentials:'same-origin',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('登入已過期，請重新登入。');
  const data=await response.json();if(!response.ok)throw Error(data.error||'同步失敗。');return data;
}
function updateState(){
  $('sync-status').textContent=mutating?'儲存中':cloudReady?'已同步':'未連線';
  $('add-button').disabled=!cloudReady||mutating;
  for(const id of ['character-select','new-character','save-character'])$(id).disabled=!cloudReady||mutating;
  for(const button of document.querySelectorAll('#records-list button,#entry-form button[type="submit"],#confirm-import'))button.disabled=!cloudReady||mutating;
}
async function loadCloud(){
  if(mutating)return;const sequence=++readSequence;
  try{const data=await api();if(sequence!==readSequence||mutating)return;entries=data.entries.map(validateEntry);versions=data.versions;characters=data.characters; if(!characters.some(c=>c.id===activeCharacter))activeCharacter=DEFAULT_CHARACTER.id;renderCharacters();cloudReady=true;$('storage-error').hidden=true;render();}
  catch(error){if(sequence!==readSequence||mutating)return;cloudReady=false;$('storage-error').textContent=error.message;$('storage-error').hidden=false;}
  finally{updateState();}
}
async function writeCloud(body){
  if(!cloudReady)throw Error('尚未連線，請稍後再試。');if(mutating)throw Error('儲存中，請稍候。');
  mutating=true;++readSequence;updateState();
  try{return await api(body);}finally{mutating=false;await loadCloud();updateState();}
}
function notify(message,canUndo=false){clearTimeout(toastTimer);$('toast-text').textContent=message;$('undo-button').hidden=!canUndo;$('toast').hidden=false;toastTimer=setTimeout(()=>{$('toast').hidden=true;undo=null;},canUndo?15000:5000);}
function resetFilters(){for(const [id,key] of [['search','query'],['filter-category','category'],['filter-currency','currency'],['filter-type','type']]){filters[key]='';$(id).value='';}}
function renderCharacters(){
  const select=$('character-select');select.innerHTML=characters.map(c=>'<option value="'+escapeHtml(c.id)+'">'+escapeHtml(c.name)+'</option>').join('');select.value=activeCharacter;
  const defaultRole=activeCharacter===DEFAULT_CHARACTER.id;$('character-image').hidden=!defaultRole||!$('character-image').naturalWidth;$('character-fallback').toggleAttribute('hidden',!$('character-image').hidden);
  const link=$('character-image').closest('a');link.href='https://maple-kit.com/character/'+encodeURIComponent(currentCharacter().name);link.setAttribute('aria-label','查看'+currentCharacter().name+'角色');
}
function render(){
  const rows=filterEntries(currentEntries(),filters);
  const periodRows=filterEntries(currentEntries(),{month:filters.month});
  for(const [currency,prefix] of [['TWD','twd'],['MESO','meso']]){
    const stats=summarize(rows,currency);
    for(const kind of ['net','expense','income']){const el=$(prefix+'-'+kind);el.textContent=formatAmount(stats[kind],currency,{compact:currency==='MESO'});el.title=currency==='MESO'?formatAmount(stats[kind],currency)+' 楓幣':formatAmount(stats[kind],currency);}
    $(prefix+'-net').classList.toggle('negative',stats.net<0n);
  }
  $('record-count').textContent=rows.length+' 筆';$('csv-button').disabled=!rows.length;
  if(!rows.length){const filtered=Boolean(filters.query||filters.category||filters.currency||filters.type);$('records-list').innerHTML=`<p class="empty-state">${filtered?'找不到紀錄':'尚無紀錄'}</p>`;}
  else $('records-list').innerHTML=`<table class="records-table"><thead><tr><th>日期</th><th>項目／分類</th><th>金額</th><th><span class="sr-only">操作</span></th></tr></thead><tbody>${rows.map(row=>`<tr><td class="entry-date">${escapeHtml(row.date.slice(5).replace('-','/'))}<small>${row.date.slice(0,4)}</small></td><td><b class="entry-title">${escapeHtml(row.title)}</b><div class="entry-tags">${categoryBadge(row.category)}${row.type==='income'?'<span class="type-tag">收入</span>':''}</div>${row.note?`<span class="entry-note">${escapeHtml(row.note)}</span>`:''}</td><td class="entry-money ${row.type==='income'?'income':''}" title="${escapeHtml(formatAmount(row.amount,row.currency))}${row.currency==='MESO'?' 楓幣':''}">${row.type==='income'?'+':'−'} ${formatAmount(row.amount,row.currency,{compact:row.currency==='MESO'})}<small>${row.currency==='MESO'?'楓幣':'新臺幣'}</small></td><td><div class="row-actions"><button class="icon-button" data-action="edit" data-id="${row.id}" aria-label="編輯${escapeHtml(row.title)}">${icon('edit')}</button><button class="icon-button" data-action="delete" data-id="${row.id}" aria-label="刪除${escapeHtml(row.title)}">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table>`;
  renderChart(periodRows);updateState();
}
function renderChart(rows){const currency=$('analysis-currency').value;const totals=categoryTotals(rows,currency);const total=totals.reduce((s,r)=>s+r.amount,0n);$('category-chart').innerHTML=totals.length?totals.map(row=>{const percent=Number(row.amount*10000n/total)/100;const i=Math.max(0,CATEGORIES.indexOf(row.category));return `<div class="chart-row">${categoryBadge(row.category)}<div class="chart-track"><div class="chart-fill c${i}" style="width:${percent}%;background:${['#9d85d4','#e4bd62','#c399d6','#81b5d2','#df9db5','#85bea8','#c4a37e','#b2a8c5'][i]}"></div></div><span class="chart-money" title="${escapeHtml(formatAmount(row.amount,currency))}">${formatAmount(row.amount,currency,{compact:currency==='MESO'})}<small>${percent.toFixed(1)}%</small></span></div>`;}).join(''):'<p class="empty-state">尚無支出</p>';}
function showEntry(row){
  if(!cloudReady)return;editing=row?.id||null;editingVersion=row?versions[row.id]:0;$('entry-form').reset();$('entry-heading').textContent=row?'編輯紀錄':'新增紀錄';$('entry-title').value=row?.title||'';$('entry-currency').value=row?.currency||'TWD';$('entry-date').value=row?.date||taipeiToday();$('entry-category').value=row?.category||CATEGORIES[0];$('entry-note').value=row?.note||'';
  if(row){$('entry-form').elements.type.value=row.type;$('entry-unit').value='1';$('entry-amount').value=row.currency==='TWD'?`${BigInt(row.amount)/100n}.${(BigInt(row.amount)%100n).toString().padStart(2,'0')}`:row.amount;}
  else $('entry-unit').value='100000000';
  $('entry-error').hidden=true;updateAmountHint();$('entry-dialog').showModal();$('entry-title').focus();
}
function updateAmountHint(){const meso=$('entry-currency').value==='MESO';$('unit-field').hidden=!meso;$('amount-hint').hidden=true;if(!meso){$('amount-hint').textContent='';return;}try{const amount=parseAmount($('entry-amount').value,'MESO',$('entry-unit').value);$('amount-hint').textContent='＝ '+formatAmount(amount,'MESO')+' 楓幣';$('amount-hint').hidden=false;}catch{$('amount-hint').textContent='';}}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('character-select').addEventListener('change',event=>{activeCharacter=event.target.value;editing=null;undo=null;pendingImport=null;$('toast').hidden=true;for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();for(const [id,key] of [['search','query'],['filter-category','category'],['filter-currency','currency'],['filter-type','type']]){filters[key]='';$(id).value='';}renderCharacters();render();});
$('new-character').addEventListener('click',()=>{$('character-form').reset();$('character-error').hidden=true;$('character-dialog').showModal();$('character-name').focus();});
$('character-form').addEventListener('submit',async event=>{event.preventDefault();try{const result=await writeCloud({type:'create-character',character:{id:crypto.randomUUID(),name:$('character-name').value.trim()}});activeCharacter=result.character.id;resetFilters();renderCharacters();render();$('character-dialog').close();}catch(error){$('character-error').textContent=error.message;$('character-error').hidden=false;}});
$('add-button').addEventListener('click',()=>showEntry());
$('entry-currency').addEventListener('change',updateAmountHint);$('entry-unit').addEventListener('change',updateAmountHint);$('entry-amount').addEventListener('input',updateAmountHint);
$('entry-form').addEventListener('submit',async event=>{event.preventDefault();try{
  const previous=editing?entries.find(r=>r.id===editing):null;if(editing&&!previous)throw Error('這筆紀錄已在其他分頁刪除，請重新新增。');
  const row=validateEntry({id:editing||crypto.randomUUID(),characterId:activeCharacter,title:$('entry-title').value,type:$('entry-form').elements.type.value,currency:$('entry-currency').value,amount:parseAmount($('entry-amount').value,$('entry-currency').value,$('entry-unit').value),date:$('entry-date').value,category:$('entry-category').value,note:$('entry-note').value,createdAt:previous?.createdAt||Date.now()});
  await writeCloud({type:'upsert',entry:row,expectedVersion:editingVersion});if(filters.month&&row.date.slice(0,7)!==filters.month){filters.month=row.date.slice(0,7);$('month').value=filters.month;render();}
  $('entry-dialog').close();notify('已儲存');
}catch(error){$('entry-error').textContent=error.message;$('entry-error').hidden=false;}});
$('records-list').addEventListener('click',async event=>{const button=event.target.closest('button[data-action]');if(!button)return;if(button.dataset.action==='add'){showEntry();return;}const row=entries.find(r=>r.id===button.dataset.id);if(!row)return;
  if(button.dataset.action==='edit')showEntry(row);else if(button.dataset.action==='delete'){try{const result=await writeCloud({type:'delete',id:row.id,expectedVersion:versions[row.id]});undo={id:row.id,version:result.version};notify('已刪除',true);}catch(error){notify(error.message);}}
});
$('undo-button').addEventListener('click',async()=>{if(!undo)return;try{await writeCloud({type:'restore',id:undo.id,expectedVersion:undo.version});undo=null;notify('已復原');}catch(error){notify(error.message);}});
for(const [id,key] of [['search','query'],['filter-category','category'],['filter-currency','currency'],['filter-type','type']])$(id).addEventListener(id==='search'?'input':'change',event=>{filters[key]=event.target.value;render();});
$('period').addEventListener('change',()=>{$('month').hidden=$('period').value==='all';filters.month=$('period').value==='all'?'':$('month').value;render();});
$('month').addEventListener('change',()=>{if($('month').value){filters.month=$('month').value;render();}});
for(const view of ['records','analysis'])$(view+'-tab').addEventListener('click',()=>{for(const name of ['records','analysis']){$(name+'-panel').hidden=name!==view;$(name+'-tab').classList.toggle('active',name===view);if(name===view)$(name+'-tab').setAttribute('aria-current','page');else $(name+'-tab').removeAttribute('aria-current');}});
$('analysis-currency').addEventListener('change',()=>renderChart(filterEntries(currentEntries(),{month:filters.month})));
$('csv-button').addEventListener('click',()=>{download(`${currentCharacter().name}收支-${filters.month||'全部'}.csv`,csvData(filterEntries(currentEntries(),filters)),'text/csv;charset=utf-8');notify('已匯出目前篩選的紀錄');});
$('backup-button').addEventListener('click',()=>{$('backup-error').hidden=true;$('backup-dialog').showModal();});
$('export-json').addEventListener('click',()=>{download(`${currentCharacter().name}帳本-${taipeiToday()}.json`,backupData(currentEntries(),currentCharacter()),'application/json');notify('已下載備份');});
$('import-file').addEventListener('change',async event=>{try{const file=event.target.files?.[0];if(!file)return;if(file.size>5000000)throw Error('備份檔案需小於 5 MB。');const incoming=parseBackup(await file.text(),currentCharacter());const merged=mergeEntries(currentEntries(),incoming);pendingImport=incoming;$('import-description').textContent=`新增 ${merged.added} 筆，略過 ${merged.skipped} 筆重複紀錄。`;$('backup-dialog').close();$('import-dialog').showModal();}catch(error){$('backup-error').textContent=error instanceof SyntaxError?'無法解析這個 JSON 檔案。':error.message;$('backup-error').hidden=false;}finally{event.target.value='';}});
$('confirm-import').addEventListener('click',async()=>{if(!pendingImport)return;try{const result=await writeCloud({type:'import',entries:pendingImport});pendingImport=null;$('import-dialog').close();notify(`已匯入 ${result.added} 筆`);}catch(error){$('import-description').textContent=error.message;}});
$('cancel-import').addEventListener('click',()=>{$('import-dialog').close();pendingImport=null;});
for(const button of document.querySelectorAll('.close-dialog'))button.addEventListener('click',()=>button.closest('dialog').close());
$('sync-button').addEventListener('click',()=>void loadCloud());
window.addEventListener('focus',()=>void loadCloud());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void loadCloud();});
setInterval(()=>{if(document.visibilityState==='visible')void loadCloud();},10000);
for(const prefix of ['twd','meso'])for(const kind of ['net','expense','income'])$(prefix+'-'+kind).textContent='—';
updateState();void loadCloud();
