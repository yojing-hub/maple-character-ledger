import test from 'node:test';import assert from 'node:assert/strict';
import {handleApi} from '../cloud/server.js';import {openTestDatabase} from './d1-adapter.mjs';
const origin='https://example.test';
const row=(extra={})=>({id:'entry-1',title:'星力測試',type:'expense',currency:'MESO',amount:'125000000',date:'2026-12-08',category:'裝備',note:'',createdAt:1,...extra});
function client(env,user){return async(body,extra={})=>{const headers={...user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.test'}:{},...body?{Origin:origin,'Content-Type':'application/json'}:{},...extra};const r=await handleApi(new Request(origin+'/api/entries',{method:body?'POST':'GET',headers,...body?{body:JSON.stringify(body)}:{}}),env);return {status:r.status,data:await r.json()};};}
test('同一帳號的兩台裝置可讀取雲端更新、其他帳號完全隔離',async()=>{
 const DB=openTestDatabase();const env={DB};const deviceA=client(env,'alice'),deviceB=client(env,'alice'),bob=client(env,'bob');
 assert.equal((await client(env,null)()).status,401);
 assert.equal((await deviceA({type:'upsert',entry:row(),expectedVersion:0})).status,200);
 assert.deepEqual((await deviceB()).data.entries,[row()]);assert.equal((await bob()).data.entries.length,0);
 assert.equal((await bob({type:'delete',id:'entry-1',expectedVersion:1})).status,409);
 assert.equal((await deviceB({type:'upsert',entry:row({amount:'150000000'}),expectedVersion:1})).status,200);
 assert.equal((await deviceA()).data.entries[0].amount,'150000000');
 assert.equal((await deviceA({type:'upsert',entry:row({amount:'999'}),expectedVersion:1})).status,409);
 assert.equal((await deviceB()).data.entries[0].amount,'150000000');DB.close();
});
test('舊版本不能覆蓋，刪除不會被備份或其他裝置復活，復原需正確版本',async()=>{
 const DB=openTestDatabase();const a=client({DB},'alice');
 await a({type:'upsert',entry:row(),expectedVersion:0});
 const update=await Promise.all([a({type:'upsert',entry:row({amount:'10'}),expectedVersion:1}),a({type:'upsert',entry:row({amount:'20'}),expectedVersion:1})]);
 assert.deepEqual(update.map(r=>r.status).sort(),[200,409]);
 assert.equal((await a({type:'delete',id:'entry-1',expectedVersion:2})).status,200);
 assert.equal((await a({type:'upsert',entry:row(),expectedVersion:0})).status,409);
 assert.equal((await a({type:'import',entries:[row()]})).data.added,0);assert.equal((await a()).data.entries.length,0);
 assert.equal((await a({type:'restore',id:'entry-1',expectedVersion:2})).status,409);
 assert.equal((await a({type:'restore',id:'entry-1',expectedVersion:3})).status,200);assert.equal((await a()).data.entries.length,1);DB.close();
});
test('匯入合併、驗證與同源要求',async()=>{
 const DB=openTestDatabase();const a=client({DB},'alice');await a({type:'upsert',entry:row(),expectedVersion:0});
 const imported=await a({type:'import',entries:[row({title:'不得覆蓋'}),row({id:'second'})]});assert.equal(imported.data.added,1);assert.equal(imported.data.skipped,1);assert.equal((await a()).data.entries.find(r=>r.id==='entry-1').title,'星力測試');
 assert.equal((await a({type:'upsert',entry:row({id:'bad',amount:'-1'}),expectedVersion:0})).status,400);
 assert.equal((await a({type:'delete',id:'second',expectedVersion:1},{Origin:'https://wrong.example'})).status,403);
 assert.equal((await a({type:'upsert',entry:row({id:'third'}),expectedVersion:0,owner:'someone-else'})).status,200);assert.equal((await client({DB},'someone-else')()).data.entries.length,0);DB.close();
});

test('讀取舊雲端紀錄會顯示新分類，版本與金額不變',async()=>{
 const DB=openTestDatabase();const legacy=row({category:'裝備購入',amount:'1650000'});
 await DB.prepare('INSERT INTO maple_entries (owner,id,payload,revision,deleted) VALUES (?,?,?,?,0)').bind('alice',legacy.id,JSON.stringify(legacy),7).run();
 const a=client({DB},'alice');const read=(await a()).data;
 assert.equal(read.entries[0].category,'裝備');assert.equal(read.entries[0].amount,'1650000');assert.equal(read.versions[legacy.id],7);
 assert.equal((await a({type:'upsert',entry:row({id:'old-other',category:'其他'}),expectedVersion:0})).status,400);
 DB.close();
});

test('角色名單跨裝置同步，舊紀錄保留且新角色不能移走舊帳目',async()=>{
 const DB=openTestDatabase();const env={DB};const a=client(env,'alice'),b=client(env,'alice'),other=client(env,'bob');
 await a({type:'upsert',entry:row(),expectedVersion:0});
 assert.deepEqual((await a()).data.characters,[{id:'sumiti',name:'蘇迷媞'}]);
 assert.equal((await a({type:'create-character',character:{id:'second-role',name:'第二隻角色'}})).status,200);
 assert.equal((await b()).data.characters[1].name,'第二隻角色');assert.equal((await other()).data.characters.length,1);
 assert.equal((await a({type:'create-character',character:{id:'duplicate',name:'第二隻角色'}})).status,409);
 assert.equal((await a({type:'create-character',character:{id:'bad',name:'  '}})).status,400);
 const second=row({id:'second-entry',characterId:'second-role',currency:'TWD',amount:'10050'});
 assert.equal((await b({type:'upsert',entry:second,expectedVersion:0})).status,200);
 assert.equal((await other({type:'upsert',entry:second,expectedVersion:0})).status,400);
 assert.equal((await a({type:'upsert',entry:row({characterId:'second-role'}),expectedVersion:1})).status,409);
 assert.equal((await a({type:'import',entries:[row({id:'invalid',characterId:'unknown'})]})).status,400);
 const read=(await a()).data;assert.equal(read.entries.length,2);assert.deepEqual(read.entries.find(r=>r.id==='entry-1'),row());assert.equal(read.versions['entry-1'],1);
 DB.close();
});
