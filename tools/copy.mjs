// Carga única desde la V1. No abre los libros en modo escritura.
import {DatabaseSync} from 'node:sqlite'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {owner} from './connections.mjs'
import {insertSeed,project,snapshot} from '../src/server/books.mjs'
import {books} from '../src/domain/libros.mjs'

const root=resolve(process.argv[2]||'../Folio')
const load=name=>import(pathToFileURL(join(root,name)).href)
const {folder,ajustesEmpresa}=await load('ubicacion.mjs')
const {openBooks}=await load('libros.mjs')
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const sources=[]
const ro=file=>{
  const src=new DatabaseSync(join(folder,file+'.sqlite'),{readOnly:true})
  sources.push(src)
  src.exec('PRAGMA query_only=ON; PRAGMA temp_store=MEMORY; BEGIN')
  check(src.prepare('PRAGMA integrity_check').get().integrity_check==='ok','Base de origen inválida')
  return src
}
const db=await owner()
try{
  const access=ro('accesos')
  const all=access.prepare('select * from companies order by rowid').all()
  check(all.length===2,'Se esperaban exactamente las dos empresas autorizadas.')
  const users=access.prepare('select * from users').all()
  check(users.length===1 && users[0].name==='maestro' && users[0].enabled && users[0].digest,'Verificá las cuentas locales antes de migrar.')
  await db.query('begin')
  await db.query("set local loto.org='local'")
  await db.query('lock table loto.companies, loto.users in access exclusive mode')
  check((await db.query('select 1 from loto.companies union all select 1 from loto.users')).rowCount===0,'La V2 ya tiene información. Se conserva intacta.')
  const user=users[0]
  await db.query('insert into loto.users(name,salt,digest,version) values($1,$2,$3,$4)',[user.name,user.salt,user.digest,user.version])
  const totals=[]
  for(const co of all){
    check(/^[a-z0-9-]+$/.test(co.id),'Empresa inválida')
    const cfg=ajustesEmpresa(co.id)
    check(cfg.origen,'La empresa no tiene origen configurado')
    const src=ro(co.id)
    const original=openBooks(src,true,co.name)
    const rows=src.prepare('select * from snapshots order by year').all()
    const seeds=rows.map(r=>JSON.parse(r.content))
    const events=src.prepare('select * from changes order by seq').all().map(r=>({...r,event:JSON.parse(r.event)}))
    const revision=events.at(-1)?.seq||0
    const validation=src.prepare('select content from validation').get().content
    const digest=createHash('sha256').update(JSON.stringify([rows,events,validation])).digest('hex')
    await db.query('insert into loto.companies(id,name,initial,template,report_name,fox,revision) values($1,$2,$3,$4,$5,true,$6)',[co.id,co.name,co.initial,!!cfg.plantilla,cfg.razonSocial||co.name,revision])
    for(const d of seeds)await insertSeed(db,co.id,d)
    for(const r of events)await db.query('insert into loto.changes(company,seq,year,token,time,event) values($1,$2,$3,$4,$5,$6)',[co.id,r.seq,r.year,r.token,r.time,JSON.stringify(r.event)])
    await db.query('insert into loto.imports(company,records,source_hash) values($1,$2,$3)',[co.id,validation,digest])
    const stats={empresa:co.id,ejercicios:seeds.length,partidas:0,lineas:0,revision}
    for(const local of [true,false]){
      const docs=books(co.name,seeds,events,local)
      for(const doc of docs){
        if(!local&&doc.native)continue
        const expected=original.snapshot(doc.year,local)
        await project(db,co.id,doc)
        const actual=await snapshot(db,co.id,doc.year,local?'local':'fox')
        check(isDeepStrictEqual(actual,expected),'Diferencia frente al origen en '+doc.year+' · '+(local?'local':'histórico'))
        if(local){
          stats.partidas+=actual.entries.length
          stats.lineas+=actual.entries.reduce((n,e)=>n+e.lines.length,0)
        }
      }
    }
    totals.push(stats)
  }
  await db.query("insert into loto.audit(actor,activity) values('Sistema','Copia inicial de los libros verificada contra la versión local')")
  await db.query('commit')
  console.table(totals)
  console.log('Copia local íntegra. No se copiaron sesiones.')
}catch(err){
  await db.query('rollback')
  console.error('Copia cancelada.',err.code==='ERR_SQLITE_ERROR'?err.message:err.code||err.message,err.stack?.split('\n')[1])
  process.exitCode=1
}finally{for(const s of sources)s.close();await db.end()}
