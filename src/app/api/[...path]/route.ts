import { NextRequest, NextResponse } from 'next/server'
import { Rechazo } from '../../../domain/libros.mjs'
import { change, snapshot } from '../../../server/books.mjs'
import { authorized, companies, Expired, login, logout, manage, profile } from '../../../server/identity.mjs'
import type {PoolClient} from 'pg'

export const runtime='nodejs'
export const dynamic='force-dynamic'
const cookie='lp_v2'
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status:number)=>reply({error},status)
const clear=(res:NextResponse)=>{
  res.cookies.set(cookie,'',{path:'/api',maxAge:0,httpOnly:true,sameSite:'strict'})
  return res
}
type Actor={name:string;master:boolean}
type Company={id:string;role:string}
async function handle(req:NextRequest){
  const action=req.nextUrl.pathname.slice(5)
  const write=req.method==='POST'
  const origin=process.env.APP_ORIGIN
  if(!origin || (process.env.VERCEL&&!origin.startsWith('https://')))return fail('Revisá la configuración de origen.',503)
  const local=!process.env.VERCEL&&new URL(origin).hostname==='localhost'
  const expected=local&&req.headers.get('host')==='127.0.0.1:4174'?'http://127.0.0.1:4174':origin
  if(req.headers.get('host')!==new URL(expected).host || (write && req.headers.get('origin')!==expected))return fail('Origen no autorizado.',403)
  if(!write&&action==='salud')return reply({app:'loto-pharelio-v2'})
  const token=req.cookies.get(cookie)?.value
  try{
    let p:Record<string,unknown>={}
    if(write){
      if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('Formato inválido.',415)
      const raw=await req.text()
      if(Buffer.byteLength(raw)>131072)return fail('Solicitud demasiado grande.',413)
      try{p=JSON.parse(raw)}catch{return fail('JSON inválido.',400)}
      if(!p||typeof p!=='object'||Array.isArray(p))return fail('Solicitud inválida.',400)
      if(action==='login'){
        const {token,end}=await login(p)
        const res=reply({ok:true})
        res.cookies.set(cookie,token,{httpOnly:true,secure:expected.startsWith('https:'),sameSite:'strict',path:'/api',expires:end})
        return res
      }
      if(action==='salir'){await logout(token);return clear(reply({ok:true}))}
    }
    const result=await authorized(token,async(db:PoolClient,user:Actor)=>{
      if(!write&&action==='perfil')return reply(await profile(db,user))
      if(write&&action==='administrar'){
        const r=await manage(db,user,p)
        return r.logout?clear(reply(r)):reply(r)
      }
      const m=/^libros\/([a-z0-9-]+)\/(fox|local)\/(\d{4})$/.exec(action)
      if(!m)return fail('Ruta no disponible.',404)
      const co=(await companies(db,user.name)).find((c:Company)=>c.id===m[1])
      if(!co || (write && (m[2]!=='local'||co.role==='reader')))return fail('Sin acceso a esta operación.',403)
      if(!write)return reply(await snapshot(db,co.id,+m[3],m[2]))
      return reply(await change(db,co,+m[3],p,user))
    },action==='administrar'&&write)
    return result
  }catch(e){
    if(e instanceof Expired)return clear(fail('Ingresá de nuevo.',401))
    if(e instanceof Rechazo)return fail(e.message,422)
    const code=(e as {code?:string})?.code
    if(code==='23505')return fail('Ya existe un registro con ese identificador.',409)
    console.error('Operación no procesada',code||'ERROR')
    return fail('No se completó la operación. Revisá la conexión a PostgreSQL.',503)
  }
}
export {handle as GET,handle as POST}
