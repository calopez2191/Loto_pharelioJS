// Importes en centavos. Este módulo se comparte con las pruebas y el servidor.

export const months = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ')
export const period = (year,m) => year + '-' + String(m).padStart(2,'0')
export const natural = kind => [1,4,6].includes(kind) ? 1 : -1
export const kinds = ['','Activo','Pasivo','Patrimonio','Gastos','Ingresos','Orden deudora','Orden acreedora']
export const pad = n => String(n).padStart(6,'0')
// La empresa y el ejercicio ya están delimitados por el libro de la consulta.
// El prefijo solo identifica comprobantes guardados con la serie local anterior.
export const seriesPrefix = e => e.local&&!e.sharedNumber?'L·':''
export const ref = e => seriesPrefix(e) + e.type + '-' + pad(e.number)
// El libro ya delimita las fechas y el centro. Agrupar comprobantes enteros
// evita contar dos veces una partida que tiene varios renglones del centro.
export function entryGroups(types,entries){
  const groups=new Map([['',entries],...Object.keys(types).map(code=>[code,[]])])
  for(const e of entries)groups.get(e.type).push(e)
  return groups
}
export function nextNumber(entries,month,type,reserved=[]){
  let last=0
  for(const group of [entries,reserved])for(const e of group)if(e.month===month&&e.type===type)last=Math.max(last,Number(e.number))
  return last+1
}
export function cents(raw) {
  const text = String(raw).trim()
  if (text === '') return 0
  // Admitir pegado en USD y la coma decimal de la captura manual.
  // Solo se quitan separadores de miles si la agrupación está completa.
  const value=text.replace(/^\$\s*/,'')
  const grouped=/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d{0,2})?$/.test(value)
  const s=grouped?value.replaceAll(',',''):value.replace(',','.')
  if (!/^\d{1,10}(?:\.\d{0,2})?$/.test(s)) return NaN
  const [a,b=''] = s.split('.')
  return Number(a)*100 + Number(b.padEnd(2,'0'))
}
export const sum = (items,fn) => items.reduce((s,r) => s+fn(r),0)
export function book(data,m,center='') {
  const range=data.range
  const start=(range?data.rangeOpening:data.openings[m])?.[center||"all"]||{}
  const accounts = data.accounts.map(a=>({...a,opening:start[a.code]||0,debit:0,credit:0,moves:[]}))
  const map = Object.fromEntries(accounts.map(a=>[a.code,a]))
  const series = months.map((name,i)=>({month:i+1,name,income:0,expense:0,net:0}))
  const journal = []
  for(const e of range?[...data.before,...data.entries]:data.entries) {
    const row = series[e.month-1]
    for(const line of e.lines){
      if(center && line.center!==center) continue
      const {code,debit,credit} = line
      const account=map[code]
      if(account.kind===5) row.income+=credit-debit
      if(account.kind===4) row.expense+=debit-credit
      if(!range&&e.month>m) continue
      const current = range?e.date>=range.from:e.month===m
      const move = {e,line,account:account.name}
      if(current) journal.push(move)
      for(let a=account;a;a=map[a.parent]){
        if(current){
          a.debit+=debit
          a.credit+=credit
          a.moves.push(move)
        }else if(range||(e.local&&!data.cascade)) a.opening+=(debit-credit)*natural(a.kind)
      }
    }
  }
  // En el histórico, las aperturas de FoxPro pueden diferir de los cierres previos.
  // Las mostramos separadas, sin sumarlas como cargos o abonos.
  let hasBridge=false
  if(range&&!data.local)for(const issue of data.issues){
    if(issue.center!==(center||'all'))continue
    const a=map[issue.code],change=issue.opening-issue.prior
    if(!a||!change)continue
    a.bridge=(a.bridge||0)+change
    a.moves.push({change,date:issue.date})
    hasBridge=true
  }
  for (const a of accounts){
    if(a.bridge!=null)a.moves.sort((a,b)=>(a.date||a.e.date).localeCompare(b.date||b.e.date)||Number(!!b.change)-Number(!!a.change))
    const sign=natural(a.kind)
    a.delta=(a.debit-a.credit)*sign || 0
    a.balance=a.opening+a.delta+(a.bridge||0)
  }
  for(const s of series) s.net=s.income-s.expense
  const entries = data.entries.filter(e=>(range||e.month===m) && (!center||e.lines.some(l=>l.center===center)))
  const leaves=accounts.filter(a=>a.leaf)
  const current=series[m-1]
  return {accounts,map,leaves,entries,journal,series,hasBridge,current,prev:series[m-2],
    debit:sum(leaves,a=>a.debit), credit:sum(leaves,a=>a.credit)}
}

export const difference=e=>sum(e.lines,l=>l.debit-l.credit)
export const outstanding=e=>!e.reversal&&!e.reversedBy&&difference(e)!==0
// La misma regla se aplica a cada fila del listado y al confirmar el cambio.
export function entryRestriction(d,e,role){
  if(!d?.local||role!=='master')return 'Solo el usuario maestro puede cambiar partidas en los libros locales.'
  const p=d.periods[e?.month-1]
  if(!p?.active)return 'No se encontró la partida en este período.'
  if(d.annual||p.closed)return 'El período está cerrado.'
  if(p.blockedBy)return 'Un cierre posterior protege esta partida.'
  if(e.reversal||e.reversedBy)return 'Las partidas de una reversión conservan su historial.'
  if(isLiquidation(e))return 'Las partidas de cierre y reapertura se administran desde Cierre de libros.'
  return ''
}
// Preservar los renglones históricos sin importe (por ejemplo, cheques
// anulados) si solo se ajustó el concepto o la descripción del renglón.
export function originalLine(prior,line){
  if(!prior||!Number.isInteger(line?.rec))return
  return prior.lines.find(l=>l.rec===line.rec&&l.code===line.code&&l.center===line.center&&
    l.debit===line.debit&&l.credit===line.credit)
}
export function totals(data,m){
  const b=book(data,m)
  const open=sum(b.leaves,a=>a.opening*natural(a.kind))
  const end=sum(b.leaves,a=>a.balance*natural(a.kind))
  return {open,end,debit:b.debit,credit:b.credit,count:b.entries.length,pending:b.entries.filter(outstanding).length}
}
export function annualPlan(data){
  const lines=[]
  for(const center of Object.keys(data.centers)){
    for(const a of book(data,12,center).leaves){
      if(![4,5].includes(a.kind)||!a.balance)continue
      const value=-natural(a.kind)*a.balance
      lines.push({code:a.code,center,debit:Math.max(0,value),credit:Math.max(0,-value),note:'Liquidación anual'})
    }
  }
  const net=sum(lines,l=>l.debit-l.credit)
  return {lines,net}
}
export function trialModel(b,level,zeros,monthly){
  const rows=b.accounts.filter(a=>{
    if(level==='detail'&&!a.leaf)return false
    if(+level>0&&a.level>+level)return false
    return zeros||a.debit||a.credit||(!monthly&&(a.opening||a.balance||a.bridge))
  })
  const roots=b.accounts.filter(a=>!a.parent)
  const side=(s,field)=>sum(roots.filter(a=>natural(a.kind)===s),a=>a[field])
  const field=monthly?'delta':'balance'
  return {rows,debit:b.debit,credit:b.credit,debtor:side(1,field),creditor:side(-1,field)}
}

// Informes. Las partidas de liquidación transfieren el resultado, no son actividad del período.
export function isLiquidation(e){
  return !!e.annual || (!e.local && e.month===12 && e.date.endsWith('-12-31') &&
    /^CIERRE CONTABLE EJERCICIO\s*\/\s*\d{4}$/i.test(e.memo.trim()) &&
    e.lines.some(l=>/^[45]/.test(l.code)) && e.lines.every(l=>/^[345]/.test(l.code)))
}

// Las posiciones de los estados siguen al rubro que se renumeró, aunque
// el número anterior vuelva a usarse para otra cuenta.
const reportCode=a=>a.reportCode??a.code
function incomeResult(label,value,kind='subtotal'){
  return {kind,label:(value<0?'Pérdida ':'Utilidad ')+label,value}
}
function incomeBeforeTax(d,m,center,monthly,tree){
  const first=d.range?+d.range.from.slice(5,7):monthly?m:d.periods.find(p=>p.active).month
  const map=new Map(d.accounts.map(a=>[a.code,{...a,value:0}]))
  const branches=new Map()
  for(const a of map.values()){
    if(!branches.has(a.parent))branches.set(a.parent,[])
    branches.get(a.parent).push(a)
  }
  const children=c=>branches.get(c)||[]
  let excluded=0
  for(const e of d.entries){
    if(!d.range&&(e.month<first||e.month>m))continue
    if(isLiquidation(e)){excluded++;continue}
    for(const l of e.lines){
      if(center&&l.center!==center)continue
      const a=map.get(l.code)
      if(a.kind!==4&&a.kind!==5)continue
      for(let cur=a;cur;cur=map.get(cur.parent))cur.value+=(l.debit-l.credit)*natural(cur.kind)
    }
  }
  const roots=[...children('4'),...children('5')]
  const standard={'51':'revenue','40':'cost','41':'operating','48':'otherExpense','52':'otherIncome'}
  const role=a=>a.incomeRole||standard[reportCode(a)]
  const groups=Object.groupBy(roots,a=>role(a)||'other')
  const value=k=>sum(groups[k]||[],a=>a.value)
  const gross=value('revenue')-value('cost')
  const operating=gross-value('operating')
  const net=(map.get('5')?.value||0)-(map.get('4')?.value||0)
  const rows=[]
  function group(account,details=false,depth=0){
    if(!account)return
    const {code,name:label,value}=account
    const parts=children(code)
    const kind=depth?'detail':details?'group':'other'
    // El ER mantiene su formato fijo. T12 parte del mismo resumen y puede
    // recorrer cada rama del catálogo sin volver a sumar sus saldos.
    if(tree){
      const branch=parts.length>0
      const expanded=branch&&(tree.byCode?.get(code)??tree.all??details)
      rows.push({kind,code,label,value,depth,branch,expanded})
      if(expanded)for(const child of parts)group(child,false,depth+1)
      return
    }
    rows.push({kind,code,label,value,partial:!details||role(account)==='operating'})
    if(details)for(const [i,a] of parts.entries())rows.push({kind:'detail',code:a.code,label:a.name,value:a.value,partial:true,last:i===parts.length-1})
  }
  for(const a of groups.revenue||[])group(a,true)
  for(const a of groups.cost||[])group(a,true)
  rows.push(incomeResult('bruta',gross))
  for(const a of groups.operating||[])group(a,true)
  rows.push(incomeResult('de operación',operating))
  for(const k of ['otherExpense','otherIncome','other'])for(const a of groups[k]||[])group(a)
  rows.push(incomeResult('antes de reservas e impuestos',net))
  return {first,gross,operating,net,rows,excluded}
}
export function incomeStatement(d,m,center='',monthly=false){
  const er=incomeBeforeTax(d,m,center,monthly)
  const {rows,net}=er
  rows.push({kind:'pending',label:'Reserva legal',value:null,partial:true})
  rows.push(incomeResult('antes de impuesto',net))
  rows.push({kind:'pending',label:'ISR',value:null,partial:true})
  rows.push(incomeResult(d.range?'del período':monthly?'del mes':'del ejercicio',net,'grand'))
  return er
}

// Cada columna usa la misma definición del ER que el consolidado, incluso
// en los rangos de varios ejercicios. Las líneas sin asignar pertenecen a "_".
export function incomeByCenter(d,m,monthly=false){
  const total=incomeStatement(d,m,'',monthly)
  const keys=Object.keys(d.centers).sort((a,b)=>a==='_'?1:b==='_'?-1:a.localeCompare(b,'es',{numeric:true}))
  const columns=keys.map(code=>({code,label:code==='_'?'Sin centro':code+' · '+d.centers[code]}))
  const reports=keys.map(code=>incomeStatement(d,m,code,monthly))
  const rows=total.rows.map((row,i)=>({...row,values:reports.map(r=>r.rows[i].value)}))
  return {...total,columns,rows}
}

// El mes de corte cuenta como el último de los doce. No se simulan meses
// previos al inicio de los libros de la empresa.
export function twelveMonths(docs,m){
  const last=docs.at(-1)
  const start=m===12?period(last.year,1):period(last.year-1,m+1)
  const first=docs.find(d=>d.periods.some(p=>p.active))
  if(!first)throw Error('No hay meses disponibles en estos libros.')
  const available=period(first.year,first.periods.find(p=>p.active).month)
  return selectDates(docs,(start<available?available:start)+'-01',lastDay(last.year,m))
}

function monthColumns({from,to}){
  const columns=[]
  let y=+from.slice(0,4),m=+from.slice(5,7)
  while(period(y,m)<=to.slice(0,7)){
    const key=period(y,m),start=key+'-01',end=lastDay(y,m)
    const range={from:from>start?from:start,to:to<end?to:end}
    columns.push({...range,label:months[m-1].slice(0,3)+' '+y})
    if(++m===13){m=1;y++}
  }
  return columns
}

// Usar el catálogo del rango completo mantiene alineadas las cuentas
// que aparecen en un solo ejercicio. Cada mes incluye solo sus partidas.
export function t12Model(d,center='',tree={}){
  const byMonth=new Map()
  for(const e of d.entries){
    const key=e.date.slice(0,7)
    if(!byMonth.has(key))byMonth.set(key,[])
    byMonth.get(key).push(e)
  }
  const total=incomeBeforeTax(d,null,center,false,tree)
  const rows=total.rows.map(r=>({...r,values:[]}))
  const columns=monthColumns(d.range)
  for(const range of columns){
    const key=range.from.slice(0,7)
    const month=incomeBeforeTax({...d,range,entries:byMonth.get(key)||[]},+key.slice(5),center,true,tree)
    rows.forEach((r,i)=>r.values.push(month.rows[i].value))
  }
  rows.at(-1).kind='grand'
  return {columns,rows,excluded:total.excluded}
}

export function generalLedger(b,depth=3,zeros=true){
  const rows=b.accounts.filter(a=>!a.leaf&&a.level<=depth&&(zeros||a.opening||a.debit||a.credit||a.balance||a.bridge))
  const roots=b.accounts.filter(a=>!a.parent)
  return {rows,debit:sum(roots,a=>a.debit),credit:sum(roots,a=>a.credit)}
}

export function dailyJournal(b){
  const groups=new Map()
  for(const {e,line,account} of b.journal){
    const key=e.date.slice(0,4)+'/'+e.id
    if(!groups.has(key))groups.set(key,{e,lines:[],debit:0,credit:0})
    const group=groups.get(key)
    group.lines.push({line,account})
    group.debit+=line.debit
    group.credit+=line.credit
  }
  return {groups:[...groups.values()],debit:b.debit,credit:b.credit}
}

// Los renglones de presentación sin cuenta asociada nunca generan saldos ni asientos.
const bgLabels={
 '110101':'Efectivo en caja','110102':'Efectivo en bancos e instituciones financieras',
 '1106':'Gastos pagados por anticipado','1201':'Propiedades, planta y equipo',
 '1203':'Depreciación acumulada de propiedades, planta y equipo','2107':'Dividendos por pagar',
 '31':'Capital social, reservas y utilidades','310401':'Pérdidas del ejercicio'
}
const optionalLines={
 '12':[['1205','Propiedades de inversión'],['1206','Bienes intangibles'],['1207','Inversiones financieras a largo plazo'],['1208','Documentos y cuentas por cobrar a largo plazo'],['1209','Activo por impuesto diferido'],['1210','Depósitos en garantía'],['1211','Gastos pagados por anticipado a largo plazo']],
 '21':[['2110','Impuesto sobre la renta diferido']],
 '22':[['2201','Préstamos bancarios a largo plazo'],['2202','Préstamos no bancarios a largo plazo'],['2203','Ingresos anticipados'],['2204','Provisión para obligaciones laborales'],['2205','Otros pasivos no corrientes'],['2206','Cuentas y documentos por pagar a largo plazo']],
 '31':[['3105','Superávit por revaluación'],['3106','Ajustes por conversión'],['3107','Ganancia de capital'],['3108','Pérdidas de capital']]
}
const tidy=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim()
function balanceTotals(map){
  const balance=c=>map[c]?.balance||0
  const result=balance('5')-balance('4')
  const assets=balance('1'),liabilities=balance('2'),equity=balance('3')+result
  const total=liabilities+equity
  return {assets,liabilities,result,equity,total,gap:assets-total}
}

// El balance es una foto. Cada columna conserva la apertura de su mes y
// solo la última fecha del intervalo puede recortar su saldo final.
export function balanceT12(d,center='',tree={},zeros=false){
  const columns=monthColumns(d.range)
  const cuts=columns.map(({from,to})=>book(selectDates(d.docs,from,to),+to.slice(5,7),center))
  const first=cuts[0]
  const opening=Object.fromEntries(first.accounts.map(a=>[a.code,{balance:a.opening}]))
  const snapshots=[opening,...cuts.map(b=>b.map)]
  const totals=snapshots.map(balanceTotals)
  const rows=[],children=new Map()
  for(const a of d.accounts){
    if(!children.has(a.parent))children.set(a.parent,[])
    children.get(a.parent).push(a)
  }
  const make=(row,values)=>({...row,opening:values[0],values:values.slice(1),value:values.at(-1)-values[0]})
  function branch(a,depth,label=a.name){
    const parts=(children.get(a.code)||[]).flatMap(child=>branch(child,depth+1))
    const values=snapshots.map(map=>map[a.code]?.balance||0)
    if(depth&&!zeros&&!parts.length&&!values.some(Boolean))return []
    const expanded=!!parts.length&&(tree.byCode?.get(a.code)??tree.all??(depth<2))
    const top=make({code:a.code,label,depth,kind:depth===0?'root':depth===1?'group':'detail',branch:!!parts.length,expanded},values)
    return expanded?[top,...parts]:[top]
  }
  const concept=(key,label,kind='subtotal')=>make({label,kind},totals.map(t=>t[key]))
  for(const [code,label] of [['1','Total activo'],['2','Total pasivo'],['3','Patrimonio registrado']]){
    const root=d.accounts.find(a=>a.code===code)
    if(root)rows.push(...branch(root,0,label))
  }
  rows.push(concept('result','Resultado pendiente de cierre','other'),
    concept('equity','Total patrimonio'),concept('total','Total pasivo y patrimonio','grand'),
    concept('gap','Diferencia de balance','check'))
  return {columns,rows,totals:totals.slice(1),opening:totals[0]}
}

export function balanceSheet(b,template=false,zeros=true){
  const {assets,liabilities,result,equity,total,gap}=balanceTotals(b.map)
  const children=c=>b.accounts.filter(a=>a.parent===c)
  function row(a,kind){
    return {kind,label:(template&&bgLabels[reportCode(a)])||a.name,code:a.code,value:a.balance}
  }
  function sections(root){
    const blocks=[]
    const parents=children(root)
    if(template&&zeros&&root==='2'&&!parents.some(a=>reportCode(a)==='22'))parents.push({code:'22',name:'Pasivo no corriente',balance:0,empty:true})
    parents.sort((a,b)=>a.code.localeCompare(b.code))
    for(const p of parents){
      if(!zeros&&!p.balance&&!children(p.code).some(a=>a.balance))continue
      const first=row(p,'group')
      if(p.empty)delete first.code
      const rows=[first]
      const actual=children(p.code)
      const items=actual.map(a=>({key:a.code,a}))
      if(template&&zeros){
        for(const [key,label] of optionalLines[reportCode(p)]||[]){
          if(!actual.some(a=>tidy(a.name)===tidy(label)))items.push({key,label})
        }
        items.sort((x,y)=>x.key.localeCompare(y.key))
      }
      for(const {a,label} of items){
        if(!a){rows.push({kind:'detail',label,value:0});continue}
        const parts=template&&['1101','1102','1201','3103','3104'].includes(reportCode(a))?children(a.code):[]
        if(!zeros&&!a.balance&&!parts.some(r=>r.balance))continue
        rows.push(row(a,'detail'))
        for(const sub of parts){
          if(!sub.balance&&(!zeros||reportCode(a)==='1102'&&reportCode(sub)!=='110201'))continue
          rows.push(row(sub,'part'))
        }
      }
      blocks.push(rows)
    }
    return blocks
  }
  const title=label=>({kind:'sectionTitle',label,value:null})
  const subtotal=(label,value)=>({kind:'subtotal',label,value})
  const left=[title('Activo'),...sections('1').flat()]
  const right=[title('Pasivo'),...sections('2').flat(),subtotal('Total pasivo',liabilities),
    title('Patrimonio'),...sections('3').flat()]
  if(result)right.push({kind:'openResult',label:'Resultado pendiente de cierre',value:result})
  right.push(subtotal('Total patrimonio',equity))
  const pad=n=>Array.from({length:n},()=>({kind:'space',label:'',value:null}))
  const assetTotal={kind:'grand',label:'Total activo',value:assets}
  const otherTotal={kind:'grand',label:'Total pasivo y patrimonio',value:total}
  const vertical=[...left,assetTotal,...right,otherTotal]
  const height=Math.max(left.length,right.length)
  const split=left.findIndex(r=>r.code&&reportCode(b.map[r.code])==='12')
  left.splice(split<0?left.length:split,0,...pad(height-left.length))
  right.push(...pad(height-right.length))
  left.push(assetTotal);right.push(otherTotal)
  return {assets,liabilities,equity,result,total,gap,vertical,left,right}
}

// Los rangos son inclusivos y usan la fecha de la partida completa, sin conversiones de huso.
export const lastDay=(y,m)=>period(y,m)+'-'+new Date(y,m,0).getDate()
export const displayRange=({from,to})=>'Del '+from.split('-').reverse().join('/')+' al '+to.split('-').reverse().join('/')
export function validateDates(from,to){
  const valid=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
  if(!valid(from)||!valid(to))throw Error('Completá las dos fechas con días válidos.')
  if(from>to)throw Error('La fecha inicial debe ser anterior o igual a la final.')
}
function orderedBooks(docs){
  const sorted=[...docs].sort((a,b)=>a.year-b.year)
  const first=sorted[0]
  if(!first||sorted.some(d=>d.company!==first.company||d.local!==first.local||d.revision!==first.revision))
    throw Error('Los libros cambiaron durante la consulta. Aplicá el rango de nuevo.')
  return sorted
}
export function selectDates(docs,from,to){
  validateDates(from,to)
  const start=from.slice(0,7),end=to.slice(0,7)
  const selected=orderedBooks(docs).filter(d=>d.year>=+from.slice(0,4)&&d.year<=+to.slice(0,4))
  const first=selected[0],last=selected.at(-1)
  if(!first||first.year!==+from.slice(0,4)||last.year!==+to.slice(0,4)||selected.length!==last.year-first.year+1)
    throw Error('El rango incluye un ejercicio que no está disponible.')
  const issues=[],entries=[],accounts=new Map()
  const types={},centers={}
  for(const d of selected){
    for(const p of d.periods){
      const key=period(d.year,p.month)
      if(key>=start&&key<=end&&!p.active)throw Error('El mes '+key+' no está disponible en estos libros.')
    }
    for(const a of d.accounts)accounts.set(a.code,a)
    Object.assign(types,d.types);Object.assign(centers,d.centers)
    entries.push(...d.entries.filter(e=>e.date>=from&&e.date<=to))
    if(!d.local)for(const issue of d.issues){
      const ym=period(d.year,issue.month)
      if(ym>start&&ym<=end)issues.push({...issue,date:ym+'-01'})
    }
  }
  const before=first.entries.filter(e=>e.date>=start+'-01'&&e.date<from)
  return {...last,range:{from,to},docs:selected,entries,before,issues,centers,types,
    accounts:[...accounts.values()].sort((a,b)=>a.code.localeCompare(b.code)),
    rangeOpening:first.openings[+from.slice(5,7)]||{},unresolved:entries.filter(outstanding).length}
}
export function auditByDate(docs,from,to){
  validateDates(from,to)
  return orderedBooks(docs).flatMap(d=>d.audit.map(r=>({...r,year:d.year}))).filter(r=>{
    const day=new Date(r.time)
    const key=period(day.getFullYear(),day.getMonth()+1)+'-'+String(day.getDate()).padStart(2,'0')
    return key>=from&&key<=to
  }).sort((a,b)=>b.time.localeCompare(a.time))
}

// El auxiliar usa los mismos saldos y la misma selección de fechas que los estados.
// En rango y todas se recorre solo el detalle para no duplicar las agrupadoras.
export function auxiliaryBook(b,{scope='single',first,last,includeIdle=false}){
  const start=b.map[first],end=b.map[last]
  if(scope!=='all'&&!start)throw Error('Elegí una cuenta del catálogo.')
  if(scope==='range'&&!end)throw Error('Elegí la cuenta final del catálogo.')
  if(scope==='range'&&first>last)throw Error('La cuenta inicial debe ser menor o igual que la final.')
  const selected=scope==='single'?[start]:b.leaves.filter(a=>{
    if(scope==='range'&&(a.code<first||(a.code>last&&(end.leaf||!a.code.startsWith(last)))))return false
    return a.moves.length>0||scope==='all'&&includeIdle
  }).sort((a,b)=>a.code.localeCompare(b.code))
  const groups=selected.map(a=>{
    let running=a.opening
    const rows=[...a.moves].sort((x,y)=>{
      const dx=x.date||x.e.date,dy=y.date||y.e.date
      return dx.localeCompare(dy)||Number(!!y.change)-Number(!!x.change)||
        (x.e?.type||'').localeCompare(y.e?.type||'')||(x.e?.number||0)-(y.e?.number||0)||
        (x.e?.id||0)-(y.e?.id||0)
    }).map(({e,line,change,date})=>{
      running+=change||natural(a.kind)*(line.debit-line.credit)
      return {e,line,change,date:date||e.date,running}
    })
    return {a,rows}
  })
  return {groups,debit:sum(selected,a=>a.debit),credit:sum(selected,a=>a.credit),
    count:sum(groups,g=>g.rows.filter(r=>r.e).length),hasBridge:groups.some(g=>g.a.bridge!=null)}
}

export function voucherBatch(entries,{type='',first='',last=''}){
  if([first,last].some(v=>v!==''&&!/^\d{1,6}$/.test(v)))throw Error('Usá números de partida de hasta seis dígitos.')
  if(last!==''&&Number(first)>Number(last))throw Error('El número inicial supera al final.')
  return entries.filter(e=>(!type||type===e.type)&&e.number>=Number(first)&&(last===''||e.number<=Number(last)))
    .sort((x,y)=>x.date.slice(0,7).localeCompare(y.date.slice(0,7))||x.type.localeCompare(y.type)||x.number-y.number||x.id-y.id)
}

// GENPART agrega los importes por naturaleza y ascendiente hasta NIVMAY.
// Un rubro solo aporta a los totales una vez, en su nivel de mayor.
export function voucherRows(e,map,half=false,concept=true,majorLevel=3){
  if(!half)return e.lines.map(l=>({code:l.code,name:map[l.code].name,note:l.note,debit:l.debit,credit:l.credit}))
  const groups=new Map(),rows=[]
  for(const l of e.lines){
    const side=l.moveType||(l.credit?2:1)
    let account=map[l.code]
    const path=[account]
    while(account.level>majorLevel&&map[account.parent]){
      account=map[account.parent]
      path.unshift(account)
    }
    for(const [depth,a] of path.entries()){
      const detail=a.code===l.code
      const key=side+'/'+a.code
      if(!detail||concept&&depth>0){
        let r=groups.get(key)
        if(!r){
          r={side,depth,code:a.code,name:a.name,group:true,debit:0,credit:0,partial:0}
          groups.set(key,r);rows.push(r)
        }
        if(!depth){r.debit+=l.debit;r.credit+=l.credit}
        else if(!detail)r.partial+=l.debit+l.credit
      }
      if(detail){
        rows.push({side,depth,code:l.code,center:l.center,name:concept&&l.note?l.note:a.name,
          debit:depth?0:l.debit,credit:depth?0:l.credit,partial:depth?l.debit+l.credit:0})
      }
    }
  }
  return rows.sort((a,b)=>a.side-b.side||a.code.localeCompare(b.code))
}

// Recorrido por la relación de acumulación. Una búsqueda conserva la rama
// completa hasta el rubro, aunque la coincidencia esté en un nivel profundo.
export function catalogTree(b,{query='',kind='',folded=new Set()}={}){
  const key=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const find=key(query.trim())
  const shown=new Set(),children=new Map()
  for(const a of b.accounts){
    const parent=a.parent||''
    if(!children.has(parent))children.set(parent,[])
    children.get(parent).push(a)
    if(kind&&a.kind!==+kind||!key(a.code+' '+a.name).includes(find))continue
    for(let p=a;p&&!shown.has(p.code);p=b.map[p.parent])shown.add(p.code)
  }
  const rows=[]
  function visit(code){
    const list=(children.get(code)||[]).filter(a=>shown.has(a.code))
    for(const a of list.sort((x,y)=>x.code.localeCompare(y.code))){
      const branch=children.has(a.code),open=branch&&(!!find||!folded.has(a.code))
      rows.push({a,branch,open})
      if(open)visit(a.code)
    }
  }
  visit('')
  return rows
}

// El efectivo se determina por la rama del catálogo, incluso tras una
// renumeración. El plan básico usa 1102 para Bancos y otros planes para inversiones.
function flowClass(a,map){
  const trail=[]
  for(let p=a;p;p=map[p.parent])trail.push(p)
  const mapped=trail.find(p=>p.flowRole)
  if(mapped)return mapped.flowRole
  const codes=trail.map(reportCode)
  const has=(...ids)=>ids.some(c=>codes.includes(c))
  const name=tidy(trail.map(p=>p.name).join(' '))
  if(a.kind===1){
    if(has('1101')||/\b(CAJA|BANCOS|EFECTIVO Y EQUIVALENTES)\b/.test(name)&&!has('1103','1105','12')&&!/INVERSION|PLAZO/.test(name))return 'cash'
    if(has('1203')||/(DEPRECIACION|AMORTIZACION) ACUMULADA/.test(name))return 'depreciation'
    if(has('1102','1207')||/DEPOSITOS? A PLAZO|INVERSIONES FINANCIERAS/.test(name))return 'investment'
    if(has('1201','1205','1206')||/PROPIEDAD.*(PLANTA|INVERSION)|ACTIVO FIJO|INTANGIBLE/.test(name))return 'fixed'
    if(has('1104','1212')||/INVENTARIO/.test(name))return 'inventory'
    if(has('1105','1209')||/IMPUESTO|FISCAL/.test(name))return 'taxAsset'
    if(has('1103')||/POR COBRAR/.test(name))return 'receivables'
    if(has('1106','1211')||/PAGADOS POR ANTICIPADO/.test(name))return 'prepaid'
    if(has('11'))return 'otherAssets'
  }
  if(a.kind===2){
    if(has('2101')&&!/PROVEEDOR/.test(name)||has('2102','2201','2202')||/PRESTAMOS?|DEUDA FINANCIERA|ARRENDAMIENTO FINANCIERO/.test(name))return 'debt'
    if(has('2107')||/DIVIDEND/.test(name))return 'dividend'
    if(has('2106','2108','2109','2110')||/IMPUESTO|RETENCION/.test(name))return 'taxLiability'
    if(has('2104','2105','2204')||/PRESTACION|PROVISION/.test(name))return 'accruals'
    if(has('2103')||/PROVEEDOR|POR PAGAR/.test(name))return 'payables'
    if(has('21','2203'))return 'otherLiabilities'
  }
  if(a.kind===3)return /DIVIDEND/.test(name)?'dividend':'equity'
  if(a.kind===4||a.kind===5){
    if(/(VENTA|BAJA|DISPOSICION|ENAJENACION).*(ACTIVOS? FIJOS?|MAQUINARIA|EQUIPOS?|PROPIEDAD.*PLANTA)/.test(name))return 'disposal'
    return 'income'
  }
  return a.kind>5?'order':'unclassified'
}

// Una partida de diario puede resumir varias operaciones independientes.
// Solo separamos las descripciones si cada grupo cuadra por sí mismo.
// Si el concepto se repite, usamos bloques contiguos ya cuadrados.
function flowGroups(lines){
  const byNote=new Map()
  for(const l of lines){
    const note=l.note?.trim()
    if(!byNote.has(note))byNote.set(note,[])
    byNote.get(note).push(l)
  }
  const sets=[...byNote.values()]
  const byDescription=sets.length>1&&sets.every(group=>sum(group,l=>l.n)===0)
  const groups=[]
  for(const set of byDescription?sets:[lines]){
    let partial=[],net=0
    for(const l of set){
      partial.push(l)
      net+=l.n
      if(net===0){groups.push(partial);partial=[]}
    }
    if(partial.length)groups.push(partial)
  }
  return {groups,byDescription}
}

export function cashFlow(d,m,monthly=false){
  // También para un corte mensual se usa la apertura anterior al primer día.
  const first=monthly?m:d.periods.find(p=>p.active).month
  const doc=d.range?d:selectDates([d],period(d.year,first)+'-01',lastDay(d.year,m))
  const b=book(doc,m),er=incomeStatement(doc,m)
  const classes=new Map(b.leaves.map(a=>[a.code,flowClass(a,b.map)]))
  const cash=b.leaves.filter(a=>classes.get(a.code)==='cash')
  const start=sum(cash,a=>a.opening),end=sum(cash,a=>a.balance)
  const bridge=sum(cash,a=>a.bridge||0)
  const buckets=new Map(),review=[]
  function add(key,code,value){
    if(!value)return
    if(!buckets.has(key))buckets.set(key,new Map())
    const group=buckets.get(key)
    group.set(code,(group.get(code)||0)+value)
  }
  let excluded=0,shareholders=false
  for(const e of doc.entries){
    if(isLiquidation(e))continue
    const all=e.lines.filter(l=>l.debit!==l.credit).map(l=>({code:l.code,note:l.note,key:classes.get(l.code),n:l.credit-l.debit}))
    const reasons=[]
    if(difference(e))reasons.push('Partida descuadrada')
    const {groups,byDescription}=flowGroups(all)
    let hasNoncash=false
    for(const lines of groups){
      const liquid=lines.filter(l=>l.key==='cash')
      const sold=lines.some(l=>l.key==='fixed'&&l.n>0)||lines.some(l=>l.key==='disposal')
      const capital=[],working=[]
      for(const l of lines){
        const {key,code,n}=l
        if(['cash','income','order'].includes(key))continue
        if(key==='unclassified'||!key){
          reasons.push('Cuenta sin clasificar '+code)
          continue
        }
        if(key==='disposal'){
          // El cobro por venta incluye el resultado y el valor neto en libros.
          add('gain',code,-n)
          capital.push({...l,key:'fixed'})
        }else if(key==='depreciation'&&sold)capital.push({...l,key:'fixed'})
        else if(['fixed','investment','debt','equity','dividend'].includes(key))capital.push(l)
        else{
          if(key==='payables'&&/ACCIONISTA/.test(tidy(b.map[code].name+' '+(b.map[b.map[code].parent]?.name||''))))shareholders=true
          add(key,code,n)
          working.push(l)
        }
      }
      // El movimiento de la contrapartida solo se expone como inversión o
      // financiación si existe un cobro o pago real en esa misma partida.
      // No se genera flujo por altas a crédito ni por traspasos patrimoniales.
      const available={in:sum(liquid,l=>Math.max(0,-l.n)),out:sum(liquid,l=>Math.max(0,l.n))}
      const candidates=new Map()
      for(const l of capital){
        const group=l.key==='fixed'&&sold?'sale':l.key+(l.n>0?'In':'Out')
        if(!candidates.has(group))candidates.set(group,[])
        candidates.get(group).push(l)
      }
      if(!liquid.length&&capital.length)hasNoncash=true
      if(liquid.length&&capital.length&&(working.length||candidates.size>1||lines.some(l=>l.key==='income'))){
        reasons.push('Partida mixta. Revisá la distribución entre actividades')
      }
      for(const [key,parts] of candidates){
        const n=sum(parts,l=>l.n)
        const side=n>0?'in':'out'
        const applied=Math.sign(n)*Math.min(Math.abs(n),available[side])
        available[side]-=Math.abs(applied)
        if(applied===n&&applied)for(const l of parts)add(key,l.code,l.n)
        else if(applied)add(key,parts[0].code,applied)
        if(n!==applied){
          // Separa la parte no monetaria de las variaciones del circulante.
          // El ajuste viene de la contrapartida, nunca del saldo final de caja.
          add('noncash',parts[0].code,n-applied)
          if(liquid.length)reasons.push('Movimiento parcialmente compensado sin efectivo')
        }
      }
    }
    if(hasNoncash){
      if(all.some(l=>l.key==='cash'))reasons.push(byDescription
        ?'Se separaron las operaciones que cuadran por descripción. Revisá las contrapartidas sin efectivo'
        :'Se separaron bloques de líneas que cuadran. Revisá las contrapartidas sin efectivo')
      else excluded++
    }
    if(reasons.length)review.push({e,reason:[...new Set(reasons)].join(' · ')})
  }
  const rows=[]
  const line=(kind,label,value,extra={})=>rows.push({kind,label,value,...extra})
  function item(key,label){
    const group=buckets.get(key)||new Map()
    const accounts=[...group].filter(([,value])=>value).map(([code,value])=>({code,label:b.map[code].name,value}))
    const value=sum(accounts,a=>a.value)
    if(value||accounts.length&&key!=='noncash')line('item',label,value,{key,accounts})
    return value
  }
  line('section','Actividades de operación',null)
  line('item',er.net<0?'Pérdida del período':'Utilidad del período',er.net,{key:'profit'})
  const adjusted=er.net+item('depreciation','Depreciación y amortización')+
    item('gain','Pérdida (ganancia) por disposición de activos')+
    item('noncash','Ajustes por inversión y financiación sin efectivo')
  line('minor','Resultado ajustado',adjusted)
  line('caption','Cambios en activos y pasivos de operación',null)
  const operating=adjusted+item('receivables','Cuentas y documentos por cobrar')+
    item('inventory','Inventarios y cultivos en proceso')+item('taxAsset','Impuestos por cobrar')+
    item('prepaid','Gastos pagados por anticipado')+item('otherAssets','Otros activos operativos')+
    item('payables','Cuentas por pagar')+item('accruals','Prestaciones, proveedores y provisiones')+
    item('taxLiability','Impuestos y retenciones por pagar')+item('otherLiabilities','Otros pasivos operativos')
  line('subtotal','Flujo neto de operación',operating)
  line('section','Actividades de inversión',null)
  const investing=item('fixedOut','Adquisición de activos de largo plazo')+
    item('sale','Cobros por venta de activos')+item('fixedIn','Recuperación de activos de largo plazo')+
    item('investmentOut','Depósitos a plazo y otras inversiones')+item('investmentIn','Vencimientos y cobros de inversiones')
  line('subtotal','Flujo neto de inversión',investing)
  line('section','Actividades de financiación',null)
  const financing=item('debtIn','Préstamos y otros fondos recibidos')+
    item('debtOut','Pagos de capital de préstamos')+item('equityIn','Aportes de capital')+
    item('equityOut','Distribuciones y retiros de capital')+item('dividendOut','Dividendos pagados')+
    item('dividendIn','Reintegros de dividendos')
  line('subtotal','Flujo neto de financiación',financing)
  const change=operating+investing+financing,calculated=start+change,gap=end-calculated
  const components=key=>cash.filter(a=>a[key]).map(a=>({code:a.code,label:a.name,value:a[key]}))
  line('section','Conciliación del efectivo y equivalentes',null)
  line('minor','Aumento (disminución) neto de efectivo',change)
  line('item','Efectivo y equivalentes al inicio',start,{accounts:components('opening')})
  line('grand','Efectivo y equivalentes al final',calculated)
  line('item','Efectivo al cierre según balance general',end,{accounts:components('balance')})
  line('check','Diferencia por conciliar',gap)
  return {range:doc.range,profit:er.net,operating,investing,financing,change,start,end,calculated,gap,bridge,
    rows,review,excluded,shareholders,cashCodes:cash.map(a=>a.code)}
}
