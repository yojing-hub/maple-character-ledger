import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAmount,formatAmount,validDate,validateEntry,parseBackup,backupData,mergeEntries,summarize,filterEntries,categoryTotals,csvData,escapeHtml,PROFILE,CATEGORIES,DEFAULT_CHARACTER,characterEntries} from '../ledger-core.js';
const row=(extra={})=>({id:'sample-1',title:'星力強化',type:'expense',currency:'MESO',amount:'120000000',date:'2026-12-08',category:'裝備',note:'',createdAt:1,...extra});

test('多角色統計與備份隔離，舊備份仍可還原到蘇迷媞',()=>{
 const second={id:'second-role',name:'第二隻角色'};
 const legacy=row(),extra=row({id:'new',characterId:second.id,amount:'500000000'});
 const entries=[legacy,extra];
 assert.equal(summarize(characterEntries(entries,DEFAULT_CHARACTER.id),'MESO').expense,120000000n);
 assert.equal(summarize(characterEntries(entries,second.id),'MESO').expense,500000000n);
 assert.deepEqual(parseBackup(backupData([legacy])),[legacy]);
 assert.deepEqual(parseBackup(backupData([extra],second),second),[extra]);
 assert.deepEqual(parseBackup(backupData([legacy],DEFAULT_CHARACTER)),[legacy]);
 assert.throws(()=>parseBackup(backupData([legacy]),second));
 assert.throws(()=>parseBackup(backupData([extra],second)));
 assert.throws(()=>parseBackup(backupData(entries,second),second));
 assert.throws(()=>validateEntry(row({characterId:'<script>'})));
});
test('新臺幣與億／萬楓幣以整數精確保存，不使用浮點換算',()=>{
 assert.equal(parseAmount('0.29','TWD'),'29');assert.equal(parseAmount('1,280.50','TWD'),'128050');
 assert.equal(parseAmount('1.23456789','MESO','100000000'),'123456789');assert.equal(parseAmount('2.5','MESO','10000'),'25000');
 assert.equal(parseAmount('999999999999999999','MESO'),'999999999999999999');
 for(const value of ['0','-10','1e8','NaN','Infinity','1,2','1.001'])assert.throws(()=>parseAmount(value,'TWD'));
 assert.throws(()=>parseAmount('1.5','MESO','1'));assert.throws(()=>parseAmount('0.000000001','MESO','100000000'));
});
test('收支分幣別統計，即使總和超過 JS 安全整數也保持正確',()=>{
 const rows=[row({amount:'999999999999999999'}),row({id:'b',amount:'999999999999999999'}),row({id:'c',type:'income',amount:'200000000'}),row({id:'d',currency:'TWD',amount:'10050'})];
 assert.deepEqual(summarize(rows,'MESO'),{expense:1999999999999999998n,income:200000000n,net:1999999999799999998n});
 assert.equal(summarize(rows,'TWD').net,10050n);assert.equal(summarize([row({type:'income'})],'MESO').net,-120000000n);
 assert.equal(categoryTotals(rows,'TWD')[0].amount,10050n);
});
test('備份可還原，匯入合併保留原紀錄、拒絕損壞格式與重複 ID',()=>{
 const original=row();assert.deepEqual(parseBackup(backupData([original])),[original]);
 const changed=row({title:'不該覆蓋'}),added=row({id:'new'});const merged=mergeEntries([original],[changed,added]);
 assert.equal(merged.added,1);assert.equal(merged.skipped,1);assert.equal(merged.entries[0].title,original.title);
 assert.throws(()=>parseBackup(backupData([original,original])));
 for(const data of [{version:2,character:PROFILE,entries:[]},{version:1,character:{name:'別人'},entries:[]},{version:1,character:PROFILE,entries:[{...original,amount:120000000}]},{version:1,character:PROFILE,entries:[{...original,date:'2026-02-30'}]}])assert.throws(()=>parseBackup(JSON.stringify(data)));
 assert.throws(()=>parseBackup('{oops'));assert.throws(()=>validateEntry({...original,id:'<script>'}));assert.throws(()=>validateEntry({...original,category:'不存在'}));
});
test('搜尋、月份、分類和幣別篩選會作用在同一組紀錄',()=>{
 const rows=[row(),row({id:'cash',title:'買武器',currency:'TWD',date:'2026-11-08'}),row({id:'sale',type:'income',note:'朋友交易',date:'2026-12-09'})];
 assert.equal(filterEntries(rows,{month:'2026-12',currency:'MESO'}).length,2);
 assert.deepEqual(filterEntries(rows,{query:'朋友',type:'income'}).map(r=>r.id),['sale']);
 assert.equal(filterEntries(rows,{month:'2026-11',currency:'MESO'}).length,0);
 assert.deepEqual(filterEntries(rows).map(r=>r.id),['sale','sample-1','cash']);
});
test('正確顯示負淨花費、超大楓幣數字及新臺幣分',()=>{
 assert.equal(formatAmount(128050n,'TWD'),'NT$ 1,280.50');assert.equal(formatAmount(-29n,'TWD'),'−NT$ 0.29');
 assert.equal(formatAmount(123456789n,'MESO',{compact:true}),'1.23 億');assert.equal(formatAmount(25000n,'MESO',{compact:true}),'2.5 萬');
 assert.equal(formatAmount(100000001n,'MESO'),'100,000,001');assert.equal(validDate('2026-02-30'),false);assert.equal(validDate('2028-02-29'),true);
});

test('賭博分類的收支總額依全部篩選重算，兩種幣別不混算',()=>{
 const rows=[
  row({id:'bet-cost',category:'賭博',currency:'TWD',amount:'120050'}),
  row({id:'bet-win',category:'賭博',currency:'TWD',type:'income',amount:'50025'}),
  row({id:'meso-cost',category:'賭博',amount:'900000000'}),
  row({id:'meso-win',category:'賭博',type:'income',amount:'1200000000'}),
  row({id:'equipment',currency:'TWD',amount:'999999'}),
  row({id:'last-month',category:'賭博',currency:'TWD',amount:'999999',date:'2026-11-08'})
 ];
 const filters={month:'2026-12',category:'賭博'};
 const summary=(currency,extra={})=>summarize(filterEntries(rows,{...filters,...extra}),currency);
 assert.deepEqual(summary('TWD'),{expense:120050n,income:50025n,net:70025n});
 assert.deepEqual(summary('MESO'),{expense:900000000n,income:1200000000n,net:-300000000n});
 assert.deepEqual(summary('TWD',{type:'income'}),{expense:0n,income:50025n,net:-50025n});
 assert.deepEqual(summary('MESO',{type:'expense'}),{expense:900000000n,income:0n,net:900000000n});
 assert.deepEqual(summary('MESO',{currency:'TWD'}),{expense:0n,income:0n,net:0n});
 assert.deepEqual(summary('TWD',{query:'找不到'}),{expense:0n,income:0n,net:0n});
});
test('使用者文字不會成為 HTML；匯出 CSV 保護試算表公式',()=>{
 assert.equal(escapeHtml('<img src=x onerror="alert(1)">'),'&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
 const csv=csvData([row({title:'=1+1',note:'\t@SUM(1,2)',currency:'TWD',amount:'10050'})]);
 assert.ok(csv.includes('"\'=1+1"'));assert.ok(csv.includes('"\'\t@SUM(1,2)"'));assert.ok(csv.includes('"100.50"'));assert.ok(csv.startsWith('\uFEFF'));
});

test('七個新分類及舊備份相容，不改動金額與紀錄編號',()=>{
 assert.deepEqual(CATEGORIES,['裝備','美髮','整形','點裝','通行證','萌獸','賭博']);
 for(const category of ['裝備購入','星力強化','潛能／附加','卷軸／恢復']){
  const legacy=row({category,amount:'1650000',note:'原備註'});const normalized=parseBackup(backupData([legacy]))[0];
  assert.equal(normalized.category,'裝備');assert.equal(normalized.amount,legacy.amount);assert.equal(normalized.id,legacy.id);assert.equal(normalized.note,legacy.note);
 }
 for(const category of CATEGORIES)assert.equal(validateEntry(row({category})).category,category);
 const unknown=validateEntry(row({category:'其他'}));assert.equal(unknown.category,'其他');assert.equal(categoryTotals([unknown],'MESO')[0].amount,120000000n);
});
