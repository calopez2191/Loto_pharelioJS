// Comparación inicial en modo lectura. Una vez que haya nuevos asientos se esperan diferencias.
import {DatabaseSync} from 'node:sqlite'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {timingSafeEqual} from 'node:crypto'
import {owner} from './connections.mjs'
import {snapshot} from '../src/server/books.mjs'
import {companies} from '../src/server/identity.mjs'

const base=resolve(process.argv[2]||'../Folio')
const load=file=>import(pathToFileURL(join(base,file)).href)
const {folder}=await load('ubicacion.mjs')
const {openBooks}=await load('libros.mjs')
const src=file=>{
  const db=new DatabaseSync(join(folder,file+'.sqlite'),{readOnly:true})
  db.exec('PRAGMA query_only=ON; PRAGMA temp_store=MEMORY; BEGIN')
  return db
}
const check=(ok,what)=>{if(!ok)throw Error('Revisá '+what+'. El origen y la copia pueden haber cambiado.')}
const db=await owner()
try{
  await db.query('begin isolation level repeatable read read only')
  await db.query("set local role loto_api; set local loto.org='local'; set local loto.actor='maestro'")
  const access=src('accesos')
  const list=await companies(db,'maestro')
  try{
    const old=access.prepare("select salt,digest from users where name='maestro'").get()
    const user=(await db.query("select salt,digest from loto.users where name='maestro' and enabled")).rows[0]
    check(user&&timingSafeEqual(old.salt,user.salt)&&timingSafeEqual(old.digest,user.digest),'el acceso maestro')
    check(isDeepStrictEqual(list.map(c=>c.id),access.prepare('select id from companies order by rowid').all().map(c=>c.id)),'las empresas')
  }finally{access.close()}
  for(const c of list){
    const store=src(c.id)
    try{
      const old=openBooks(store,true,c.name)
      const years=store.prepare('select year from snapshots order by year').all()
      let count=0,lines=0,maxBytes=0
      for(const {year} of years)for(const mode of ['local','fox']){
        const expected=old.snapshot(year,mode==='local')
        const doc=await snapshot(db,c.id,year,mode)
        check(isDeepStrictEqual(doc,expected),c.id+' / '+year+' / '+mode)
        maxBytes=Math.max(maxBytes,Buffer.byteLength(JSON.stringify(doc)))
        if(mode==='local'){
          count+=doc.entries.length
          lines+=doc.entries.reduce((n,e)=>n+e.lines.length,0)
        }
      }
      console.log(c.id,{years:years.length,count,lines,maxBytes})
    }finally{store.close()}
  }
  console.log('Verificación de lectura OK · acceso, permisos del rol web y libros en ambos modos.')
}finally{await db.query('rollback');await db.end()}
