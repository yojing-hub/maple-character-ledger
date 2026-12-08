import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function openTestDatabase(filename=':memory:'){
 const database=new DatabaseSync(filename);database.exec(readFileSync(new URL('../drizzle/0000_cloud_ledger.sql',import.meta.url),'utf8'));
 database.exec(readFileSync(new URL('../drizzle/0001_characters.sql',import.meta.url),'utf8'));
 return wrapDatabase(database);
}
export function wrapDatabase(database){
 const prepare=sql=>({bind(...args){return statement(sql,args);},...statement(sql,[])});
 function statement(sql,args){return {bind(...values){return statement(sql,values);},async all(){return {results:database.prepare(sql).all(...args)};},async first(){return database.prepare(sql).get(...args)||null;},async run(){const r=database.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}};}};}
 return {prepare,async batch(statements){database.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());database.exec('COMMIT');return results;}catch(error){database.exec('ROLLBACK');throw error;}},close(){database.close();}};
}
