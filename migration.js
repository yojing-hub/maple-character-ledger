import {STORAGE_KEY,parseBackup,taipeiToday} from './ledger-core.js';
const target='https://sumiti-cloud-ledger.yojingvideo.chatgpt.site/';
let raw='';try{raw=localStorage.getItem(STORAGE_KEY)||'';}catch{}
let entries=[];let invalid=false;try{entries=raw?parseBackup(raw):[];}catch{invalid=true;}
if(!entries.length&&!invalid)window.location.replace(target);
else{
 document.getElementById('legacy').hidden=false;
 document.getElementById('legacy-count').textContent=invalid?'此裝置有舊資料。':`此裝置有 ${entries.length} 筆舊紀錄。`;
 document.getElementById('download-old').textContent=invalid?'下載原始資料':'下載舊紀錄';
 document.getElementById('download-old').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`蘇迷媞舊紀錄-${taipeiToday()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  document.getElementById('legacy-count').textContent='在雲端帳本的「備份」匯入此檔案。';
 });
}
