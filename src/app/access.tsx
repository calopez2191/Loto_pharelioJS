'use client'
import {useEffect,useState,type FormEvent} from 'react'

export default function Access({cloud}:{cloud:boolean}){
  const [account,setAccount]=useState<{master:boolean,companies:unknown[]}|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  async function connect(form?:FormData){
    setBusy(true)
    setError('')
    try{
      if(form){
        const login=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))})
        if(!login.ok)throw Error((await login.json()).error)
      }
      const r=await fetch('/api/perfil',{cache:'no-store'})
      if(r.status===401&&!form)return
      const data=await r.json()
      if(!r.ok)throw Error(data.error)
      setAccount(data)
    }catch(e){setError(e instanceof Error?e.message:'Error de conexión.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{void connect()},[])
  useEffect(()=>{
    if(!account?.companies.length)return
    let active=true
    import('../ui/app.mjs').then(mod=>{if(active)return mod.start(account)})
      .catch(()=>{if(active)setError('No fue posible cargar los libros. Volvé a abrir la página.')})
    return ()=>{active=false}
  },[account])
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!busy)void connect(new FormData(e.currentTarget))
  }
  async function createCompany(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy)return
    const fields=new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try{
      const r=await fetch('/api/administrar',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'company',title:fields.get('title'),year:Number(fields.get('year'))})})
      if(r.status===401)return location.reload()
      if(!r.ok)throw Error((await r.json()).error)
      await connect()
    }catch(e){setError(e instanceof Error?e.message:'No se pudo crear la empresa.')}
    finally{setBusy(false)}
  }
  if(account&&!account.companies.length)return <div id="shell"><main className="access">
    <section className="accessBrand" aria-label="Loto Pharelio">
      <div className="brand"><img src="/logo.svg#completo" width="1536" height="1024" alt="Loto Pharelio"/></div>
    </section>
    <section className="accessForm"><div>
      <h1>{account.master?'Primera empresa':'Sin empresas asignadas'}</h1>
      {account.master?<form id="signIn" onSubmit={createCompany}>
        <label>Nombre de la empresa<input name="title" maxLength={65} required/></label>
        <label>Ejercicio inicial<input name="year" type="number" defaultValue={new Date().getFullYear()} min={1900} max={2199} required/></label>
        {error&&<div role="alert" className="error">{error}</div>}
        <button className="btn primary" disabled={busy}>Crear empresa</button>
      </form>:<p>Solicitá acceso al usuario maestro.</p>}
      <button className="btn" onClick={()=>void fetch('/api/salir',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(()=>location.reload())}>Cerrar sesión</button>
    </div></section>
  </main></div>
  if(account)return <>
    <div id="shell"><div className="loading">{error||'Abriendo libros…'}</div></div>
    <dialog id="modal" aria-labelledby="dialogTitle"></dialog>
    <div id="toast" role="status"></div>
  </>
  return <div id="shell"><main className="access">
    <section className="accessBrand" aria-label="Loto Pharelio">
      <div className="brand"><img src="/logo.svg#completo" width="1536" height="1024" alt="Loto Pharelio · Contabilidad para empresas"/></div>
    </section>
    <section className="accessForm"><div>
      <span className="eyebrow"><i/>Versión 2 · {cloud?'Supabase':'PostgreSQL local'}</span>
      <h1>Iniciar sesión</h1><p>Ingresá con tu usuario y contraseña.</p>
      <form id="signIn" onSubmit={submit}>
        <label>Usuario<input autoComplete="username" maxLength={36} name="name" required/></label>
        <label>Contraseña<input autoComplete="current-password" maxLength={128} type="password" name="password" required/></label>
        {error&&<div role="alert" className="error">{error}</div>}
        <button type="submit" disabled={busy} className="btn primary">{busy?'Conectando…':'Ingresar'} <span aria-hidden>→</span></button>
      </form>
      <small>{cloud?'Acceso por empresa':'Esta versión guarda los datos en esta computadora.'}</small>
    </div></section>
  </main></div>
}
