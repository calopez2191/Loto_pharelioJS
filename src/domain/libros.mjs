import {period,ref,nextNumber,entryRestriction,originalLine,book,sum,annualPlan,difference,outstanding,totals,selectDates} from './modelo.mjs'
import {blank,cascade} from './ejercicios.mjs'
import {bankMoves,bankTotals,previousReport,projectBanks} from './banco.mjs'
export class Rechazo extends Error {}
function check(ok,msg){ if(!ok)throw new Rechazo(msg) }
function clean(s,max,required=true){
  check(typeof s==='string'&&(!required||s.trim())&&s.trim().length<=max,'Revisá el contenido y la longitud de los campos.')
  return s.trim()
}
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999999

// Configuración de la empresa. El código identifica una serie de correlativos.
function addVoucherType(docs,p,evt){
  const code=clean(p.code,6).toUpperCase()
  const name=clean(p.name,60).replace(/\s+/g,' ')
  const key=s=>s.trim().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  check(/^[A-Z0-9]{1,6}$/.test(code),'Usá de 1 a 6 letras o números para el código.')
  for(const doc of docs){
    check(!Object.keys(doc.types).some(c=>c.toUpperCase()===code),'Ese código de comprobante ya existe.')
    check(!Object.values(doc.types).some(n=>key(n)===key(name)),'Ese nombre de comprobante ya existe.')
  }
  return {...evt,action:'Alta de tipo de comprobante',detail:code+' · '+name,voucherType:{code,name}}
}

// Los cambios del plan se aplican desde el ejercicio elegido en adelante.
// Un ejercicio nuevo puede traer una copia del plan al momento de crearse.
function replayCatalog(d,e){
  if(e.deleteAccount){
    d.accounts=d.accounts.filter(a=>a.code!==e.deleteAccount)
  }else if(e.account){
    const index=d.accounts.findIndex(a=>a.code===e.account.code)
    if(index!==-1)d.accounts[index]={...e.account}
    else if(!e.editAccount)d.accounts.push({...e.account})
  }
}

function rememberBalances(d,used){
  for(const opening of Object.values(d.openings)){
    for(const center of Object.values(opening))for(const [code,n] of Object.entries(center)){
      if(n)used.add(code)
    }
  }
  for(const issue of d.issues)if(issue.opening||issue.prior)used.add(issue.code)
}
function protectCatalog(docs,balances){
  const movements=new Set(),parents=new Set(),reconciled=new Set()
  for(const d of docs){
    rememberBalances(d,balances)
    for(const s of d.bankReports)reconciled.add(s.code)
    for(const e of d.entries)for(const l of e.lines)movements.add(l.code)
    for(const a of d.accounts)if(a.parent)parents.add(a.parent)
  }
  for(const d of docs){
    d.accountLocks={}
    for(const a of d.accounts){
      const reason=!a.parent?'Es un rubro principal.':parents.has(a.code)?'Tiene subcuentas.':
        movements.has(a.code)?'Tiene movimientos registrados.':reconciled.has(a.code)?'Tiene conciliaciones bancarias guardadas.':balances.has(a.code)?'Tiene saldos registrados.':''
      if(reason)d.accountLocks[a.code]=reason
    }
  }
}
function catalogChange(d,docs,p,evt){
  const code=clean(p.code,14)
  const current=d.accounts.find(a=>a.code===code)
  const create=p.action==='account'
  const targets=docs.filter(y=>y.year>=d.year)
  check(!d.periods[p.month-1].closed,'Seleccioná un mes abierto para administrar el catálogo.')
  check(!d.periods[p.month-1].blockedBy&&!targets.some(y=>y.annual),'Hay un cierre posterior que protege este ejercicio.')
  check(/^[1-7][0-9A-Z]*$/.test(code),'El código debe comenzar con el rubro y usar solo números y letras mayúsculas.')
  if(create)check(!docs.some(y=>y.accounts.some(a=>a.code===code)),'Ya existe esta cuenta.')
  else check(current,'No se encontró la cuenta.')
  const reason=d.accountLocks[code]
  if(p.action==='deleteAccount'){
    check(!reason,'No se puede eliminar la cuenta. '+reason)
    return {...evt,action:'Baja de cuenta',detail:code+' · '+current.name,deleteAccount:code}
  }
  const name=clean(p.name,45)
  const leaf=p.group===undefined&&!create?current.leaf:p.group!=='on'
  const parent=p.parent===undefined&&!create?current.parent:clean(p.parent,13,false)||null
  const cost=leaf&&(p.cost===undefined&&!create?!!current.cost:p.cost==='on')
  check(!cost||Object.keys(d.centers).some(c=>c!=='_'),'La empresa no tiene centros de costo configurados.')
  if(!create){
    check(parent===current.parent,'La cuenta superior la determina el código de la cuenta.')
    check(leaf===current.leaf||!reason,'No se puede cambiar el tipo. '+reason)
  }
  let level=1,kind=+code[0]
  if(!parent){
    check(code.length===1&&!leaf,'El rubro principal debe ser agrupador y tener un dígito.')
  }else{
    check(code.startsWith(parent)&&code.length>parent.length,'El código debe comenzar con el de su cuenta superior.')
    for(const y of targets){
      const closest=y.accounts.filter(a=>a.code.length<code.length&&code.startsWith(a.code)).sort((a,b)=>b.code.length-a.code.length)[0]
      check(closest&&!closest.leaf,'La cuenta superior debe ser agrupadora.')
      check(closest.code===parent,'Usá la cuenta superior inmediata '+closest.code+'.')
      if(create)check(!y.accounts.some(a=>a.code.startsWith(code)),'El código abarcaría subcuentas que ya tienen otra cuenta superior.')
      level=closest.level+1;kind=closest.kind
    }
  }
  const account={...current,code,name,kind,parent,leaf,level,cost,local:true}
  if(create&&docs.some(y=>y.accounts.some(a=>a.reportCode===code)))account.reportCode=''
  const label=a=>a.name+' · '+(a.leaf?'Detalle':'Agrupación')+(a.cost?' · Con centro':'')
  return {...evt,action:create?'Alta de cuenta':'Modificación de cuenta',detail:code+' · '+(create?'':label(current)+' → ')+label(account),account,editAccount:!create}
}


// Un solo evento para la empresa. Se reconstruyen los códigos visibles sin
// modificar los asientos originales, los eventos previos ni los archivos DBF.
function applyRenumber(d,pairs){
  const codes=new Map(pairs)
  const translate=code=>codes.get(code)??code
  for(const a of d.accounts){
    if(codes.has(a.code)){
      a.reportCode??=a.code
      a.code=translate(a.code)
    }
    a.parent=translate(a.parent)
  }
  for(const e of d.entries)for(const l of e.lines)l.code=translate(l.code)
  for(const s of d.bankReports)s.code=translate(s.code)
  for(const issue of d.issues)issue.code=translate(issue.code)
  for(const opening of Object.values(d.openings)){
    for(const [center,amounts] of Object.entries(opening)){
      opening[center]=Object.fromEntries(Object.entries(amounts).map(([code,n])=>[translate(code),n]))
    }
  }
}

function renumberPlan(d,docs,p,evt){
  const state=d.periods[p.month-1]
  check(!state.closed&&!state.blockedBy,'Elegí un mes abierto sin cierres posteriores.')
  const from=clean(p.code,14),to=clean(p.newCode,14).toUpperCase()
  const a=d.accounts.find(r=>r.code===from)
  check(a,'Elegí una cuenta existente.')
  check(a.parent,'Los rubros principales tienen códigos fijos.')
  check(from!==to,'Escribí un número diferente al actual.')
  check(/^[1-7][0-9A-Z]*$/.test(to),'Ingresá hasta 14 dígitos o letras mayúsculas, empezando con el rubro.')
  check(to.startsWith(a.parent)&&to.length>a.parent.length,'Conservá el prefijo de la cuenta superior '+a.parent+'.')
  const accounts=new Map(),years=[],branches=new Map()
  let movements=0,entries=0
  for(const y of docs){
    const src=y.accounts.find(r=>r.code===from)
    check(!y.accounts.some(r=>r.code===to),'El número '+to+' ya existe en '+y.year+'.')
    if(!src)continue
    check(src.parent===a.parent&&src.kind===a.kind,'La cuenta tiene otra agrupación en '+y.year+'.')
    years.push(y.year)
    const branch=new Set([from])
    branches.set(y.year,branch)
    for(const r of [...y.accounts].sort((x,y)=>x.level-y.level)){
      if(branch.has(r.parent))branch.add(r.code)
    }
    const outside=y.accounts.filter(r=>!branch.has(r.code))
    const upper=outside.filter(r=>to.startsWith(r.code)).sort((x,y)=>y.code.length-x.code.length)[0]
    check(upper?.code===a.parent&&!upper.leaf,'El nuevo número debe quedar directamente bajo '+a.parent+'.')
    check(!outside.some(r=>r.code.startsWith(to)),'El código se superpone con otra rama del catálogo en '+y.year+'.')
    for(const r of y.accounts){
      if(!branch.has(r.code))continue
      check(r.code.startsWith(from),'La subcuenta '+r.code+' no comparte el prefijo de su superior.')
      const next=to+r.code.slice(from.length)
      check(next.length<=14,'La cuenta '+r.code+' excedería 14 caracteres con ese prefijo.')
      accounts.set(r.code,{code:r.code,newCode:next,name:r.name})
    }
    for(const entry of y.entries){
      const count=entry.lines.filter(l=>branch.has(l.code)).length
      movements+=count
      if(count)entries++
    }
  }
  const changes=[...accounts.values()].sort((x,y)=>x.code.localeCompare(y.code))
  const codes=new Map(changes.map(r=>[r.code,r.newCode]))
  const destinations=new Set(codes.values())
  for(const y of docs)for(const r of y.accounts){
    if(codes.has(r.code))check(branches.get(y.year)?.has(r.code),'La rama no coincide en '+y.year+'.')
    else check(!destinations.has(r.code),'El código '+r.code+' ya está en uso.')
  }
  const preview={from,to,name:a.name,parent:a.parent,changes,years,movements,entries}
  if(p.action==='previewRenumber')return {preview}
  check(p.confirm==='yes','Confirmá el cambio de número.')
  return {...evt,action:'Cambio de número de cuenta',renumber:[...codes],
    detail:from+' → '+to+' · '+a.name+' · '+changes.length+' cuenta(s) · '+movements+' movimiento(s) · '+years.join(', ')}
}

// Conciliar solo registra la comparación con el banco. No genera un asiento
// ni modifica movimientos, incluso al revisar meses que ya están cerrados.
function reconcileBank(d,docs,p,evt){
  const code=clean(p.code,14),from=clean(p.from,10),to=clean(p.to,10)
  check(Number.isSafeInteger(p.closing)&&Math.abs(p.closing)<100000000000000,'Ingresá el saldo final del banco.')
  check(Array.isArray(p.marked)&&p.marked.every(k=>typeof k==='string'),'Selección de movimientos inválida.')
  check(+to.slice(0,4)===d.year&&+to.slice(5,7)===p.month,'El corte no corresponde al período.')
  let data
  try{data=selectDates(docs,from,to)}catch(err){throw new Rechazo(err.message)}
  const account=book(data,p.month).map[code]
  check(account?.leaf&&account.kind===1,'Seleccioná una cuenta de detalle del activo.')
  const prev=previousReport(d.bankReports,code,from)
  const {rows}=bankMoves(data.entries,code,{from,to},prev)
  const basis=rows.map(r=>r.key),available=new Set(basis)
  const marked=new Set(p.marked)
  check(available.size===rows.length&&marked.size===p.marked.length&&p.marked.every(k=>available.has(k)),'Las marcas no coinciden con las partidas del período.')
  const totals=bankTotals(rows,marked,p.closing,account.balance)
  return {...evt,action:'Conciliación bancaria',bank:{code,from,to,closing:p.closing,marked:[...marked],basis,bookBalance:account.balance},
    detail:code+' · '+from+' al '+to+' · '+marked.size+' de '+rows.length+' marcados · Diferencia $'+(totals.gap/100).toFixed(2)}
}

// Semillas inmutables y bitácora en orden de revisión. El motor no abre conexiones.
export function books(company,seeds,changes,local=true){
    const docs=structuredClone(seeds)
    const years=docs.filter(d=>local||!d.native).map(d=>d.year)
    const balances=new Set()
    const events=local?structuredClone(changes):[]
    const revision=events.at(-1)?.seq||0
    for(const d of docs){
      Object.assign(d,{local,years,revision,annual:false,company,hasFox:!d.native})
      d.bankReports=[]
      d.reservedEntries=[]
      d.audit=[{time:d.imported,month:0,actor:'Sistema',action:d.native?'Ejercicio creado':'Importación verificada',detail:company+' · '+d.year}]
      for(const item of events){
        const e=item.event
        if(e.voucherType)d.types[e.voucherType.code]=e.voucherType.name
        // El orden es importante. Las partidas creadas después del cambio ya
        // contienen el nuevo código. Un ejercicio nuevo hereda el plan vigente.
        if(item.seq>(d.catalogRevision||0)){
          if(e.renumber)applyRenumber(d,e.renumber)
          else if(item.year<=d.year&&(e.account||e.deleteAccount))replayCatalog(d,e)
        }
        if(item.year!==d.year)continue
        if(e.bank){
          const {code,from,to}=e.bank
          d.bankReports=d.bankReports.filter(r=>r.code!==code||r.from!==from||r.to!==to)
          d.bankReports.push({...e.bank})
        }
        if(e.deleteEntry!=null){
          // La baja se aplica al reconstruir los libros, nunca al origen.
          const removed=d.entries.find(a=>a.id===e.deleteEntry)
          const {id,type,number,month}=removed
          d.reservedEntries.push({id,type,number,month})
          d.entries=d.entries.filter(a=>a.id!==id)
        }
        if(e.entry){
          if(e.entry.reversal)d.entries.find(x=>x.id===e.entry.reversal).reversedBy=e.entry.id
          if(e.replace)d.entries=d.entries.filter(x=>x.id!==e.replace)
          d.entries.push(e.entry)
        }
        if(e.closed!=null){
          const state=d.periods[e.month-1]
          state.closed=e.closed;state.locked=e.closed
        }
        if(e.annual===true){
          d.wasClosed=d.periods.map(p=>!!p.closed)
          d.annual=true;d.closing=e.entry?.id
          for(const p of d.periods)p.closed=true
        }
        if(e.annual===false){
          d.annual=false;d.closing=null
          d.periods.forEach((p,i)=>{p.closed=d.wasClosed[i]})
        }
        d.audit.unshift({time:item.time,month:e.month,actor:e.actor||'Local',action:e.action,detail:e.detail})
      }
      d.entries.sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
    }
    if(local){
      for(const d of docs)rememberBalances(d,balances)
      cascade(docs)
      projectBanks(docs)
      protectCatalog(docs,balances)
      let lock=null
      for(const d of [...docs].reverse()){
        d.futureLock=lock
        for(const p of [...d.periods].reverse()){
          p.blockedBy=lock
          if(d.annual||p.locked)lock=period(d.year,p.month)
        }
        d.unresolved=d.entries.filter(outstanding).length
      }
    }
    return docs
  }
export function validate(d,p,actor,docs){
    const m=p.month,yr=d.year
    check(Number.isInteger(m)&&d.periods[m-1]?.active,'Período no disponible.')
    const evt={month:m,actor:actor.name},state=d.periods[m-1]
    const master=actor.role==='master'
    check(master||actor.role==='editor','Acceso de consulta.')
    if(p.action==='addType'){
      check(master,'Solo el usuario maestro puede agregar tipos de comprobante.')
      return addVoucherType(docs,p,evt)
    }
    if(p.action==='bankReport')return reconcileBank(d,docs,p,evt)
    const id=[...d.entries,...d.reservedEntries].reduce((n,e)=>Math.max(n,e.id),0)+1
    function make(type,date,memo,lines,reversal=null,corrected=null){
      const month=Number(date.slice(5,7))
      // La asignación se realiza dentro de BEGIN IMMEDIATE, con los libros actualizados.
      const number=corrected?.number??nextNumber(d.entries,month,type,d.reservedEntries)
      check(Number.isSafeInteger(+number)&&+number<=999999,'Se agotó el correlativo de seis dígitos para este tipo y mes.')
      return {local:true,id:corrected?.id??id,month,type,date,number,sharedNumber:corrected?.local?!!corrected.sharedNumber:true,memo,lines,reversal}
    }
    if(p.action==='nextYear'){
      check(master&&yr===docs.at(-1).year&&yr<9999,'Solo se puede ampliar el último ejercicio.')
      return {...evt,month:0,action:'Nuevo ejercicio',detail:String(yr+1),next:yr+1}
    }
    if(p.action==='annual'||p.action==='undoAnnual'){
      check(master,'Se necesita el usuario maestro.')
      check(!d.futureLock,'Reabrí primero los cierres posteriores.')
      check(d.annual===(p.action==='undoAnnual'),'El estado anual cambió.')
      const close=!d.annual,reason=clean(p.reason,150)
      const annual={...evt,month:12,annual:close,action:close?'Cierre anual':'Reapertura anual',detail:reason}
      if(close){
        check(d.periods[11].active,'Falta diciembre.')
        for(const x of docs.filter(x=>x.year<=yr)){
          check(!x.unresolved,'Hay partidas descuadradas en '+x.year+'.')
          for(const q of x.periods.filter(q=>q.active)){
            const t=totals(x,q.month)
            check(!t.open&&!t.end&&t.debit===t.credit,'Diferencia de saldos en '+period(x.year,q.month))
          }
        }
        const {net,lines}=annualPlan(d)
        if(lines.length){
          check(!d.periods[11].closed,'Reabrí diciembre para generar la partida anual.')
          if(net){
            check(d.accounts.some(a=>a.leaf&&a.kind===3&&a.code===p.target),'Seleccioná una cuenta de patrimonio.')
            lines.push({code:p.target,center:'_',debit:Math.max(0,-net),credit:Math.max(0,net),note:'Resultado del ejercicio'})
          }
          const date=yr+'-12-31'
          annual.entry={...make('PD',date,'Cierre del ejercicio '+yr,lines.map(l=>({...l,date}))),annual:true}
          check(!difference(annual.entry),'Partida anual descuadrada.')
          annual.detail+=' · '+ref(annual.entry)
        }
      }else if(d.closing){
        const prev=d.entries.find(e=>e.id===d.closing)
        annual.entry={...make(prev.type,prev.date,'Reapertura de '+yr,prev.lines.map(l=>({...l,credit:l.debit,debit:l.credit})),prev.id),annual:true}
        annual.detail+=' · '+ref(annual.entry)
      }
      return annual
    }
    check(!d.annual,'El ejercicio está cerrado. Reabrilo antes de modificarlo.')
    if(['previewRenumber','renumber'].includes(p.action)){
      check(master,'Solo el usuario maestro puede cambiar el número de una cuenta.')
      return renumberPlan(d,docs,p,evt)
    }
    if(['account','editAccount','deleteAccount'].includes(p.action))return catalogChange(d,docs,p,evt)
    if(['close','reopen'].includes(p.action)){
      check(master,'Se necesita el usuario maestro.')
      const closed=p.action==='close'
      check(state.closed!==closed,'El estado del período cambió.')
      if(closed){
        const t=totals(d,m)
        check(!t.pending&&!t.open&&!t.end&&t.debit===t.credit,'Hay diferencias en el mes o en su apertura.')
        check(!docs.some(x=>x.year<=yr&&x.entries.some(e=>outstanding(e)&&(x.year<yr||e.month<=m))),'Hay partidas previas descuadradas.')
      }
      return {...evt,action:closed?'Cierre mensual':'Reapertura mensual',detail:clean(p.reason,120),closed}
    }
    check(!state.closed,'Este período está cerrado.')
    check(!state.blockedBy,'Reabrí el cierre posterior de '+state.blockedBy+' antes de afectar su saldo.')
    check(!docs.some(x=>x.year>yr&&x.annual),'Hay un cierre anual posterior.')
    let {date,type,memo,lines}=p,reversal=null,prior=null
    const editing=p.action==='editEntry'
    if(editing||p.action==='deleteEntry'){
      prior=d.entries.find(a=>a.id===p.id&&a.month===m)
      const restriction=entryRestriction(d,prior,actor.role)
      check(!restriction,restriction)
      if(p.action==='deleteEntry'){
        check(p.confirm==='yes','Confirmá la eliminación de la partida.')
        const reason=clean(p.reason,150)
        return {...evt,action:'Eliminación de partida',deleteEntry:prior.id,
          detail:ref(prior)+' · '+prior.date+' · '+prior.memo+' · Motivo de eliminación · '+reason}
      }
      check(type==null||type===prior.type,'El tipo de la partida se conserva al modificarla.')
      type=prior.type
    }else if(p.action==='reverse'||p.action==='correct'){
      prior=d.entries.find(a=>a.id===p.id&&a.month===m)
      check(prior?.local&&!prior.annual&&!prior.reversal&&!prior.reversedBy,'Solo se pueden modificar partidas locales vigentes.')
      check(!difference(prior)||master,'Solo el maestro puede regularizar esta partida.')
      if(p.action==='reverse'){
        reversal=prior.id;date=prior.date;type=prior.type;memo='Reversión de '+ref(prior)+' · '+clean(p.reason,85)
        lines=prior.lines.map(l=>({...l,debit:l.credit,credit:l.debit}))
      }else{
        check(master&&outstanding(prior),'Solo se corrigen partidas con diferencia.')
        type=prior.type
      }
    }else check(p.action==='save','Operación desconocida.')
    check(typeof date==='string'&&date.length===10&&date.startsWith(period(yr,m)+'-')&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,'Fecha fuera del período.')
    check(typeof type==='string'&&Object.hasOwn(d.types,type),'Tipo de comprobante inválido.')
    memo=clean(memo,120)
    check(Array.isArray(lines)&&lines.length>0&&lines.length<=100,'Se admiten hasta 100 líneas.')
    const retained=new Set()
    lines=lines.map(l=>{
      const account=l&&d.accounts.find(a=>a.code===l.code)
      check(account?.leaf&&!d.accounts.some(a=>a.parent===account.code),'Elegí una cuenta de detalle.')
      const original=editing&&originalLine(prior,l)
      if(original){
        check(!retained.has(original.rec),'Se repitió un renglón de origen.')
        retained.add(original.rec)
        return {...original,note:clean(l.note??'',200,false),date:prior.date===date?original.date:date}
      }
      check(reversal||!account.cost||l.center!=='_','Seleccioná un centro de costo para la cuenta '+account.code+'.')
      check(typeof l.center==='string'&&Object.hasOwn(d.centers,l.center),'Elegí un centro de costo válido.')
      check(money(l.debit)&&money(l.credit)&&((l.debit>0)!==(l.credit>0)),'Ingresá un importe positivo por línea.')
      return {code:l.code,center:l.center,note:clean(l.note??'',200,false),debit:l.debit,credit:l.credit,date}
    })
    const entry=make(type,date,memo,lines,reversal,reversal?null:prior)
    const diff=difference(entry)
    check(!diff||master&&(reversal||p.acceptDifference===true),'La partida no cuadra. El maestro puede aceptar la diferencia.')
    if(prior&&!reversal){
      if(!editing)check(!diff,'La corrección debe cuadrar.')
      if(!prior.local||prior.foxId)entry.foxId=prior.foxId||prior.id
      evt.replace=prior.id
    }
    const action=editing?'Modificación de partida':reversal?'Reversión':evt.replace?'Corrección':diff?'Partida descuadrada':'Partida'
    const detail=editing?ref(entry)+' · '+prior.date+' · '+prior.memo+' → '+date+' · '+memo:ref(entry)+' · '+memo
    return {...evt,action,detail:detail+(diff?' · Debe − haber = '+(diff/100).toFixed(2):''),entry}
  }

export function plan(docs,year,p,actor){
  check(actor?.name && p.local===true && typeof p.token==='string' && /^[a-f0-9-]{36}$/i.test(p.token),'Solicitud de escritura inválida.')
  const d=docs.find(x=>x.year===year)
  check(d,'Ejercicio no disponible.')
  check(p.revision===d.revision,'Los libros cambiaron. Volvé a cargar antes de guardar.')
  const event=validate(d,p,actor,docs)
  const seed=event.next?{...blank(event.next,d),catalogRevision:d.revision}:null
  return {event,seed}
}

export function receipt(e){
  return {id:e.entry?.id,code:e.account?.code||e.deleteAccount||e.renumber?.[0]?.[1]||e.voucherType?.code,closed:e.closed,next:e.next}
}
