import {execFileSync,spawn} from 'node:child_process'
import {existsSync,openSync,closeSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {parseEnv} from 'node:util'

if(process.platform!=='win32'||process.env.VERCEL)throw Error('Usá el iniciador en Windows local.')
const root=join(process.env.LOCALAPPDATA,'LotoPharelioV2')
const run=file=>execFileSync(process.execPath,[file],{windowsHide:true,stdio:'inherit'})
if(!existsSync('.next/BUILD_ID'))throw Error('Falta compilar. Ejecutá npm run build.')
run('tools/local.mjs')
const conf=parseEnv(readFileSync('.env.local','utf8'))
const db=new URL(conf.DATABASE_URL)
if(db.hostname!=='127.0.0.1'||db.port!=='55432'||db.pathname!=='/loto_v2'||db.username!=='loto_api'||
   conf.APP_ORIGIN!=='http://localhost:4174'||conf.AUTH_MODE!=='local'||conf.LOTO_ORG!=='local')
  throw Error('La configuración no corresponde a esta instalación local.')
run('tools/migrate.mjs')
async function ready(){
  try{
    const r=await fetch('http://127.0.0.1:4174/api/salud',{signal:AbortSignal.timeout(2000),redirect:'error'})
    return r.ok&&(await r.json()).app==='loto-pharelio-v2'
  }catch{return false}
}
if(!await ready()){
  const fd=openSync(join(root,'web.log'),'a')
  const file=resolve('node_modules/next/dist/bin/next')
  const app=spawn(process.execPath,[file,'start','-H','127.0.0.1','-p','4174'],{
    env:{...process.env,...conf,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1'},
    detached:true,windowsHide:true,stdio:['ignore',fd,fd]})
  closeSync(fd)
  app.unref()
  for(let n=0;n<100&&app.exitCode===null;n++){
    await wait(200)
    if(await ready())break
  }
  if(!await ready())throw Error('Revisá el puerto 4174 y el registro '+join(root,'web.log'))
  if(app.exitCode===null)writeFileSync(join(root,'web.pid'),String(app.pid))
}
console.log('Loto Pharelio V2 listo en http://localhost:4174/')
