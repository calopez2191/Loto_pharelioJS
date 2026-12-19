import {months,natural} from './modelo.mjs'

export function firstYear(year){
  const plan=[
    ['1','Activo'],['11','Activo corriente'],['1101','Caja'],['1102','Bancos'],['1103','Cuentas por cobrar'],
    ['2','Pasivo'],['21','Pasivo corriente'],['2101','Proveedores'],
    ['3','Patrimonio'],['31','Capital y resultados'],['3101','Capital social'],['3102','Resultado del ejercicio'],
    ['4','Gastos'],['41','Gastos de operación'],['4101','Gastos generales'],
    ['5','Ingresos'],['51','Ingresos de operación'],['5101','Ventas']
  ]
  return blank(year,{accounts:plan.map(([code,name])=>({code,name,level:code.length===4?3:code.length,kind:+code[0],leaf:code.length===4,parent:code.length===1?null:code.slice(0,code.length===2?1:2)})),centers:{_:'Sin centro'},types:{PD:'Diario',CH:'Cheque',TR:'Transferencia',IN:'Ingreso'}})
}
export function blank(year,source){
  return {year,years:[year],native:true,accounts:source.accounts,centers:source.centers,types:source.types,
    openings:{},entries:[],issues:[],imported:new Date().toISOString(),
    periods:months.map((_,i)=>({month:i+1,active:true,closed:false,sourceClosed:false}))}
}
// Arrastres sin modificar la foto importada. Se guarda un solo saldo inicial por cuenta y centro.
export function cascade(books){
  let live=null
  for(const data of books){
    const map=new Map(data.accounts.map(a=>[a.code,a]))
    data.accounts.sort((a,b)=>a.code.localeCompare(b.code))
    data.cascade=true
    const starts={}
    for(const state of data.periods){
      const m=state.month
      if(!live&&!state.active)continue
      if(!live)live=structuredClone(data.openings[m]||{})
      if(!state.active){state.closed=!!(state.locked||data.annual);state.active=true;state.extended=true}
      starts[m]=structuredClone(live)
      for(const e of data.entries){
        if(e.month!==m)continue
        for(const l of e.lines){
          for(const c of ['all',l.center]){
            const ledger=live[c]??={}
            for(let a=map.get(l.code);a;a=map.get(a.parent)){
              const n=(ledger[a.code]||0)+(l.debit-l.credit)*natural(a.kind)
              if(!Number.isSafeInteger(n))throw Error('Importe fuera de rango')
              if(n===0)delete ledger[a.code]
              else ledger[a.code]=n
            }
          }
        }
      }
    }
    data.openings=starts
  }
}
