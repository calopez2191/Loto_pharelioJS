import {owner} from './connections.mjs'
import {readdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

export async function migrate(client){
  await client.query('begin')
  try{
    await client.query('create schema if not exists loto_admin')
    await client.query('create table if not exists loto_admin.versions (file text primary key, digest text not null)')
    for(const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort()){
      const sql=readFileSync('supabase/migrations/'+file,'utf8')
      const digest=createHash('sha256').update(sql.replaceAll('\r','')).digest('hex')
      const prior=(await client.query('select digest from loto_admin.versions where file=$1',[file])).rows[0]
      if(prior&&prior.digest!==digest)throw Error('La migración aplicada cambió. Creá una nueva.')
      if(!prior){
        await client.query(sql)
        await client.query('insert into loto_admin.versions values($1,$2)',[file,digest])
      }
    }
    await client.query('commit')
  }catch(e){await client.query('rollback');throw e}
}
if(import.meta.main){
  const db=await owner()
  try{await migrate(db);console.log('Esquema PostgreSQL verificado.')}finally{await db.end()}
}
