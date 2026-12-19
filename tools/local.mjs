// PostgreSQL portátil para Windows. Solo conexiones por loopback y SCRAM.
import {existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync, appendFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import pg from 'pg'

if(process.platform!=='win32'||process.env.VERCEL) throw Error('Usá este iniciador en Windows local.')
const root=join(process.env.LOCALAPPDATA,'LotoPharelioV2')
const dir=join(root,'data'), bin=join(root,'pgsql','bin')
const run=(name,args,stdio='pipe')=>execFileSync(join(bin,name+'.exe'),args,{windowsHide:true,stdio,encoding:'utf8',timeout:65000})
if(!existsSync(join(bin,'postgres.exe')))throw Error('Faltan los binarios de PostgreSQL. Consultá el README.')
const pgctl=(...args)=>run('pg_ctl',['-D',dir,...args])
const running=()=>{try{pgctl('status');return true}catch{return false}}
if(process.argv.includes('--stop')){
  if(running())pgctl('stop','-m','fast','-w')
  process.exit(0)
}
const privateFile=join(root,'instalacion.json')
if(!existsSync(privateFile)){
  if(existsSync(dir)||existsSync('.env.local'))throw Error('Ya hay una instalación. Verificá la configuración antes de continuar.')
  writeFileSync(privateFile,JSON.stringify({admin:randomBytes(32).toString('hex'),api:randomBytes(32).toString('hex')}),{flag:'wx',mode:0o600})
}
const secret=JSON.parse(readFileSync(privateFile,'utf8'))
if(!existsSync(join(dir,'PG_VERSION'))){
  const pass=join(root,'init-password.tmp')
  try{
    writeFileSync(pass,secret.admin+'\n',{flag:'wx',mode:0o600})
    run('initdb',['-D',dir,'--encoding=UTF8','--locale=C','-U','loto_owner','--auth=scram-sha-256','--pwfile='+pass,'--data-checksums'])
    appendFileSync(join(dir,'postgresql.conf'),"\nlisten_addresses = '127.0.0.1'\nport = 55432\npassword_encryption = 'scram-sha-256'\nlog_statement = 'none'\nlog_min_error_statement = panic\n")
  }finally{if(existsSync(pass))unlinkSync(pass)}
}
if(!running())run('pg_ctl',['-D',dir,'start','-w','-l',join(root,'postgres.log')],'ignore')
const opts={host:'127.0.0.1',port:55432,user:'loto_owner',password:secret.admin,database:'postgres',connectionTimeoutMillis:5000}
const db=new pg.Client(opts)
await db.connect()
try{
  if(resolve((await db.query('SHOW data_directory')).rows[0].data_directory).toLowerCase()!==resolve(dir).toLowerCase())throw Error('Instancia incorrecta.')
  if(!(await db.query("select 1 from pg_roles where rolname='loto_api'")).rowCount){
    if(!/^[0-9a-f]{64}$/.test(secret.api))throw Error('Configuración inválida')
    await db.query("create role loto_api login nosuperuser nocreatedb nocreaterole nobypassrls password '"+secret.api+"'")
  }
  if(!(await db.query("select 1 from pg_database where datname='loto_v2'")).rowCount){
    await db.query('create database loto_v2')
    await db.query('revoke all on database loto_v2 from public')
    await db.query('grant connect on database loto_v2 to loto_api')
  }
}finally{await db.end()}
if(!existsSync('.env.local')){
  writeFileSync('.env.local','DATABASE_URL=postgresql://loto_api:'+secret.api+'@127.0.0.1:55432/loto_v2\nLOTO_ORG=local\nAUTH_MODE=local\nAPP_ORIGIN=http://localhost:4174\n',{flag:'wx',mode:0o600})
}
console.log('PostgreSQL local listo en 127.0.0.1:55432.')
