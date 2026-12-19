// Prueba end-to-end local sobre una base efímera. No lee ni escribe los libros reales.
import {owner,options} from './connections.mjs'
import {migrate} from './migrate.mjs'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {randomBytes,randomUUID,scryptSync} from 'node:crypto'
import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {existsSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import pg from 'pg'
const port=4184,host='127.0.0.1',base='http://'+host+':'+port
const probe=createServer().listen(port,host)
await once(probe,'listening')
probe.close()
await once(probe,'close')
const name='loto_test_'+randomBytes(8).toString('hex')
const pass=randomBytes(16).toString('hex')
const root=await owner('postgres')
const url=new URL('postgresql://loto_api@127.0.0.1:55432/'+name)
const config=options(name)
const role=JSON.parse(readFileSync(process.env.LOCALAPPDATA+'/LotoPharelioV2/instalacion.json','utf8'))
url.password=role.api
let made=false,client,child
const env={...process.env,APP_ORIGIN:base,DATABASE_URL:url.href,AUTH_MODE:'local',LOTO_ORG:'prueba',NEXT_TELEMETRY_DISABLED:'1'}
async function request(path,cookie='',payload,status=200,origin=base){
  const response=await fetch(base+'/api/'+path,{headers:{origin,cookie,'Content-Type':'application/json'},
    method:payload?'POST':'GET',body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)})
  const data=await response.json()
  assert.equal(response.status,status,path+' · '+(data.error||response.status))
  return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]}
}
try{
  await root.query('create database '+name)
  made=true
  client=await owner(name)
  await migrate(client)
  await client.query("set loto.org='prueba'")
  const salt=randomBytes(24),digest=scryptSync(pass,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
  await client.query("insert into loto.users(name,salt,digest) values ('maestro',$1,$2)",[salt,digest])
  child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H',host,'-p',String(port)],{env,windowsHide:true,stdio:['ignore','inherit','inherit']})
  for(let i=0;i<100;i++){
    if(child.exitCode!==null)throw Error('No se inició Next.js')
    try{if((await request('salud')).data.app==='loto-pharelio-v2')break}catch{}
    await sleep(200)
  }
  await request('perfil','',undefined,401)
  await request('login','',{},403,'https://prueba.invalid')
  const login=async name=>(await request('login','',{name,password:pass})).cookie
  const master=await login('maestro')
  assert.equal((await request('perfil',master)).data.companies.length,0)
  const admin=async payload=>(await request('administrar',master,payload)).data
  const a=await admin({action:'company',title:'Empresa de prueba',year:2026})
  const b=await admin({action:'company',title:'Segunda empresa',year:2026})
  const path='libros/'+a.id+'/local/2026'
  const other='libros/'+b.id+'/local/2026'
  const save={action:'save',month:1,date:'2026-01-05',type:'PD',memo:'Apertura',local:true,
    token:randomUUID(),revision:0,lines:[{code:'1101',debit:1200,credit:0,center:'_'},
    {code:'3101',debit:0,credit:1200,center:'_'}]}
  const send=async (session,p,status=200)=>(await request(path,session,p,status)).data
  const user='registro'
  await admin({action:'createUser',user,password:pass,access:{[a.id]:'editor'}})
  const editor=await login(user)
  await request(other,editor,undefined,403)
  await request(path.replace('local','fox'),master,save,403)
  assert.equal((await request('perfil',editor)).data.companies.length,1)
  const [first,again]=await Promise.all([send(editor,save),send(editor,save)])
  assert.ok(first.id)
  assert.deepEqual(first,again)
  const item=(rev,fields={})=>({...save,token:randomUUID(),revision:rev,...fields})
  await send(editor,item(1,{action:'deleteEntry',id:first.id,confirm:'yes',reason:'Prueba',role:'master'}),422)
  await send(editor,item(1,{action:'editEntry',id:first.id}),422)
  await send(editor,item(1,{action:'close',reason:'Prueba'}),422)
  const conflict=await Promise.all([item(1),item(1)].map(async p=>(await fetch(base+'/api/'+path,{headers:{origin:base,cookie:master,'Content-Type':'application/json'},method:'POST',body:JSON.stringify(p)})).status))
  assert.deepEqual(conflict.sort(),[200,422])
  assert.equal((await send(master,item(2,{action:'close',reason:'Cierre de prueba'}))).closed,true)
  await send(master,item(3),422)
  const doc=(await request(path,master)).data
  assert.equal(doc.revision,3)
  assert.deepEqual(doc.entries.map(e=>e.number),[1,2])
  assert.equal((await request(other,master)).data.entries.length,0)
  await admin({action:'permissions',user,enabled:true,access:{[a.id]:'reader'}})
  await request(path,editor,undefined,401)
  const reader=await login(user)
  await request(path,reader)
  await send(reader,item(3),403)
  await request('salir',reader,{})
  await request(path,reader,undefined,401)
  const db=new pg.Client({...config,user:'loto_api',password:role.api})
  await db.connect()
  try{
    await db.query("set loto.org='prueba';set loto.actor='registro'")
    assert.equal((await db.query('select * from loto.companies')).rowCount,1)
    assert.equal((await db.query('select * from loto.movements')).rowCount,4)
    assert.equal((await db.query('update loto.companies set revision=0')).rowCount,0)
    await db.query("set loto.org='otra'")
    assert.equal((await db.query('select * from loto.entries')).rowCount,0)
  }finally{await db.end()}
  console.log('OK · API, autenticación, permisos, RLS, idempotencia, concurrencia, numeración y cierre.')
  if(process.argv.includes('--ui')){
    console.log('Acceso de prueba efímero en '+base+' · maestro · '+pass)
    for(let n=0;n<480&&!existsSync('tmp/fin-vista');n++)await sleep(1000)
  }
}finally{
  if(child&&child.exitCode===null){child.kill();await once(child,'exit')}
  await client?.end()
  if(made&&/^loto_test_[0-9a-f]{16}$/.test(name))await root.query('drop database '+name+' with (force)')
  await root.end()
}
