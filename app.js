import {CATEGORIES,PROFILE,STORAGE_KEY,LIMIT,taipeiToday,parseAmount,formatAmount,validateEntry,parseBackup,backupData,mergeEntries,summarize,filterEntries,categoryTotals,escapeHtml,csvData} from './ledger-core.js';
const $=id=>document.getElementById(id);
const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const categoryIcons=['sword','star','magic','scroll','heart','potion','swap','box'];
const categoryBadge=category=>{const i=CATEGORIES.indexOf(category);return `<span class="category-tag c${i}">${icon(categoryIcons[i])}${escapeHtml(category)}</span>`;};
let entries=[],storageBroken=false,rawStored='',editing=null,undo=null,toastTimer,pendingImport=null;
const filters={month:taipeiToday().slice(0,7),query:'',category:'',currency:'',type:''};
$('month').value=filters.month;
const options=CATEGORIES.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
$('entry-category').innerHTML=options;$('filter-category').insertAdjacentHTML('beforeend',options);
$('character-image').src='https://open.api.nexon.com/static/maplestorytw/character/look/LKHPHIIEJHFFKKHBIJFGGAIMOOEPFLJMACCIGIIIFHGPDDHEECPGDJIDCGGHALMDGHOCGJKHMAKONBGFNBCOCLOMHIBPMHDHKBECIEBEBMPKIDPHDAOFMECOEBLDONPNOCJAKMFNMCBFJFGANDGMNDLAHFLPHELFMJGFABNDOOEOIOACHKFOHOGFICIKCCCKGNNIHOJKDCEIPCNEEEJOMPAGIAPLNJODEGIPPFOAJPHANFAHCCEDJACAHKBKBMNKMODKGILOIKLBPAHGIHEJFMMIANPDJMPEIIMIJIABAJJPMPNAHLMDCCIKNEEHKNGFGODEHODGPPBJPIIJCLOLIDFBDPEKLEAJGBCDGLCOJCAADBGEPCJMLGPEKNHLJCAKIKCCDPCEDDJMMMKLAJBFHIMCHGFJAEHJPCNHMMDLGNKBCGNMAJEJGIDABJFIENFNCBKPFPAIFHEPLFEBCMMNICDFJMHFHCFHLEIIPHIGIIHEKAILLHAMICILKIJHPHFFLCGHKDFOELHCGCAAFOEOPCBMDFMNHDONIOKLDDMCBBBHEEPGLHMCBMKFBMOFCOGJGOLCEFABJLKIALLLFPCONMMMMNFPDCPIAAAPEOCHDLJJLEHDNGMECOCKJDOODEPICJAFLFNDNDOMPOFDHJLLHKFEGCGOEMHMOBJFLJAGPBDHIFHOOAFIJJBOEHNPMNKHLAAPDHBABANNLKDJBCPLBHNLLIEDDCEEHPFDDEFBHFHGCAGJMJFAJIKIJEFJJDGPPMFNICIIMCAAJKFAIPAPHPOOMKOJHBCBIKDOOGLKIBABMHJKCAOAGBHDMPBPBCAGMDNGMOOMALGIIFBAAFFJDJDEAOBIOMGOGJNGKOAJLHPNFOCCGHFMKCPIMOJEPGMCMJGNNMEAPEBFIJNDHCGLCPACJPIDEBNBACIKINNBCFONHAABIALMMOABGFNHDIMHMIMFAGCAKILBEFHIIBKOFOGAJAAPGDBGALGGKBAMIEAHKKGEMCNCMBOOGEJFHHBB';
$('character-image').addEventListener('error',()=>{$('character-image').hidden=true;$('character-fallback').hidden=false;});
function readStorage(){
  try{rawStored=localStorage.getItem(STORAGE_KEY)||'';entries=rawStored?parseBackup(rawStored):[];storageBroken=false;}
  catch{entries=[];storageBroken=true;}
  $('storage-error').hidden=!storageBroken;
  $('storage-error').textContent='無法讀取此瀏覽器的原始紀錄，已停止自動寫入以保留資料。請從「備份」下載原始檔，或匯入有效備份恢復。';
  $('add-button').disabled=storageBroken;
}
function saveEntries(next){
  if(next.length>LIMIT)throw Error(`最多保存 ${LIMIT.toLocaleString()} 筆紀錄。`);
  const checked=next.map(validateEntry);if(new Set(checked.map(r=>r.id)).size!==checked.length)throw Error('紀錄編號重複。');
  try{localStorage.setItem(STORAGE_KEY,backupData(checked));}catch{throw Error('瀏覽器空間不足或不允許保存，紀錄尚未儲存。請先匯出備份。');}
  entries=checked;storageBroken=false;$('storage-error').hidden=true;$('add-button').disabled=false;render();
}
function notify(message,canUndo=false){clearTimeout(toastTimer);$('toast-text').textContent=message;$('undo-button').hidden=!canUndo;$('toast').hidden=false;toastTimer=setTimeout(()=>{$('toast').hidden=true;undo=null;},canUndo?15000:5000);}
function render(){
  const periodRows=filterEntries(entries,{month:filters.month});
  for(const [currency,prefix] of [['TWD','twd'],['MESO','meso']]){
    const stats=summarize(periodRows,currency);
    for(const kind of ['net','expense','income']){const el=$(prefix+'-'+kind);el.textContent=formatAmount(stats[kind],currency,{compact:currency==='MESO'});el.title=currency==='MESO'?formatAmount(stats[kind],currency)+' 楓幣':formatAmount(stats[kind],currency);}
    $(prefix+'-net').classList.toggle('negative',stats.net<0n);
  }
  const rows=filterEntries(entries,filters);$('record-count').textContent=rows.length+' 筆';$('csv-button').disabled=!rows.length;
  if(!rows.length){const filtered=Boolean(filters.query||filters.category||filters.currency||filters.type);$('records-list').innerHTML=`<p class="empty-state">${filtered?'找不到紀錄':'尚無紀錄'}</p>`;}
  else $('records-list').innerHTML=`<table class="records-table"><thead><tr><th>日期</th><th>項目／分類</th><th>金額</th><th><span class="sr-only">操作</span></th></tr></thead><tbody>${rows.map(row=>`<tr><td class="entry-date">${escapeHtml(row.date.slice(5).replace('-','/'))}<small>${row.date.slice(0,4)}</small></td><td><b class="entry-title">${escapeHtml(row.title)}</b><div class="entry-tags">${categoryBadge(row.category)}${row.type==='income'?'<span class="type-tag">收入</span>':''}</div>${row.note?`<span class="entry-note">${escapeHtml(row.note)}</span>`:''}</td><td class="entry-money ${row.type==='income'?'income':''}" title="${escapeHtml(formatAmount(row.amount,row.currency))}${row.currency==='MESO'?' 楓幣':''}">${row.type==='income'?'+':'−'} ${formatAmount(row.amount,row.currency,{compact:row.currency==='MESO'})}<small>${row.currency==='MESO'?'楓幣':'新臺幣'}</small></td><td><div class="row-actions"><button class="icon-button" data-action="edit" data-id="${row.id}" aria-label="編輯${escapeHtml(row.title)}">${icon('edit')}</button><button class="icon-button" data-action="delete" data-id="${row.id}" aria-label="刪除${escapeHtml(row.title)}">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table>`;
  renderChart(periodRows);
}
function renderChart(rows){const currency=$('analysis-currency').value;const totals=categoryTotals(rows,currency);const total=totals.reduce((s,r)=>s+r.amount,0n);$('category-chart').innerHTML=totals.length?totals.map(row=>{const percent=Number(row.amount*10000n/total)/100;const i=CATEGORIES.indexOf(row.category);return `<div class="chart-row">${categoryBadge(row.category)}<div class="chart-track"><div class="chart-fill c${i}" style="width:${percent}%;background:${['#9d85d4','#e4bd62','#c399d6','#81b5d2','#df9db5','#85bea8','#c4a37e','#b2a8c5'][i]}"></div></div><span class="chart-money" title="${escapeHtml(formatAmount(row.amount,currency))}">${formatAmount(row.amount,currency,{compact:currency==='MESO'})}<small>${percent.toFixed(1)}%</small></span></div>`;}).join(''):'<p class="empty-state">尚無支出</p>';}
function showEntry(row){
  if(storageBroken)return;editing=row?.id||null;$('entry-form').reset();$('entry-heading').textContent=row?'編輯紀錄':'新增紀錄';$('entry-title').value=row?.title||'';$('entry-currency').value=row?.currency||'TWD';$('entry-date').value=row?.date||taipeiToday();$('entry-category').value=row?.category||CATEGORIES[0];$('entry-note').value=row?.note||'';
  if(row){$('entry-form').elements.type.value=row.type;$('entry-unit').value='1';$('entry-amount').value=row.currency==='TWD'?`${BigInt(row.amount)/100n}.${(BigInt(row.amount)%100n).toString().padStart(2,'0')}`:row.amount;}
  else $('entry-unit').value='100000000';
  $('entry-error').hidden=true;updateAmountHint();$('entry-dialog').showModal();$('entry-title').focus();
}
function updateAmountHint(){const meso=$('entry-currency').value==='MESO';$('unit-field').hidden=!meso;$('amount-hint').hidden=true;if(!meso){$('amount-hint').textContent='';return;}try{const amount=parseAmount($('entry-amount').value,'MESO',$('entry-unit').value);$('amount-hint').textContent='＝ '+formatAmount(amount,'MESO')+' 楓幣';$('amount-hint').hidden=false;}catch{$('amount-hint').textContent='';}}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('add-button').addEventListener('click',()=>showEntry());
$('entry-currency').addEventListener('change',updateAmountHint);$('entry-unit').addEventListener('change',updateAmountHint);$('entry-amount').addEventListener('input',updateAmountHint);
$('entry-form').addEventListener('submit',event=>{event.preventDefault();try{
  const previous=editing?entries.find(r=>r.id===editing):null;if(editing&&!previous)throw Error('這筆紀錄已在其他分頁刪除，請重新新增。');
  const row=validateEntry({id:editing||crypto.randomUUID(),title:$('entry-title').value,type:$('entry-form').elements.type.value,currency:$('entry-currency').value,amount:parseAmount($('entry-amount').value,$('entry-currency').value,$('entry-unit').value),date:$('entry-date').value,category:$('entry-category').value,note:$('entry-note').value,createdAt:previous?.createdAt||Date.now()});
  saveEntries([row,...entries.filter(r=>r.id!==row.id)]);if(filters.month&&row.date.slice(0,7)!==filters.month){filters.month=row.date.slice(0,7);$('month').value=filters.month;render();}
  $('entry-dialog').close();notify('已儲存');
}catch(error){$('entry-error').textContent=error.message;$('entry-error').hidden=false;}});
$('records-list').addEventListener('click',event=>{const button=event.target.closest('button[data-action]');if(!button)return;if(button.dataset.action==='add'){showEntry();return;}const row=entries.find(r=>r.id===button.dataset.id);if(!row)return;
  if(button.dataset.action==='edit')showEntry(row);else if(button.dataset.action==='delete'){try{saveEntries(entries.filter(r=>r.id!==row.id));undo=row;notify('已刪除',true);}catch(error){notify(error.message);}}
});
$('undo-button').addEventListener('click',()=>{if(!undo)return;try{if(!entries.some(r=>r.id===undo.id))saveEntries([...entries,undo]);undo=null;notify('已復原');}catch(error){notify(error.message);}});
for(const [id,key] of [['search','query'],['filter-category','category'],['filter-currency','currency'],['filter-type','type']])$(id).addEventListener(id==='search'?'input':'change',event=>{filters[key]=event.target.value;render();});
$('period').addEventListener('change',()=>{$('month').hidden=$('period').value==='all';filters.month=$('period').value==='all'?'':$('month').value;render();});
$('month').addEventListener('change',()=>{if($('month').value){filters.month=$('month').value;render();}});
for(const view of ['records','analysis'])$(view+'-tab').addEventListener('click',()=>{for(const name of ['records','analysis']){$(name+'-panel').hidden=name!==view;$(name+'-tab').classList.toggle('active',name===view);if(name===view)$(name+'-tab').setAttribute('aria-current','page');else $(name+'-tab').removeAttribute('aria-current');}});
$('analysis-currency').addEventListener('change',()=>renderChart(filterEntries(entries,{month:filters.month})));
$('csv-button').addEventListener('click',()=>{download(`蘇迷媞收支-${filters.month||'全部'}.csv`,csvData(filterEntries(entries,filters)),'text/csv;charset=utf-8');notify('已匯出目前篩選的紀錄');});
$('backup-button').addEventListener('click',()=>{$('backup-error').hidden=true;$('export-json').querySelector('b').textContent=storageBroken?'下載無法讀取的原始資料':'下載完整備份';$('backup-dialog').showModal();});
$('export-json').addEventListener('click',()=>{download(`蘇迷媞帳本-${taipeiToday()}${storageBroken?'-原始資料':''}.json`,storageBroken?rawStored:backupData(entries),'application/json');notify('已下載備份');});
$('import-file').addEventListener('change',async event=>{try{const file=event.target.files?.[0];if(!file)return;if(file.size>5000000)throw Error('備份檔案需小於 5 MB。');const incoming=parseBackup(await file.text());const merged=mergeEntries(storageBroken?[]:entries,incoming);pendingImport=incoming;$('import-description').textContent=storageBroken?`原始資料目前無法讀取。確認後，將以備份中的 ${incoming.length} 筆紀錄恢復帳本。請先下載原始資料留存。`:`將新增 ${merged.added} 筆，略過 ${merged.skipped} 筆相同編號的紀錄。現有紀錄不會被覆蓋。`;$('backup-dialog').close();$('import-dialog').showModal();}catch(error){$('backup-error').textContent=error instanceof SyntaxError?'無法解析這個 JSON 檔案。':error.message;$('backup-error').hidden=false;}finally{event.target.value='';}});
$('confirm-import').addEventListener('click',()=>{if(!pendingImport)return;try{const merged=mergeEntries(storageBroken?[]:entries,pendingImport);saveEntries(merged.entries);pendingImport=null;$('import-dialog').close();notify(`已匯入 ${merged.added} 筆紀錄`);}catch(error){$('import-description').textContent=error.message;}});
$('cancel-import').addEventListener('click',()=>{$('import-dialog').close();pendingImport=null;});
for(const button of document.querySelectorAll('.close-dialog'))button.addEventListener('click',()=>button.closest('dialog').close());
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY){readStorage();render();notify('已更新');}});
readStorage();render();
