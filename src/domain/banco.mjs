// Conciliación manual. Los importes son centavos. Los movimientos se identifican
// por la partida y el renglón, aun si se renumera la cuenta o se repite el monto.
import {lastDay,ref,sum} from './modelo.mjs'

export function bankCents(raw){
  let s=String(raw??'').trim().replace(/^\$\s*/,'')
  if(!s)return null
  if(/^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s))s=s.replaceAll(',','')
  if(!/^-?\d{1,12}([.,]\d{1,2})?$/.test(s))return null
  const [whole,fraction='']=s.replace('-','').split(/[.,]/)
  return (s.startsWith('-')?-1:1)*(Number(whole)*100+Number(fraction.padEnd(2,'0')))||0
}

export function fullMonth({from,to}){
  return from.endsWith('-01')&&to===lastDay(+from.slice(0,4),+from.slice(5,7))
}
export function previousReport(reports,code,from){
  if(!from.endsWith('-01'))return
  const last=new Date(Date.parse(from)-86400000).toISOString().slice(0,10)
  return reports.find(r=>r.code===code&&r.to===last&&fullMonth(r))
}
export function bankMoves(entries,code,{from,to},previous){
  const rows=(previous?.pending||[]).map(row=>({...row,prior:true}))
  let zeros=0
  for(const e of entries){
    if(e.date<from||e.date>to)continue
    for(const [i,line] of e.lines.entries()){
      if(line.code!==code)continue
      const amount=line.debit-line.credit
      if(!amount){zeros++;continue}
      const key=[e.date,e.id,i,line.debit,line.credit,line.center].join('/')
      rows.push({key,date:e.date,id:e.id,ref:ref(e),memo:line.note||e.memo,amount})
    }
  }
  return {rows,zeros}
}

export function bankTotals(rows,marked,closing,balance){
  const pending=rows.filter(r=>!marked.has(r.key))
  const incoming=sum(pending,r=>Math.max(0,r.amount))
  const outgoing=sum(pending,r=>Math.max(0,-r.amount))
  const adjusted=closing==null?null:closing+incoming-outgoing
  const gap=adjusted==null?null:adjusted-balance
  if(![incoming,outgoing,balance,adjusted,gap].every(x=>x==null||Number.isSafeInteger(x)))throw Error('Importe fuera de rango.')
  return {pending,incoming,outgoing,adjusted,balance,closing,gap,cleared:rows.length-pending.length}
}

// Las conciliaciones se reconstruyen en orden. Solo el corte de mes completo
// aporta pendientes al siguiente. Los rangos personalizados se guardan aparte.
export function projectBanks(docs){
  const reports=docs.flatMap(d=>d.bankReports||[]).sort((a,b)=>a.to.localeCompare(b.to))
  if(!reports.length)return
  const result=[]
  const entries=docs.flatMap(d=>d.entries)
  for(const saved of reports){
    const {code,from,to,closing}=saved
    const prev=previousReport(result,code,from)
    const {rows}=bankMoves(entries,code,saved,prev)
    const marked=new Set(saved.marked)
    const valid=rows.map(r=>r.key).filter(k=>marked.has(k))
    const changed=rows.length!==saved.basis.length||rows.some((r,i)=>r.key!==saved.basis[i])
    result.push({code,from,to,closing,marked:valid,bookBalance:saved.bookBalance,changed,
      pending:rows.filter(r=>!marked.has(r.key))})
  }
  for(const d of docs)d.bankReports=result
}
