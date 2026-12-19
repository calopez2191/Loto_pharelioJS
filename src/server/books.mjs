import {createHash} from 'node:crypto'
import {books,plan,receipt,Rechazo} from '../domain/libros.mjs'

export const ensure=(ok,message)=>{if(!ok)throw new Rechazo(message)}
export async function insertSeed(db,id,doc){
  await db.query('insert into loto.seeds(company,year,content) values($1,$2,$3)',[id,doc.year,JSON.stringify(doc)])
}

// Vista derivada. Un ejercicio y sus comprobantes se actualizan dentro de la misma transacción.
export async function project(db,company,doc){
  const {entries,...summary}=doc
  const mode=doc.local?'local':'fox'
  const params=[company,doc.year,mode]
  await db.query(`insert into loto.years(company,year,mode,content) values ($1,$2,$3,$4)
    on conflict(org,company,year,mode) do update set content=excluded.content`,[...params,JSON.stringify(summary)])
  await db.query(`delete from loto.entries where company=$1 and year=$2 and mode=$3 and not (id=any($4::int[]))`,[...params,entries.map(e=>e.id)])
  if(entries.length)await db.query(`insert into loto.entries(company,year,mode,id,day,kind,number,legacy,entry)
    select $1,$2,$3,(item->>'id')::int,(item->>'date')::date,item->>'type',(item->>'number')::int,
      coalesce((item->>'local')::boolean,false) and not coalesce((item->>'sharedNumber')::boolean,false), item
    from jsonb_array_elements($4::jsonb) as item
    on conflict(org,company,year,mode,id) do update set day=excluded.day,kind=excluded.kind,number=excluded.number,
      legacy=excluded.legacy,entry=excluded.entry where loto.entries.entry is distinct from excluded.entry`,
    [...params,JSON.stringify(entries)])
}

export async function snapshot(db,id,year,mode){
  const result=await db.query(`select y.content,
    coalesce((select json_agg(e.entry order by day,id) from loto.entries e
      where (e.org,e.company,e.year,e.mode)=(y.org,y.company,y.year,y.mode)), '[]') entries
    from loto.years y where company=$1 and year=$2 and mode=$3`,[id,year,mode])
  const row=result.rows[0]
  ensure(row,'Ejercicio no disponible.')
  return {...row.content,entries:row.entries}
}

export async function change(db,co,year,p,who){
  ensure(co.role!=='reader' && p?.local===true && typeof p.token==='string' && /^[a-f0-9-]{36}$/i.test(p.token),'Solicitud de escritura inválida.')
  // Se bloquea solo esta empresa porque los cierres y los arrastres cruzan años.
  const row=(await db.query('select revision from loto.companies where id=$1 for update',[co.id])).rows[0]
  ensure(row,'Sin acceso de escritura.')
  const fp=createHash('sha256').update(JSON.stringify(p)).digest('hex')
  const prior=(await db.query('select year,event,fingerprint from loto.changes where company=$1 and token=$2',[co.id,p.token])).rows[0]
  if(prior){
    ensure(prior.year===year&&prior.event.actor===who.name&&prior.fingerprint===fp,'La solicitud ya se utilizó para otra operación.')
    return receipt(prior.event)
  }
  ensure(row.revision===p.revision,'Los libros cambiaron. Volvé a cargar antes de guardar.')
  const seeds=(await db.query('select content from loto.seeds where company=$1 order by year',[co.id])).rows.map(r=>r.content)
  const changes=(await db.query('select seq,year,time,event from loto.changes where company=$1 order by seq',[co.id])).rows
  const docs=books(co.name,seeds,changes)
  const {event,seed}=plan(docs,year,p,{name:who.name,role:co.role})
  if(event.preview)return event.preview
  const seq=row.revision+1, time=new Date().toISOString()
  if(seed){await insertSeed(db,co.id,seed);seeds.push(seed)}
  await db.query('insert into loto.changes(company,seq,year,token,time,event,fingerprint) values($1,$2,$3,$4,$5,$6,$7)',[co.id,seq,year,p.token,time,JSON.stringify(event),fp])
  await db.query('update loto.companies set revision=$1 where id=$2',[seq,co.id])
  changes.push({seq,year,time,event})
  const next=books(co.name,seeds,changes)
  for(const d of next){
    // Si solo cambió la revisión, no reescribir los comprobantes.
    const before=docs.find(v=>v.year===d.year)
    if(before && JSON.stringify({...before,revision:seq})===JSON.stringify(d)){
      const {entries,...summary}=d
      await db.query("update loto.years set content=$1 where company=$2 and year=$3 and mode='local'",[JSON.stringify(summary),co.id,d.year])
    }else await project(db,co.id,d)
  }
  return receipt(event)
}
