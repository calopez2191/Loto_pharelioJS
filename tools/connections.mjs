import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import pg from 'pg'
export function options(db='loto_v2'){
  if(process.env.VERCEL||process.platform!=='win32')throw Error('Operación solo para la instancia local de Windows.')
  const key=JSON.parse(readFileSync(join(process.env.LOCALAPPDATA,'LotoPharelioV2','instalacion.json'),'utf8'))
  return {host:'127.0.0.1',port:55432,user:'loto_owner',password:key.admin,database:db,connectionTimeoutMillis:5000}
}
export async function owner(db){
  const client=new pg.Client(options(db))
  await client.connect()
  return client
}
