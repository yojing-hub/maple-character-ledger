export const CATEGORIES=['裝備','美髮','整形','點裝','通行證','萌獸','賭博'];
const LEGACY_CATEGORIES=['裝備購入','星力強化','潛能／附加','卷軸／恢復','外觀／寵物','消耗／練功','交易／手續費','其他'];
const LEGACY_EQUIPMENT=['裝備購入','星力強化','潛能／附加','卷軸／恢復'];
export function normalizeCategory(category){return LEGACY_EQUIPMENT.includes(category)?'裝備':category;}
export const STORAGE_KEY='maple-sumiti-ledger:v1';
export const PROFILE={name:'蘇迷媞',job:'蕾媞',server:'挑戰者',level:281,snapshot:'2026-12-08',url:'https://maple-kit.com/character/%E8%98%87%E8%BF%B7%E5%AA%9E'};
export const LIMIT=10000;
export const DEFAULT_CHARACTER={id:'sumiti',name:'蘇迷媞'};
export function characterId(row){return row.characterId||DEFAULT_CHARACTER.id;}
export function characterEntries(entries,id){return entries.filter(row=>characterId(row)===id);}
export function validateCharacter(value){
  if(!value||typeof value.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(value.id)||typeof value.name!=='string'||!value.name.trim()||value.name.trim().length>30)throw Error('角色名稱需為 1–30 字。');
  return {id:value.id,name:value.name.trim()};
}
export function taipeiToday(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(new Date());}
export function validDate(date){return typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;}
export function parseAmount(input,currency,unit='1'){
  if(!['TWD','MESO'].includes(currency)||!['1','10000','100000000'].includes(unit))throw Error('幣別或單位不正確。');
  const raw=String(input).trim();
  if(raw.includes(',')&&!/^\d{1,3}(,\d{3})*(\.\d+)?$/.test(raw))throw Error('金額的逗號位置不正確。');
  const text=raw.replaceAll(',','');
  if(!/^\d+(\.\d+)?$/.test(text)||text.length>35)throw Error('請輸入大於 0 的金額，不接受負數或科學記號。');
  const [whole,decimal='']=text.split('.');
  const scale=currency==='TWD'?2:unit.length-1;
  if(decimal.length>scale)throw Error(currency==='TWD'?'新臺幣最多兩位小數。':'換算後必須是整數楓幣，請調整金額或單位。');
  const value=BigInt(whole)*10n**BigInt(scale)+BigInt(decimal.padEnd(scale,'0')||'0');
  if(value<=0n||value>999999999999999999n)throw Error('金額需大於 0，且小於 10 的 18 次方。');
  return value.toString();
}
export function formatAmount(amount,currency,{compact=false}={}){
  const value=BigInt(amount);const negative=value<0n;const n=negative?-value:value;const sign=negative?'−':'';
  if(currency==='TWD'){const cents=(n%100n).toString().padStart(2,'0');return `${sign}NT$ ${(n/100n).toLocaleString('zh-TW')}${cents==='00'?'':'.'+cents}`;}
  if(compact&&n>=100000000n){const fraction=((n%100000000n)/1000000n).toString().padStart(2,'0').replace(/0+$/,'');return `${sign}${(n/100000000n).toLocaleString('zh-TW')}${fraction?'.'+fraction:''} 億`;}
  if(compact&&n>=10000n){const fraction=((n%10000n)/100n).toString().padStart(2,'0').replace(/0+$/,'');return `${sign}${(n/10000n).toLocaleString('zh-TW')}${fraction?'.'+fraction:''} 萬`;}
  return `${sign}${n.toLocaleString('zh-TW')}`;
}
export function validateEntry(row){
  if(row?.characterId!==undefined&&(typeof row.characterId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(row.characterId)))throw Error('紀錄的角色不正確。');
  if(!row||typeof row!=='object'||typeof row.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(row.id))throw Error('紀錄編號不正確。');
  if(typeof row.title!=='string'||!row.title.trim()||row.title.length>80)throw Error('項目需為 1–80 字。');
  if(!['expense','income'].includes(row.type)||!['TWD','MESO'].includes(row.currency)||![...CATEGORIES,...LEGACY_CATEGORIES].includes(row.category))throw Error('紀錄的類型、幣別或分類不正確。');
  if(typeof row.amount!=='string'||!/^\d{1,18}$/.test(row.amount)||BigInt(row.amount)<=0n)throw Error('金額資料不正確。');
  if(!validDate(row.date)||typeof row.note!=='string'||row.note.length>300||!Number.isSafeInteger(row.createdAt)||row.createdAt<0)throw Error('日期或備註資料不正確。');
  return {id:row.id,title:row.title.trim(),type:row.type,currency:row.currency,amount:BigInt(row.amount).toString(),category:normalizeCategory(row.category),date:row.date,note:row.note,createdAt:row.createdAt,...row.characterId?{characterId:row.characterId}:{}};
}
export function parseBackup(text,character=DEFAULT_CHARACTER){
  if(typeof text!=='string'||text.length>5000000)throw Error('備份檔案過大。');
  const data=JSON.parse(text);
  const matching=data?.version===1?character.id===DEFAULT_CHARACTER.id&&data.character?.name===PROFILE.name:data?.version===2&&data.character?.id===character.id;
  if(!matching||!Array.isArray(data.entries)||data.entries.length>LIMIT)throw Error('備份不屬於目前角色，請先切換角色。');
  const entries=data.entries.map(validateEntry);if(entries.some(row=>characterId(row)!==character.id))throw Error('備份含有其他角色的紀錄。');if(new Set(entries.map(r=>r.id)).size!==entries.length)throw Error('備份內含重複紀錄編號。');return entries;
}
export function backupData(entries,character){return JSON.stringify({version:character?2:1,character:character||PROFILE,exportedAt:new Date().toISOString(),entries},null,2);}
export function mergeEntries(current,incoming){
  const ids=new Set(current.map(r=>r.id));const added=incoming.filter(r=>!ids.has(r.id));
  if(current.length+added.length>LIMIT)throw Error(`最多保存 ${LIMIT.toLocaleString()} 筆紀錄。`);
  return {entries:[...current,...added],added:added.length,skipped:incoming.length-added.length};
}
export function summarize(entries,currency){
  const rows=entries.filter(r=>r.currency===currency);let expense=0n,income=0n;
  for(const row of rows){if(row.type==='expense')expense+=BigInt(row.amount);else income+=BigInt(row.amount);}
  return {expense,income,net:expense-income};
}
export function filterEntries(entries,{month='',query='',category='',currency='',type=''}={}){
  const q=query.toLocaleLowerCase('zh-TW');return entries.filter(r=>(!month||r.date.startsWith(month))&&(!category||r.category===category)&&(!currency||r.currency===currency)&&(!type||r.type===type)&&(!q||(r.title+' '+r.note).toLocaleLowerCase('zh-TW').includes(q))).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt||a.id.localeCompare(b.id));
}
export function categoryTotals(entries,currency){const categories=[...CATEGORIES,...new Set(entries.map(r=>r.category).filter(c=>!CATEGORIES.includes(c)))];return categories.map(category=>({category,amount:entries.filter(r=>r.currency===currency&&r.type==='expense'&&r.category===category).reduce((s,r)=>s+BigInt(r.amount),0n)})).filter(r=>r.amount>0n).sort((a,b)=>a.amount>b.amount?-1:a.amount<b.amount?1:0);}
export const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function csvData(entries){
  const quote=value=>{let text=String(value);if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  const rows=[['日期','項目','收支','分類','幣別','金額','備註'],...entries.map(r=>[r.date,r.title,r.type==='expense'?'支出':'收入',r.category,r.currency, r.currency==='TWD'?`${BigInt(r.amount)/100n}.${(BigInt(r.amount)%100n).toString().padStart(2,'0')}`:r.amount,r.note])];
  return '\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n');
}
