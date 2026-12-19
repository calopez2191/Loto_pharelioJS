// Adaptador exclusivo de pruebas. No se importa en el sitio.
import {books,plan,receipt,Rechazo} from '../src/domain/libros.mjs'
export function openBooks(tmp,readonly=false){
  const seeds=tmp.prepare('SELECT * FROM snapshots ORDER BY year').all().map(r=>JSON.parse(r.content))
  const events=[],name='Empresa de referencia'
  return {
    close(){tmp.close()},
    snapshot(year,local=false){
      const d=books(name,seeds,events,local).find(x=>x.year===year)
      if(!d||(!local&&d.native))throw new Rechazo('Ejercicio no disponible.')
      return d
    },
    change(year,p,actor){
      if(readonly)throw new Rechazo('Solo lectura')
      const prior=events.find(e=>e.token===p.token)
      if(prior){
        if(prior.year!==year||prior.event.actor!==actor?.name)throw new Rechazo('Solicitud inválida')
        return receipt(prior.event)
      }
      const {seed,event}=plan(books(name,seeds,events),year,p,actor)
      if(event.preview)return event.preview
      if(seed)seeds.push(seed)
      events.push({year,event,seq:events.length+1,token:p.token,time:new Date().toISOString()})
      return receipt(event)
    }
  }
}
