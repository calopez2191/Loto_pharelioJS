import {randomUUID,randomBytes,createHash,timingSafeEqual,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
import {createClient} from '@supabase/supabase-js'
import {transaction,cloudAuth} from './db.mjs'
import {ensure,insertSeed,project} from './books.mjs'
import {Rechazo,books} from '../domain/libros.mjs'
import {firstYear} from '../domain/ejercicios.mjs'

const derive=promisify(scrypt)
const hash=(value,salt)=>derive(value,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
const tokenHash=value=>createHash('sha256').update(value).digest('hex')
const clean=s=>typeof s==='string'?s.trim().toLowerCase():''
const nameOK=name=>/^[a-z0-9._-]{3,36}$/.test(name)
const log=(db,actor,activity)=>db.query('insert into loto.audit(actor,activity) values($1,$2)',[actor,activity])
const rpc=()=>createClient(process.env.SUPABASE_URL,process.env.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
const setActor=async(db,name)=>db.query("select set_config('loto.actor',$1,true)",[name])
const invalid='El usuario o la contraseña no son válidos.'
const validatePassword=p=>ensure(typeof p==='string'&&p.trim().length>=15&&p.length<=128,'Usá entre 15 y 128 caracteres.')
async function credentials(password){
  validatePassword(password)
  const salt=randomBytes(24)
  return [salt,await hash(password,salt)]
}

export async function login(data){
  const name=clean(data.name)
  ensure(nameOK(name)&&typeof data.password==='string'&&data.password.length<=128,invalid)
  const candidate=await transaction(async db=>{
    const r=await db.query(`insert into loto.attempts (bucket,counter,until_time) values ('login',1,now()+interval '60 seconds')
      on conflict(org,bucket) do update set counter=case when loto.attempts.until_time<now() then 1 else loto.attempts.counter+1 end,
      until_time=case when loto.attempts.until_time<now() then excluded.until_time else loto.attempts.until_time end returning counter`)
    ensure(r.rows[0].counter<=8,'Demasiados intentos. Esperá un minuto.')
    return (await db.query('select * from loto.users where name=$1',[name])).rows[0]
  })
  let token,end
  if(cloudAuth()){
    ensure(candidate?.enabled&&candidate.auth_id&&candidate.email,invalid)
    const result=await rpc().auth.signInWithPassword({email:candidate.email,password:data.password})
    const session=result.data.session
    ensure(!result.error&&session?.user.id===candidate.auth_id,invalid)
    token=session.access_token
    end=new Date(session.expires_at*1000)
  }else{
    const actual=await hash(data.password,candidate?.salt||randomBytes(24))
    ensure(candidate?.enabled&&candidate.digest&&timingSafeEqual(actual,candidate.digest),invalid)
    token=randomBytes(32).toString('hex')
    end=new Date(Date.now()+8*3600*1000)
  }
  await transaction(async db=>{
    const u=await db.query('select name from loto.users where name=$1 and enabled and version=$2 for share',[name,candidate.version])
    ensure(u.rowCount===1,invalid)
    await db.query('delete from loto.sessions where expires<=now()')
    await db.query('insert into loto.sessions(id,username,version,expires) values($1,$2,$3,$4)',[tokenHash(token),name,candidate.version,end])
    await db.query("delete from loto.attempts where bucket='login'")
    await log(db,name,'Inicio de sesión')
  })
  return {token,end}
}
export async function logout(token){
  if(token)await transaction(db=>db.query('delete from loto.sessions where id=$1',[tokenHash(token)]))
}
export class Expired extends Error{}
export async function authorized(token,fn,admin=false){
  if(!token)throw new Expired()
  let uid
  if(cloudAuth()){
    const {data,error}=await rpc().auth.getUser(token)
    if(error||!data.user)throw new Expired()
    uid=data.user.id
  }
  return transaction(async db=>{
    const row=(await db.query(`select u.name,u.auth_id,u.email,u.version from loto.sessions s join loto.users u
      on (u.org,u.name,u.version)=(s.org,s.username,s.version)
      where s.id=$1 and s.expires>now() and u.enabled for ${admin?'update':'share'} of u`,[tokenHash(token)])).rows[0]
    if(!row||(uid&&uid!==row.auth_id))throw new Expired()
    await setActor(db,row.name)
    return fn(db,{name:row.name,master:row.name==='maestro',email:row.email})
  })
}
export async function companies(db,name){
  const sql=`select c.id,c.name,c.initial,c.fox,c.template,c.report_name as "reportName",
     case when $1='maestro' then 'master' else m.role end as role
     from loto.companies c left join loto.memberships m on c.org=m.org and c.id=m.company and m.username=$1
     where ($1='maestro' or m.role is not null) order by c.position`
  return (await db.query(sql,[name])).rows
}
export async function profile(db,user){
  const result={name:user.name,master:user.master,companies:await companies(db,user.name),cloud:cloudAuth()}
  if(user.master){
    result.users=(await db.query('select name,enabled from loto.users order by name')).rows
    for(const u of result.users)u.access=await companies(db,u.name)
    result.log=(await db.query('select time,actor,activity from loto.audit order by id desc limit 30')).rows
  }
  return result
}
export async function manage(db,user,p){
  if(p.action==='password'){
    ensure(typeof p.current==='string'&&p.current.length<=128,'Revisá la contraseña actual.')
    validatePassword(p.password)
    if(cloudAuth()){
      const client=rpc()
      const r=await client.auth.signInWithPassword({email:user.email,password:p.current})
      ensure(!r.error,'Revisá la contraseña actual.')
      const updated=await client.auth.updateUser({password:p.password})
      ensure(!updated.error,'Supabase no pudo cambiar la contraseña.')
      await db.query('update loto.users set version=version+1 where name=$1',[user.name])
    }else{
      const old=(await db.query('select salt,digest from loto.users where name=$1',[user.name])).rows[0]
      ensure(timingSafeEqual(old.digest,await hash(p.current,old.salt)),'Revisá la contraseña actual.')
      const [salt,digest]=await credentials(p.password)
      await db.query('update loto.users set salt=$1,digest=$2,version=version+1 where name=$3',[salt,digest,user.name])
    }
    await log(db,user.name,'Cambio de contraseña')
    return {logout:true}
  }
  ensure(user.master,'Esta operación requiere el usuario maestro.')
  if(p.action==='company'){
    const name=typeof p.title==='string'?p.title.trim():''
    ensure(name && name.length<=65&&!/[\x00-\x1f]/.test(name),'Revisá el nombre de la empresa.')
    ensure(Number.isInteger(p.year)&&p.year>=1900&&p.year<=2199,'Año inválido.')
    const id=randomUUID()
    await db.query('insert into loto.companies(id,name,initial,report_name) values($1,$2,$3,$2)',[id,name,p.year])
    const seed=firstYear(p.year)
    await insertSeed(db,id,seed)
    await project(db,id,books(name,[seed],[])[0])
    await log(db,user.name,'Alta de empresa · '+name)
    return {id}
  }
  const name=clean(p.user)
  ensure(nameOK(name)&&name!=='maestro','Usuario inválido o reservado.')
  const prior=(await db.query('select name from loto.users where name=$1 for update',[name])).rows[0]
  ensure(p.action==='createUser'?!prior:p.action==='permissions'&&prior,'El usuario cambió o ya existe.')
  const grants=(await companies(db,user.name)).filter(c=>['reader','editor'].includes(p.access?.[c.id]))
  const enabled=!prior||p.enabled===true
  ensure(!enabled||grants.length,'Concedé acceso a una empresa como mínimo.')
  if(cloudAuth()){
    if(!prior){
      const email=clean(p.email)
      ensure(/^[^@\s]+@[^@\s]+$/.test(email)&&/^[0-9a-f-]{36}$/i.test(p.uid),'Vinculá una identidad de Supabase Auth.')
      await db.query('insert into loto.users(name,email,auth_id) values($1,$2,$3)',[name,email,p.uid])
    }else await db.query('update loto.users set enabled=$1,version=version+1 where name=$2',[enabled,name])
  }else{
    const [salt,digest]=!prior||p.password?await credentials(p.password):[null,null]
    if(!prior)await db.query('insert into loto.users(name,salt,digest) values($1,$2,$3)',[name,salt,digest])
    else await db.query('update loto.users set salt=coalesce($1,salt),digest=coalesce($2,digest),enabled=$3,version=version+1 where name=$4',[salt,digest,enabled,name])
  }
  await db.query('delete from loto.memberships where username=$1',[name])
  for(const c of grants)await db.query('insert into loto.memberships(username,company,role) values($1,$2,$3)',[name,c.id,p.access[c.id]])
  await log(db,user.name,(prior?'Accesos actualizados · ':'Alta de usuario · ')+name)
  return {ok:true}
}
