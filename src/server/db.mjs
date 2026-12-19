import pg from 'pg'
const state=globalThis
export const org=()=>process.env.LOTO_ORG||'local'
export const cloudAuth=()=>process.env.AUTH_MODE==='supabase'

function connect(){
  const url=new URL(process.env.DATABASE_URL)
  const local=['localhost','127.0.0.1'].includes(url.hostname)
  if(!['postgresql:','postgres:'].includes(url.protocol)||url.search)throw Error('Configuración PostgreSQL inválida')
  if(process.env.VERCEL&&(!cloudAuth()||local||!process.env.LOTO_ORG))throw Error('Configuración de nube incompleta')
  if(!local&&!cloudAuth())throw Error('Activá Supabase Auth para conexiones remotas.')
  const pool=new pg.Pool({
    connectionString:url.toString(),
    ssl:local?false:{rejectUnauthorized:true,...(process.env.PG_CA_BASE64?{ca:Buffer.from(process.env.PG_CA_BASE64,'base64').toString()}:{} )},
    max:local?6:2,idleTimeoutMillis:10000,connectionTimeoutMillis:7000,allowExitOnIdle:true
  })
  pool.on('error',e=>console.error('PostgreSQL',e.code))
  return pool
}

export async function transaction(fn){
  const pool=state.lotoV2Pool??=connect()
  const db=await pool.connect()
  try{
    await db.query('begin')
    const identity=(await db.query("select current_user as role, set_config('loto.org',$1,true),set_config('loto.actor','',true)",[org()])).rows[0]
    if(identity.role!=='loto_api')throw Error('La aplicación requiere el rol loto_api.')
    const result=await fn(db)
    await db.query('commit')
    return result
  }catch(e){
    await db.query('rollback').catch(()=>{})
    throw e
  }finally{db.release()}
}
