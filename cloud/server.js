import {validateEntry,LIMIT,CATEGORIES,DEFAULT_CHARACTER,characterId,validateCharacter} from '../ledger-core.js';
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'}});
const changes=result=>Number(result.meta?.changes||0);
export async function handleApi(request,env){
  const owner=request.headers.get('oai-authenticated-user-id');
  if(!owner||!request.headers.get('oai-authenticated-user-email'))return response({error:'請先登入。'},401);
  if(!env.DB)return response({error:'同步暫時無法使用。'},503);
  try{
    const characterResult=await env.DB.prepare('SELECT id,name FROM maple_characters WHERE owner=? ORDER BY rowid').bind(owner).all();
    const characters=[DEFAULT_CHARACTER,...(characterResult.results||[])];
    const knownCharacter=row=>characters.some(character=>character.id===characterId(row));
    if(request.method==='GET'){
      const result=await env.DB.prepare('SELECT payload,revision FROM maple_entries WHERE owner=? AND deleted=0').bind(owner).all();
      const rows=result.results||[];return response({characters,entries:rows.map(r=>validateEntry(JSON.parse(r.payload))),versions:Object.fromEntries(rows.map(r=>[JSON.parse(r.payload).id,r.revision]))});
    }
    if(request.method!=='POST')return response({error:'不支援此操作。'},405);
    if(request.headers.get('origin')!==new URL(request.url).origin)return response({error:'來源不符。'},403);
    if(!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'資料格式不正確。'},415);
    if(Number(request.headers.get('content-length')||0)>5000000)return response({error:'資料過大。'},413);
    const text=await request.text();if(text.length>5000000)return response({error:'資料過大。'},413);
    const body=JSON.parse(text);
    if(body.type==='create-character'){
      let character;try{character=validateCharacter(body.character);}catch(error){return response({error:error.message},400);}
      if(characters.length>=100)return response({error:'最多建立 100 個角色。'},409);
      if(characters.some(c=>c.id===character.id||c.name.toLocaleLowerCase()===character.name.toLocaleLowerCase()))return response({error:'角色已存在。'},409);
      const result=await env.DB.prepare('INSERT INTO maple_characters (owner,id,name) VALUES (?,?,?) ON CONFLICT DO NOTHING').bind(owner,character.id,character.name).run();
      return changes(result)?response({ok:true,character}):response({error:'角色已存在。'},409);
    }
    if(body.type==='import'){
      if(!Array.isArray(body.entries)||body.entries.length>LIMIT)return response({error:'備份紀錄過多。'},400);
      const entries=body.entries.map(validateEntry);
      if(entries.some(row=>!knownCharacter(row)))return response({error:'找不到角色。'},400);
      if(new Set(entries.map(r=>r.id)).size!==entries.length)return response({error:'備份內含重複紀錄。'},400);
      const count=await env.DB.prepare('SELECT COUNT(*) AS total FROM maple_entries WHERE owner=?').bind(owner).first();
      const existing=await env.DB.prepare('SELECT id FROM maple_entries WHERE owner=?').bind(owner).all();
      const ids=new Set((existing.results||[]).map(r=>r.id));
      if(Number(count.total)+entries.filter(r=>!ids.has(r.id)).length>LIMIT)return response({error:'雲端紀錄已達上限。'},409);
      let added=0;
      for(let i=0;i<entries.length;i+=100){
        const results=await env.DB.batch(entries.slice(i,i+100).map(row=>env.DB.prepare('INSERT INTO maple_entries (owner,id,payload,revision,deleted) SELECT ?,?,?,1,0 WHERE (SELECT COUNT(*) FROM maple_entries WHERE owner=?) < ? ON CONFLICT(owner,id) DO NOTHING').bind(owner,row.id,JSON.stringify(row),owner,LIMIT)));
        added+=results.reduce((sum,r)=>sum+changes(r),0);
      }
      return response({ok:true,added,skipped:entries.length-added});
    }
    if(!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0)return response({error:'缺少紀錄版本，請重新整理。'},400);
    if(body.type==='upsert'){
      const row=validateEntry(body.entry);if(!CATEGORIES.includes(row.category))return response({error:'請選擇新的分類。'},400);let result;
      if(!knownCharacter(row))return response({error:'找不到角色。'},400);
      if(body.expectedVersion>0){const existing=await env.DB.prepare('SELECT payload FROM maple_entries WHERE owner=? AND id=?').bind(owner,row.id).first();if(existing&&characterId(JSON.parse(existing.payload))!==characterId(row))return response({error:'不可變更紀錄所屬角色。'},409);}
      if(body.expectedVersion===0)result=await env.DB.prepare('INSERT INTO maple_entries (owner,id,payload,revision,deleted) SELECT ?,?,?,1,0 WHERE (SELECT COUNT(*) FROM maple_entries WHERE owner=?) < ? ON CONFLICT(owner,id) DO NOTHING').bind(owner,row.id,JSON.stringify(row),owner,LIMIT).run();
      else result=await env.DB.prepare('UPDATE maple_entries SET payload=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND deleted=0').bind(JSON.stringify(row),owner,row.id,body.expectedVersion).run();
      if(!changes(result))return response({error:'其他裝置已更新這筆紀錄，請重新開啟後修改。'},409);
      return response({ok:true,version:body.expectedVersion+1});
    }
    if(!['delete','restore'].includes(body.type)||typeof body.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(body.id))return response({error:'操作資料不正確。'},400);
    const deleted=body.type==='delete'?1:0;
    const result=await env.DB.prepare('UPDATE maple_entries SET deleted=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND deleted=?').bind(deleted,owner,body.id,body.expectedVersion,deleted?0:1).run();
    if(!changes(result))return response({error:'這筆紀錄已更新，請重新整理。'},409);
    return response({ok:true,version:body.expectedVersion+1});
  }catch(error){return response({error:error instanceof SyntaxError?'資料格式不正確。':error.message?.startsWith('紀錄')||error.message?.startsWith('金額')||error.message?.startsWith('日期')||error.message?.startsWith('項目')?error.message:'同步失敗，請稍後再試。'},error instanceof SyntaxError||error.message?.startsWith('紀錄')||error.message?.startsWith('金額')||error.message?.startsWith('日期')||error.message?.startsWith('項目')?400:503);}
}
export default {async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/api/entries')return handleApi(request,env);
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
  if(!request.headers.get('oai-authenticated-user-id'))return Response.redirect(url.origin+'/signin-with-chatgpt?return_to=%2F',302);
  const assets=typeof SITE_ASSETS==='undefined'?{}:SITE_ASSETS;
  const asset=assets[url.pathname];if(!asset)return new Response('Not found',{status:404});
  return new Response(request.method==='HEAD'?null:asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https://open.api.nexon.com data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'self' https://chatgpt.com"}});
}};
