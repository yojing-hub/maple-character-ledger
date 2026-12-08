import http from 'node:http';import {DatabaseSync} from 'node:sqlite';import {readFileSync,mkdirSync} from 'node:fs';import path from 'node:path';
import {wrapDatabase} from '../tests/d1-adapter.mjs';import worker from '../dist/server/index.js';
const databasePath=path.resolve('../../work/maple-cloud-preview.sqlite');mkdirSync(path.dirname(databasePath),{recursive:true});const database=new DatabaseSync(databasePath);
if(!database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='maple_entries'").get())database.exec(readFileSync('drizzle/0000_cloud_ledger.sql','utf8'));
database.exec(readFileSync('drizzle/0001_characters.sql','utf8'));
const env={DB:wrapDatabase(database)};
http.createServer(async(req,res)=>{try{
 const headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value)headers.set(key,String(value));
 // Loopback preview only. Hosted identity comes exclusively from Sites dispatch.
 headers.set('oai-authenticated-user-id','local-cloud-preview');headers.set('oai-authenticated-user-email','preview@example.test');
 const chunks=[];for await(const chunk of req)chunks.push(chunk);
 const response=await worker.fetch(new Request('http://127.0.0.1:5190'+req.url,{method:req.method,headers,...req.method==='POST'?{body:Buffer.concat(chunks)}:{}}),env);
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
}catch{res.writeHead(500).end('Preview error');}}).listen(5190,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:5190/'));
