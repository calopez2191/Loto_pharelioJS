import {icon as ic} from './iconos.mjs'
import {seriesPrefix,auxiliaryBook,voucherRows,period,lastDay,pad,displayRange,natural,dailyJournal,generalLedger,incomeStatement,incomeByCenter,t12Model,balanceT12,cashFlow,balanceSheet,trialModel,annualPlan,totals,months,ref,outstanding,difference} from '../domain/modelo.mjs'
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const nameField=(name,value='')=>`<label>Usuario<input name="${name}" required maxlength="36" autocomplete="username" spellcheck="false" value="${esc(value)}" ${value?'readonly':''}></label>`
const password=(text='',optional=false)=>`<label>${text||'Contraseña'}<input type="password" name="password" ${optional?'':'required'} autocomplete="new-password" minlength="15" maxlength="128" placeholder="Mínimo 15 caracteres"></label>
<label>Confirmar contraseña<input type="password" name="confirm" ${optional?'':'required'} maxlength="128" autocomplete="new-password"></label>`
const mainLinks=[
  ['home','Resumen','grid'],['entries','Partidas','files'],
  ['accounts','Catálogo de cuentas','folder'],['bank','Conciliación bancaria','building']
]
const reportLinks=[
  ['journal','Libro diario','book'],['ledger','Libro mayor','ledger'],
  ['auxiliary','Libro auxiliar','layers'],['trial','Balance de comprobación','balance'],
  ['reports','Estados financieros','chart'],['t12','T12','calendar']
]
const adminLinks=[
  ['renumber','Cambiar número de cuenta','edit'],['checks','Conciliación','check'],
  ['periods','Cierre de libros','calendar'],['audit','Bitácora','history'],
  ['admin','Empresas y usuarios','building']
]
export const titles=Object.fromEntries([...mainLinks,...reportLinks,...adminLinks].map(([key,title])=>[key,title]))
export const isReportPage=page=>reportLinks.some(([key])=>key===page)

export function navigation(page,master,hasFox,reportsOpen){
  const link=([key,label,icon])=>`<button type="button" data-act="go" data-page="${key}" class="nav${page===key?' active':''}"${page===key?' aria-current="page"':''}>${ic(icon,18)}<span>${label}</span></button>`
  const allowed=([key])=>(key!=='checks'||hasFox)&&(key!=='renumber'||master)
  return `<nav aria-label="Menú principal">
    <div class="group">Principal</div>
    ${mainLinks.map(link).join('')}
    <button type="button" class="nav reportToggle${isReportPage(page)?' inReports':''}" id="reportToggle" data-act="toggleReports" aria-controls="reportLinks" aria-expanded="${reportsOpen}">
      ${ic('report',18)}<span>Reportes</span>${ic('chev',17)}
    </button>
    <div id="reportLinks" role="group" aria-labelledby="reportToggle"${reportsOpen?'':' hidden'}>
      ${reportLinks.map(link).join('')}
    </div>
    <div class="group">Administración</div>
    ${adminLinks.filter(allowed).map(link).join('')}
  </nav>`
}

const roles={master:'Maestro',editor:'Registro',reader:'Consulta'}
export function adminPage(profile,co,{btn,table}){
  return `<section class="card"><div class="cardtop padded"><h2>${esc(profile.name)} · ${roles[co.role]}</h2>${btn('password','Cambiar contraseña','lock')}</div></section>
  <section class="card"><div class="cardtop padded"><h2>Empresas</h2>${profile.master?btn('companyNew','Nueva empresa','plus','primary'):''}</div>
  ${table(['Empresa','Acceso','Origen',''],profile.companies.map(c=>`<tr><td>${esc(c.name)}</td><td>${roles[c.role]}</td><td>${c.fox?'Importación de FoxPro':'Libros locales'}</td><td class="num">${c.id===co.id?'<span class="pos">Actual</span>':btn('pickCo','Abrir','arrow','small','data-val="'+c.id+'"')}</td></tr>`).join(''))}</section>
  ${profile.master?`<section class="card"><div class="cardtop padded"><h2>Usuarios y permisos</h2>${btn('userNew','Nuevo usuario','plus')}</div>
  ${table(['Usuario','Acceso por empresa','Estado',''],profile.users.map(u=>`<tr><td>${esc(u.name)}</td><td class="memo">${u.name==='maestro'?'Todas las empresas · Acceso total':u.access.map(c=>esc(c.name)+' · '+roles[c.role]).join('<br>')}</td><td>${u.enabled?'Activo':'Inactivo'}</td><td class="num">${u.name==='maestro'?'Maestro':btn('permissions','Editar','','small','data-val="'+esc(u.name)+'"')}</td></tr>`).join(''))}</section>
  <section class="card"><div class="padded"><h2>Actividad de acceso</h2></div>${table(['Fecha','Usuario','Actividad'],profile.log.map(r=>`<tr><td>${new Date(r.time).toLocaleString('es-SV')}</td><td>${esc(r.actor)}</td><td>${esc(r.activity)}</td></tr>`).join(''))}</section>`:''}`
}
export function adminDialog(act,arg,profile,year,{dialog,footer}){
  const u=profile.users?.find(r=>r.name===arg)
  const body=(title,action,html,label)=>dialog(title,`<form data-manage="${action}"><div class="formbody">${html}</div>${footer(label)}</form>`)
  if(act==='companyNew')return body('Nueva empresa','company',`<p>Se crearán libros independientes y un catálogo básico en USD, sin movimientos ni saldos.</p><label>Nombre de empresa<input required name="title" maxlength="65"></label><label>Primer ejercicio<input name="year" type="number" required min="1900" max="2199" value="${year}"></label>`,'Crear empresa')
  if(act==='password')return body('Cambiar contraseña','password',`<label>Contraseña actual<input type="password" name="current" required autocomplete="current-password"></label>${password('Nueva contraseña')}<p>Al guardarla, iniciá sesión de nuevo.</p>`,'Guardar contraseña')
  body(u?'Editar permisos':'Nuevo usuario',u?'permissions':'createUser',`${nameField('user',u?.name)}
   ${u?`<label class="tickbox"><input name="enabled" type="checkbox" ${u.enabled?'checked':''}>Usuario activo</label>`:''}
   ${profile.cloud?(u?'':'<label>Correo de Supabase Auth<input name="email" type="email" required></label><label>ID del usuario de Supabase<input name="uid" required></label>'):password(u?'Nueva contraseña (opcional)':'Contraseña',!!u)}
   <b>Acceso por empresa</b>${profile.companies.map(c=>{
    const current=u?.access.find(a=>a.id===c.id)?.role
    return `<label>${esc(c.name)}<select name="grant-${c.id}"><option value="">Sin acceso</option><option value="reader" ${current==='reader'?'selected':''}>Consulta</option><option value="editor" ${current==='editor'?'selected':''}>Consulta y registro</option></select></label>`
   }).join('')}<p>Solo el maestro administra empresas, cierres y partidas con diferencia.</p>`,u?'Guardar permisos':'Crear usuario')
}
export const trialPrefs={depth:'all',zeros:false,delta:false,monthly:false,stamp:true}
const fmt=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
function amount(n){return n<0?'('+fmt.format(-n/100)+')':fmt.format(n/100)}
const num=n=>`<td class="num" data-cents="${n}">${amount(n)}</td>`
const check=(k,label)=>`<label class="tickbox"><input type="checkbox" data-trial="${k}" ${trialPrefs[k]?'checked':''}>${label}</label>`
export function trialReport(b,data,m,center,mode,{ccFilter}){
  const {depth,zeros,delta,monthly,stamp}=trialPrefs
  const t=trialModel(b,depth,zeros,monthly)
  const end=new Date(data.year,m,0)
  const date=end.getDate()+' de '+months[m-1].toLowerCase()+' de '+data.year
  const current=new Date()
  const showDelta=monthly||delta
  const bridge=b.hasBridge&&!monthly
  const columns=(monthly?5:delta?7:6)+Number(bridge)
  const unit=data.range?'del período':'del mes'
  const max=Math.max(...b.accounts.map(a=>a.level))
  const gap=t.debtor-t.creditor
  return `<section class="card trial">
    <div class="filters trialOptions">${ccFilter()}<select id="depth" aria-label="Nivel de cuenta"><option value="all">Todos los niveles</option>
    ${Array.from({length:max-1},(_,i)=>`<option value="${i+1}" ${depth===String(i+1)?'selected':''}>Hasta nivel ${i+1}</option>`).join('')}
    <option value="detail" ${depth==='detail'?'selected':''}>Solo detalle</option></select>
    ${check('monthly',data.range?'Solo movimientos':'Mensual')}${!monthly?check('delta','Saldo '+unit):''}${check('zeros','Incluir ceros')}${check('stamp','Fecha y hora')}</div>
    <div class="printArea"><table class="compact"><thead>
    <tr class="paperHead"><th colspan="${columns}">
     <div class="stamp">${stamp?current.toLocaleDateString('es-SV')+'<br>'+current.toLocaleTimeString('es-SV'):''}</div>
     <strong>${esc(data.company)}</strong>
     <h2>Balance de comprobación${monthly?(data.range?' · Movimientos':' mensual'):''}</h2>
     <span>${data.range?displayRange(data.range):monthly?months[m-1]+' de '+data.year:'Al '+date} · Valores en dólares</span>
     <small>${esc(mode)} · ${center?esc(data.centers[center]):'Todos los centros'} · ${depth==='detail'?'Solo detalle':depth==='all'?'Todos los niveles':'Hasta nivel '+depth}</small>
    </th></tr>
    <tr class="colheads"><th>Cuenta</th><th>Nombre de la cuenta</th>${monthly?'':'<th class="num">Saldo<br>inicial</th>'}${bridge?bridgeHeader:''}<th class="num">Cargos<br>${unit}</th><th class="num">Abonos<br>${unit}</th>${showDelta?`<th class="num">Saldo<br>${unit}</th>`:''}${monthly?'':'<th class="num">Saldo<br>actual</th>'}</tr></thead>
    <tbody>${t.rows.map(a=>`<tr class="${a.leaf?'leaf':'branch'} lv${a.level}" data-act="ledger" data-code="${a.code}">
      <td>${accountButton(a,a.code)}</td>
      <td class="accName" style="--indent:${depth==='detail'?0:Math.min(7,a.level-1)}">${accountButton(a,a.name)}</td>
      ${monthly?'':num(a.opening)}${bridge?num(a.bridge||0):''}${num(a.debit)}${num(a.credit)}${showDelta?num(a.delta):''}${monthly?'':num(a.balance)}</tr>`).join('')||`<tr><td colspan="${columns}" class="empty">Sin movimientos ni saldos.</td></tr>`}</tbody>
    <tfoot><tr class="paperSum"><td colspan="${monthly?2:bridge?4:3}">Totales</td>${num(t.debit)}${num(t.credit)}<td colspan="${monthly?1:delta?2:1}"></td></tr>
    <tr><td colspan="${columns}"><div class="paperEnd"><span>Saldo deudor <b>${amount(t.debtor)}</b></span><span>Saldo acreedor <b>${amount(t.creditor)}</b></span><span class="${gap?'neg':''}">Diferencia <b>${amount(gap)}</b></span></div></td></tr></tfoot>
    </table>${bridge?bridgeNote:''}</div><div class="summary">${t.rows.length} cuentas visibles · Los totales se calculan una sola vez, sin duplicar subcuentas. ${center?'Un centro puede quedar descuadrado si la contrapartida se registró en otro.':''}</div></section>`
}
export function closurePage(d,canClose,{table,tag,val,btn,detailLink}){
  const pending=d.entries.filter(outstanding)
  const current=pending.map(e=>`<li>${months[e.month-1]} · ${detailLink(e)} · Diferencia ${amount(difference(e))}</li>`).join('')
  const list=d.periods.filter(o=>o.active).reverse().map(o=>{
    const t=totals(d,o.month)
    return `<tr><td><button class="link" data-act="month" data-val="${o.month}">${months[o.month-1]} ${d.year}</button></td><td>${tag(o.closed)}${t.pending?' · '+t.pending+' pendientes':''}</td><td class="num">${t.count}</td>${val(t.debit)}${val(t.credit)}
    <td class="num">${canClose&&!d.annual?btn(o.closed?'reopen':'close',o.closed?'Reabrir':'Cerrar mes',o.closed?'open':'lock','small','data-val="'+o.month+'"'):'—'}</td></tr>`
  }).join('')
  return `<section class="card periodPanel"><div class="padded cardtop"><h2>Ejercicio ${d.year} · ${d.local?(d.annual?'Cerrado':'Abierto'):'FoxPro'}</h2>
    <div class="toolbar">${canClose&&d.year===d.years.at(-1)?btn('nextYear','Crear '+(d.year+1),'plus'):''}${canClose?btn(d.annual?'undoAnnual':'annual',d.annual?'Reabrir ejercicio':'Revisar cierre anual','calendar','primary'):''}</div></div>
    <div class="summary">${d.local?'Los cierres de Loto Pharelio protegen los libros y los saldos anteriores. Reabrí los meses bloqueados antes de modificar sus partidas.':'Las marcas de cierre son las de la importación. Para gestionar cierres, cambiá a los libros locales.'}</div>
    ${current?`<div class="warningBox"><b>Partidas por cuadrar</b><ul>${current}</ul></div>`:''}
    ${table(['Período','Estado','#Partidas','#Cargos','#Abonos','#Acción'],list)}</section>`
}
export function annualDialog(action,d,{dialog,field,footer,table,val}){
  const yr=d.year,next=action==='nextYear',undo=action==='undoAnnual'
  const {net,lines}=annualPlan(d)
  const choices=d.accounts.filter(a=>a.leaf&&a.kind===3)
  const explanation=next?'Se abrirán doce meses sin movimientos y se arrastrarán los saldos de las cuentas de este ejercicio.':undo?'Se recuperará el estado anterior de cada mes. Si Loto Pharelio generó una partida de cierre, se registrará una partida inversa.':lines.length?'Se cancelarán los saldos de ingresos y gastos por centro. El cierre bloqueará los meses del ejercicio y actualizará las aperturas posteriores.':'Las cuentas de resultado ya están en cero. Se bloquearán los meses sin duplicar la partida de cierre.'
  const label=next?'Crear ejercicio '+(yr+1):undo?'Reabrir '+yr:'Cerrar '+yr
  const suggested=net>=0?'310302':'310401'
  const preview=!undo&&!next&&lines.length?`<div class="annualPreview"><b>Resultado a trasladar · $${amount(net)}</b>
  ${net?field('Cuenta de patrimonio',`<select name="target" required><option value="">Elegí una cuenta</option>${choices.map(a=>`<option value="${a.code}" ${(a.reportCode??a.code)===suggested?'selected':''}>${a.code} · ${esc(a.name)}</option>`).join('')}</select>`):''}
  ${net?`<small>Contrapartida sin centro · ${net>0?'Abono':'Cargo'} por $${amount(Math.abs(net))}</small>`:''}
  <details><summary>Ver ${lines.length} líneas de liquidación</summary>
  ${table(['Cuenta','Centro','#Debe','#Haber'],lines.map(l=>`<tr><td>${l.code}</td><td>${esc(d.centers[l.center])}</td>${val(l.debit)}${val(l.credit)}</tr>`).join(''))}</details></div>`:''
  dialog(label,`<form data-action="${action}" data-month="12"><div class="formbody"><p>${explanation}</p>${preview}
  ${next?'':field('Motivo','<input name="reason" maxlength="150" required>')}
  <label class="tickbox"><input type="checkbox" required>Confirmo la operación para ${esc(d.company)}.</label></div>${footer(label)}</form>`)
}

// Impresión y exportación comparten las mismas filas y el mismo corte.
export const reportPrefs={t12View:'income',balanceZeros:false,flowDetail:false,layout:'vertical',incomeView:'consolidated',monthly:false,zeros:true,ledger:'general',depth:3,ledgerZeros:true}
const cutDate=(d,m)=>d.range?shortDate(d.range.to):new Date(d.year,m,0).getDate()+' de '+months[m-1].toLowerCase()+' de '+d.year
const shortDate=s=>s.split('-').reverse().join('/')
const bridgeHeader='<th class="num">Dif. de<br>apertura</th>'
const bridgeNote='<p class="rangeNote">Diferencias de apertura registradas en FoxPro dentro del período. Se muestran aparte de los cargos y abonos.</p>'
const intervalTitle=(title,d,m)=>title+(d.range?' '+displayRange(d.range).toLowerCase():' al '+cutDate(d,m))
const denomination='Expresado en dólares de los Estados Unidos de América'
const choices=(key,active,options)=>`<div class="seg">${options.map(([id,label])=>`<button class="btn ${active===id?'on':''}" type="button" data-act="reportPref" data-key="${key}" data-val="${id}" aria-pressed="${active===id}">${label}</button>`).join('')}</div>`
const reportTick=(key,label)=>`<label class="tickbox"><input type="checkbox" data-option="${key}" ${reportPrefs[key]?'checked':''}>${label}</label>`
function companyHeader(ctx,title,cols,note='',stamp=false){
  return `<thead><tr class="paperHead"><th colspan="${cols}">
    ${stamp?`<div class="stamp">${new Date().toLocaleDateString('es-SV')}</div>`:''}
    <strong>${esc(ctx.company)}</strong><h2>${esc(title)}</h2>
    <span>(${denomination})</span><small>${esc([ctx.mode,ctx.center?ctx.d.centers[ctx.center]:'',note].filter(Boolean).join(' · '))}</small>
  </th></tr>`
}
function paper(filters,content,foot='',style=''){
  return `<section class="card trial bookReport ${style}">
    <div class="filters trialOptions">${filters}</div><div class="printArea">${content}</div>
    ${foot?`<div class="summary">${foot}</div>`:''}</section>`
}
function fig(n,currency=false,klass='',account=null){
  if(n==null)return `<td class="num ${klass}"></td>`
  return `<td class="num ${klass}" ${account?.code?`data-act="ledger" data-code="${esc(account.code)}" title="Ver auxiliar de ${esc(account.code)}"`:''} data-cents="${n}">${currency?`<span class="cash"><span>$</span><span>${n?amount(n):'–'}</span></span>`:amount(n)}</td>`
}
const accountButton=(a,text)=>a.code?`<button type="button" class="accountAccess" title="Ver auxiliar de ${esc(a.code)}" data-act="ledger" data-code="${esc(a.code)}">${esc(text)}</button>`:esc(text)
const incomeLabels={
  '51':'Ingresos por actividades ordinarias','5101':'Ingresos por ventas de servicios','5102':'Ingresos por actividades inmobiliarias','5103':'Actividades comerciales',
  '40':'Costos por actividades ordinarias','4001':'Costo de ventas por servicios','4002':'Costo de ventas por actividades inmobiliarias','4003':'Costo de ventas por actividades comerciales',
  '41':'Gastos de operación','4101':'Gastos de administración','48':'Gastos no operacionales','52':'Ingresos por actividades no operacionales'
}
function incomeLabel(ctx,r){
  return (ctx.template&&incomeLabels[ctx.b.map[r.code]?.reportCode??r.code])||r.label
}
function monthlyStatement(ctx){
  const {d,center,mode}=ctx
  const subtitle=[displayRange(d.range),'USD',center?d.centers[center]:'Todos los centros',mode].join(' · ')
  if(ctx.t12View==='balance'){
    const bg=balanceT12(d,center,ctx.t12Tree,reportPrefs.balanceZeros)
    const mismatch=bg.totals.filter(t=>t.gap).length
    return {...bg,balance:true,title:'T12 · Balance general por mes',subtitle,
      note:'Saldos al cierre de cada mes. Variación = saldo final menos saldo inicial del período.'+
        (mismatch?(center?' El centro puede tener contrapartidas en otros centros.':' Revisá '+mismatch+' corte(s) con diferencia.'):'')}
  }
  const {columns,rows,excluded}=t12Model(d,center,ctx.t12Tree)
  return {
    columns,excluded,rows:rows.map(r=>({...r,label:incomeLabel(ctx,r)})),
    title:'T12 · Estado de resultados por mes',
    subtitle
  }
}
export function t12Rows(ctx){
  const {columns,rows,title,subtitle,excluded,balance,note}=monthlyStatement(ctx)
  return [[ctx.company],[title],[subtitle],[],[balance?note:excluded?'Se excluyen los cierres y las reaperturas de resultados.':''],
    ['Código','Concepto',...columns.map(c=>c.label),balance?'Variación':'Total'],
    ...rows.map(r=>[r.code||'',r.label,...r.values,r.value])]
}
export function t12Report(ctx,automatic=false){
  const {columns,rows,title,subtitle,excluded,balance,note}=monthlyStatement(ctx)
  const notes=balance?[note]:[]
  if(automatic&&columns.length<12)notes.push('Se muestran los meses disponibles desde el inicio de los libros.')
  if(excluded)notes.push('Se excluyen los cierres y las reaperturas de resultados.')
  const link=(r,text,col)=>{
    if(!r.code)return text
    const dates=col?` data-from="${col.from}" data-to="${col.to}"`:''
    const label='Ver auxiliar de '+r.code+' · '+(col?displayRange(col):'Todo el período')
    return `<button type="button" data-act="ledger" data-code="${esc(r.code)}"${dates} title="${esc(label)}">${text}</button>`
  }
  function concept(r){
    if(!r.code)return esc(r.label)
    const action=(r.expanded?'Contraer ':'Expandir ')+r.code+' · '+r.label
    const toggle=r.branch?`<button type="button" class="t12Toggle" data-act="t12Toggle" data-code="${esc(r.code)}" aria-expanded="${r.expanded}" aria-label="${esc(action)}" title="${esc(action)}">${ic(r.expanded?'chev':'right',15)}</button>`:''
    const name=`<span>${esc(r.code)}</span>${esc(r.label)}`
    return `<div class="t12Account${r.branch?' branch':''}" style="--depth:${r.depth}">${toggle}${link(r,name)}</div>`
  }
  const cell=(r,n,col)=>`<td class="num${n<0?' neg':''}" data-cents="${n}">${link(r,n?amount(n):'–',col)}</td>`
  const header=`<div class="t12Header"><strong>${esc(ctx.company)}</strong><h2>${title}</h2><div>${esc(subtitle)}</div></div>`
  function table(cols,offset=0,style=''){
    const head=cols.map(c=>`<th scope="col" class="num" title="${displayRange(c)}">${esc(c.label.slice(0,3))} <small>${esc(c.label.slice(4))}</small></th>`).join('')
    const body=rows.map(r=>{
      return `<tr class="t12-${r.kind}"><th scope="row">${concept(r)}</th>${cols.map((c,i)=>cell(r,r.values[offset+i],c)).join('')}${cell(r,r.value)}</tr>`
    }).join('')
    return `<table class="monthlyTable ${style}" aria-label="${title}">
      ${offset?`<caption>${header}</caption>`:''}<thead><tr><th scope="col">Cuenta y concepto</th>${head}<th class="num" scope="col">${balance?'Variación':columns.length>12?'Total período':'Total'}</th></tr></thead>
      <tbody>${body}</tbody></table>`
  }
  // Los rangos largos continúan en otra hoja con el mismo total general.
  const print=[]
  if(columns.length>12)for(let i=0;i<columns.length;i+=12)print.push(table(columns.slice(i,i+12),i,'t12Paper'))
  const views=choices('t12View',balance?'balance':'income',[['income','Estado de resultados'],['balance','Balance general']])
  const filters=views+ctx.ccFilter()+(balance?reportTick('balanceZeros','Incluir ceros'):'')+`<div class="t12Options" role="group" aria-label="Detalle de cuentas">
    <button type="button" class="btn small" data-act="t12Expand">${ic('chev',15)}Expandir todo</button>
    <button type="button" class="btn small" data-act="t12Fold">${ic('right',15)}Contraer todo</button>
    </div><span class="t12Hint">Pulsá un importe para ver el auxiliar del mes o la cuenta para ver todo el período.</span>`
  return paper(filters,`${header}
    <div class="t12Scroll" tabindex="0" role="region" aria-label="${balance?'Saldos mensuales':'Resultados mensuales'}">${table(columns,0,print.length?'t12Screen':'')}${print.join('')}</div>
    ${notes.length?`<p class="statementNote">${notes.join(' ')}</p>`:''}`,'','t12')
}

const incomeTitle=(d,m,first)=>d.range?intervalTitle('Estado de resultados',d,m):'Estado de resultados del 01 de '+months[first-1].toLowerCase()+' al '+cutDate(d,m)
const incomeNote=er=>'Resultado provisional. Reserva legal e ISR pendientes de cálculo, sin deducir.'+(er.excluded?' Se excluyen las partidas de cierre y reapertura de resultados.':'')
export const comparingCenters=(report,center)=>report==='income'&&reportPrefs.incomeView==='centers'&&!center
function centerStatement(ctx){
  const er=incomeByCenter(ctx.d,ctx.m,reportPrefs.monthly)
  return {title:incomeTitle(ctx.d,ctx.m,er.first),note:incomeNote(er),columns:er.columns,
    rows:er.rows.map(r=>({...r,label:incomeLabel(ctx,r)}))}
}
export function centerIncomeRows(ctx){
  const {title,note,columns,rows}=centerStatement(ctx)
  return [[ctx.company],[title],['Por centro de costo · USD · '+ctx.mode],[note],[],
    ['Código','Concepto',...columns.map(c=>c.label),'Consolidado'],
    ...rows.map(r=>[r.code||'',r.label,...r.values,r.value])]
}
function centerIncomeReport(ctx,filters){
  const {title,note,columns,rows}=centerStatement(ctx)
  function cell(r,n,col){
    if(n==null)return '<td class="num"></td>'
    const text=n?amount(n):'–'
    const hint='Ver auxiliar de '+r.code+' · '+(col?.label||'Consolidado')
    const content=r.code?`<button type="button" data-act="ledger" data-code="${esc(r.code)}" data-center="${esc(col?.code||'')}" title="${esc(hint)}">${text}</button>`:text
    return `<td class="num${n<0?' loss':''}" data-cents="${n}">${content}</td>`
  }
  function table(cols,offset,style){
    const heads=cols.map(c=>`<th scope="col">${esc(c.label)}</th>`).join('')
    const body=rows.map(r=>`<tr class="${r.kind}"><td>${accountButton(r,r.code||'')}</td>
      <td class="concept">${accountButton(r,r.label)}</td>${cols.map((c,i)=>cell(r,r.values[i+offset],c)).join('')}${cell(r,r.value)}</tr>`).join('')
    return `<table class="statement centerSheet ${style}" style="--cols:${cols.length+1}">
      <colgroup><col class="centerCode"><col class="centerConcept"><col span="${cols.length+1}"></colgroup>
      ${companyHeader(ctx,title,cols.length+3,'Por centro de costo')}
      <tr class="centerNames"><th scope="col">Código</th><th scope="col">Concepto</th>${heads}<th scope="col">Consolidado</th></tr></thead>
      <tbody>${body}</tbody></table>`
  }
  // Los bloques de impresión repiten el consolidado de todos los centros.
  const print=[]
  if(columns.length>6)for(let i=0;i<columns.length;i+=6)print.push(table(columns.slice(i,i+6),i,'centerPrint'))
  return paper(filters,table(columns,0,print.length?'centerScreen':'')+print.join('')+`<p class="statementNote">${note}</p>`,
    'Pulsá un importe para consultar el auxiliar de ese centro. El código y el nombre abren el auxiliar de todos los centros.','finance centerIncome')
}

function flowStatement(ctx){
  const {d,m}=ctx
  const f=cashFlow(d,m,reportPrefs.monthly)
  const title='Estado de flujos de efectivo · Método indirecto'
  const rows=[]
  for(const row of f.rows){
    const accounts=row.accounts||[]
    rows.push({...row,code:!reportPrefs.flowDetail&&accounts.length===1?accounts[0].code:''})
    if(reportPrefs.flowDetail)for(const a of accounts)rows.push({...a,kind:'detail'})
  }
  const notes=['Resultado según libros, sin estimar reserva legal ni ISR. Los intereses registrados en resultados se incluyen en operación.']
  if(f.cashCodes.length)notes.push('Cuentas de efectivo y equivalentes · '+f.cashCodes.join(', ')+'.')
  else notes.push('No se identificaron cuentas de efectivo o equivalentes en el catálogo.')
  if(f.shareholders)notes.push('Las cuentas por pagar a accionistas se incluyen en operación. Revisá si corresponden a préstamos.')
  if(f.excluded)notes.push((f.excluded===1?'Se excluyó una partida':'Se excluyeron '+f.excluded+' partidas')+' sin movimiento de efectivo de los flujos de inversión y financiación.')
  if(f.bridge)notes.push('La diferencia incluye $'+amount(f.bridge)+' de ajustes de apertura en FoxPro.')
  return {...f,rows,title,notes}
}
export function cashFlowRows(ctx){
  const f=flowStatement(ctx)
  return [[ctx.company],[f.title],[displayRange(f.range)+' · USD · '+ctx.mode],
    [f.review.length?'Revisar la clasificación de '+f.review.length+(f.review.length===1?' partida':' partidas'):''],[],
    ['Código','Concepto','Importe USD'],...f.rows.map(r=>[r.code||'',r.label,r.value]),[],
    ...f.notes.map(note=>['',note]),
    ...f.review.map(({e,reason})=>[ref(e),shortDate(e.date)+' · '+reason])]
}
function flowReport(ctx,tabs){
  const f=flowStatement(ctx)
  const periods=ctx.d.range?'':choices('monthly',reportPrefs.monthly?'month':'ytd',[['ytd','Acumulado'],['month','Del mes']])
  const filters=tabs+periods+reportTick('flowDetail','Detalle por cuenta')
  const body=f.rows.map(r=>{
    if(r.value==null)return `<tr class="flow-${r.kind}"><td colspan="2" class="concept">${esc(r.label)}</td></tr>`
    const text=r.kind==='detail'?r.code+' · '+r.label:r.label
    return `<tr class="flow-${r.kind}${r.kind==='check'&&r.value?' mismatch':''}"><td class="concept">${accountButton(r,text)}</td>${fig(r.value,true,'',r)}</tr>`
  }).join('')
  const review=f.review.length?`<div class="flowReview"><strong>Revisá la clasificación de ${f.review.length===1?'esta partida':'estas '+f.review.length+' partidas'}</strong>
    ${f.review.map(({e,reason})=>`<div><button type="button" class="link" data-act="detail" data-id="${e.id}" data-year="${e.date.slice(0,4)}">${esc(ref(e))} · ${shortDate(e.date)}</button> ${esc(reason)}</div>`).join('')}</div>`:''
  const alert=f.gap?'Diferencia de efectivo · $'+amount(f.gap):!f.cashCodes.length?'Revisá el catálogo de efectivo':'El efectivo final coincide con el balance general.'
  return paper(filters,`<table class="statement flowSheet"><colgroup><col><col style="width:25%"></colgroup>
    ${companyHeader(ctx,f.title,2,displayRange(f.range))}</thead><tbody>${body}</tbody></table>
    ${review}<p class="statementNote">${esc(f.notes.join(' '))}</p>`,alert,'finance flowReport')
}

export function financialReport(ctx,report){
  const {d,b,m,center,ccFilter,template}=ctx
  const isIncome=report==='income'
  const tabs=choices('report',report,[['income','Estado de resultados'],['balance','Balance general'],['cashflow','Flujo de efectivo']])
  if(report==='cashflow')return flowReport(ctx,tabs)
  const {monthly,layout,zeros}=reportPrefs
  if(isIncome){
    const presentation=center?'centers':reportPrefs.incomeView
    const views=choices('incomeView',presentation,[['consolidated','Consolidado'],['centers','Por centro de costo']])
    const filter=tabs+(d.range?'':choices('monthly',monthly?'month':'ytd',[['ytd','Acumulado'],['month','Del mes']]))+views+(presentation==='centers'?ccFilter():'')
    if(comparingCenters(report,center))return centerIncomeReport(ctx,filter)
    const er=incomeStatement(d,m,center,monthly)
    const title=incomeTitle(d,m,er.first)
    const rows=er.rows.map(r=>{
      const label=incomeLabel(ctx,r)
      return `<tr class="${r.kind}${r.last?' lastPart':''}"><td>${accountButton(r,r.code||'')}</td>
        <td class="concept">${accountButton(r,label)}</td>${fig(r.partial?r.value:null,true,'',r)}${fig(r.partial?null:r.value,true,'',r)}</tr>`
    }).join('')
    return paper(filter,`<table class="statement incomeSheet">
      <colgroup><col style="width:12%"><col><col style="width:19%"><col style="width:19%"></colgroup>
      ${companyHeader(ctx,title,4)}</thead><tbody>${rows}</tbody></table>
      <p class="statementNote">${incomeNote(er)}</p>`,
      'Seleccioná una cuenta para consultar el auxiliar del período.','finance')
  }
  const bg=balanceSheet(b,template,zeros)
  const tee=layout==='tee'
  const filters=tabs+choices('layout',layout,[['vertical','Reporte'],['tee','Forma T']])+reportTick('zeros','Incluir ceros')+'<button type="button" class="link" data-act="balanceT12">Ver T12</button>'
  const side=r=>`<td class="concept ${r.kind}">${accountButton(r,r.label)}</td>${fig(r.value,true,r.kind,r)}`
  const title='Estado de situación financiera al '+cutDate(d,m)
  const rows=tee?bg.left.map((a,i)=>`<tr>${side(a)}<td class="gutter"></td>${side(bg.right[i])}</tr>`).join(''):
    bg.vertical.map(r=>`<tr><td class="concept ${r.kind}">${accountButton(r,r.label)}</td>${fig(['detail','part','openResult'].includes(r.kind)?r.value:null,true,r.kind,r)}${fig(['group','subtotal','grand'].includes(r.kind)?r.value:null,true,r.kind,r)}</tr>`).join('')
  const cols=tee?'<col><col style="width:14%"><col style="width:5%"><col><col style="width:14%">':'<col><col style="width:20%"><col style="width:20%">'
  const gap=bg.gap?`<p class="statementNote difference">Diferencia entre activo y pasivo más patrimonio · $${amount(bg.gap)}</p>`:''
  return paper(filters,`<table class="statement balanceSheet ${tee?'tee':'vertical'}"><colgroup>${cols}</colgroup>
    ${companyHeader(ctx,title,tee?5:3,(tee?'Forma T':'Reporte')+(d.range?' · '+displayRange(d.range):''))}</thead><tbody>${rows}</tbody></table>${gap}`,
    `${bg.gap?'Revisá las partidas pendientes.':'Activo = pasivo + patrimonio.'} ${bg.result?'El patrimonio incluye el resultado pendiente de cierre una sola vez.':''}`,'finance')
}

const printEntry=e=>`<button data-act="detail" data-year="${e.date.slice(0,4)}" data-id="${e.id}" class="entryNo">${esc(ref(e))}</button>`
export function journalReport(ctx){
  const {b,d,m,ccFilter,center}=ctx
  const j=dailyJournal(b)
  const head=companyHeader(ctx,intervalTitle('Diario general',d,m),5,'',true)
  const rows=j.groups.map(({e,lines,debit,credit})=>{
    const name=(d.types[e.type]||e.type)+' No. '+seriesPrefix(e)+String(e.number).padStart(6,'0')
    return `<tbody class="entryGroup"><tr class="entryHead"><td colspan="2">Fecha &nbsp; ${shortDate(e.date)}</td>
      <td colspan="3"><button data-act="detail" data-year="${e.date.slice(0,4)}" data-id="${e.id}">${esc(name)}</button></td></tr>
      ${lines.map(({line:l,account})=>`<tr data-act="detail" data-year="${e.date.slice(0,4)}" data-id="${e.id}" class="movement"><td>${accountButton(l,l.code)}</td><td>${accountButton(l,account)}</td>
       <td>${esc(l.note||e.memo)}${l.date!==e.date?`<small>Fecha de línea · ${shortDate(l.date)}</small>`:''}</td>
       ${fig(l.debit)}${fig(l.credit)}</tr>`).join('')}
      <tr class="partSum"><td colspan="3">Totales${debit!==credit&&!center?' · Diferencia '+amount(debit-credit):''}</td>${fig(debit)}${fig(credit)}</tr></tbody>`
  }).join('')
  const filters=ccFilter()+`<span class="quiet">${j.groups.length} partidas · ${b.journal.length} movimientos</span>`
  const table=`<table class="compact foxBook diary"><colgroup><col style="width:13%"><col style="width:27%"><col><col style="width:13%"><col style="width:13%"></colgroup>${head}
    <tr class="colheads"><th>Cuenta</th><th>Nombre de la cuenta</th><th>Concepto de la aplicación</th><th class="num">Debe</th><th class="num">Haber</th></tr></thead>
    ${rows||'<tbody><tr><td class="empty" colspan="5">Sin movimientos en este período.</td></tr></tbody>'}
    <tfoot><tr class="paperSum"><td colspan="3">Total ${d.range?'del período':'del mes'}</td>${fig(j.debit)}${fig(j.credit)}</tr></tfoot></table>`
  return paper(filters,table,center?'Solo se suman las líneas del centro seleccionado. La contrapartida puede pertenecer a otro centro.':'Elegí una cuenta para abrir su auxiliar o el número de partida para ver el comprobante.')
}
export function ledgerReport(ctx,code){
  const {b,d,m,ccFilter}=ctx
  const {ledger,depth,ledgerZeros}=reportPrefs
  const tabs=choices('ledger',ledger,[['general','Libro mayor'],['aux','Auxiliar por cuenta']])
  if(ledger==='general'){
    const max=Math.max(1,...b.accounts.filter(a=>!a.leaf).map(a=>a.level))
    const level=Math.min(depth,max)
    const selector=`<select id="majorDepth" aria-label="Nivel del mayor">${Array.from({length:max},(_,i)=>`<option value="${i+1}" ${level===i+1?'selected':''}>Hasta nivel ${i+1}</option>`).join('')}</select>`
    const filter=tabs+selector+ccFilter()+reportTick('ledgerZeros','Incluir ceros')
    const l=generalLedger(b,level,ledgerZeros)
    const rows=l.rows.map(a=>`<tr data-act="ledger" data-code="${esc(a.code)}" class="lv${a.level}"><td>${accountButton(a,a.code)}</td>
      <td class="accName" style="--indent:${a.level-1}">${accountButton(a,a.name)}</td>${fig(a.opening)}${b.hasBridge?fig(a.bridge||0):''}${fig(a.debit)}${fig(a.credit)}${fig(a.balance)}</tr>`).join('')
    const table=`<table class="compact foxBook major">${companyHeader(ctx,intervalTitle('Libro mayor',d,m),b.hasBridge?7:6,'Hasta nivel '+level,true)}
      <tr class="colheads"><th>Cuenta</th><th>Nombre de la cuenta</th><th class="num">Saldo<br>inicial</th>${b.hasBridge?bridgeHeader:''}<th class="num">Cargos</th><th class="num">Abonos</th><th class="num">Saldo<br>final</th></tr></thead>
      <tbody>${rows||`<tr><td colspan="${b.hasBridge?7:6}" class="empty">Sin cuentas para esta selección.</td></tr>`}</tbody>
      <tfoot><tr class="paperSum"><td colspan="${b.hasBridge?4:3}">Totales</td>${fig(l.debit)}${fig(l.credit)}<td></td></tr></tfoot></table>`
    return paper(filter,table+(b.hasBridge?bridgeNote:''),'Cuentas agrupadoras del catálogo. Los totales toman únicamente el primer nivel. Seleccioná una cuenta para abrir su auxiliar.')
  }
  const a=b.map[code]
  const selector=`<select id="code" aria-label="Cuenta">${b.accounts.map(o=>`<option value="${esc(o.code)}" ${o.code===code?'selected':''}>${esc(o.code)} · ${esc(o.name)}</option>`).join('')}</select>`
  let running=a.opening
  const rows=a.moves.map(({e,line:l,change,date})=>{
    if(change){
      running+=change
      return `<tr class="bridgeLine"><td>${shortDate(date)}</td><td colspan="5">Diferencia de apertura de FoxPro · ${amount(change)}</td>${fig(running)}</tr>`
    }
    running+=natural(a.kind)*(l.debit-l.credit)
    return `<tr data-act="detail" data-year="${e.date.slice(0,4)}" data-id="${e.id}" class="movement"><td>${shortDate(e.date)}</td><td>${printEntry(e)}</td>
      <td>${a.leaf?'':accountButton(l,l.code)+' · '}${esc(l.note||e.memo)}</td><td>${l.center==='_'?'Sin centro':esc(l.center)}</td>${fig(l.debit)}${fig(l.credit)}${fig(running)}</tr>`
  }).join('')
  const table=`<table class="compact foxBook auxiliary">${companyHeader(ctx,intervalTitle('Auxiliar',d,m),7,a.code+' · '+a.name,true)}
    <tr class="colheads"><th>Fecha</th><th>Partida</th><th>Concepto</th><th>Centro</th><th class="num">Debe</th><th class="num">Haber</th><th class="num">Saldo</th></tr></thead>
    <tbody><tr class="entryHead"><td colspan="6">Saldo inicial</td>${fig(a.opening)}</tr>${rows||'<tr><td class="empty" colspan="7">Sin movimientos en este período.</td></tr>'}</tbody>
    <tfoot><tr class="paperSum"><td colspan="4">Movimientos y saldo final</td>${fig(a.debit)}${fig(a.credit)}${fig(a.balance)}</tr></tfoot></table>`
  return paper(tabs+selector+ccFilter(),table+(a.bridge!=null?bridgeNote:''),'Naturaleza '+(natural(a.kind)===1?'deudora':'acreedora')+' · '+a.moves.filter(r=>r.e).length+' movimientos')
}

export const auxPrefs={scope:'single',last:'',includeIdle:false,auxStamp:true,filename:''}
const longDate=s=>s.slice(8)+' de '+months[+s.slice(5,7)-1].toLowerCase()+' de '+s.slice(0,4)
function auxHeader({d,m,center},p){
  const dates=d.range||{from:period(d.year,m)+'-01',to:lastDay(d.year,m)}
  const title='Libro auxiliar del '+longDate(dates.from)+' al '+longDate(dates.to)
  const scope=p.scope==='single'?'Cuenta '+p.first:p.scope==='range'?'Cuentas de '+p.first+' a '+p.last:'Todas las cuentas de detalle'
  const stamp=p.auxStamp?new Date().toLocaleString('es-SV',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):''
  return {title,scope,stamp,centerName:center?center+' · '+d.centers[center]:'Todos los centros'}
}
const auxLabel=a=>a.code+' · '+a.name
export function auxiliaryReport(ctx,p){
  const {b,d,center}=ctx
  const {scope,first,last}=p
  const browse=(key,label)=>`<button type="button" data-act="auxBrowse" data-key="${key}" class="auxLookup" aria-label="Buscar ${label.toLowerCase()}" title="Buscar por código o nombre (*)">${ic('search',16)}</button>`
  const pick=(key,label,value)=>`<div class="auxField">${label}<span class="auxControl"><input type="search" aria-label="${label}" autocomplete="off" data-aux="${key}" placeholder="Código o nombre" value="${b.map[value]?esc(auxLabel(b.map[value])):''}" required>${browse(key,label)}</span></div>`
  const centers=`<div class="auxField">Centro de costo<span class="auxControl"><select aria-label="Centro de costo" id="center"><option value="">Todos los centros</option>${Object.entries(d.centers).map(([c,name])=>`<option value="${esc(c)}" ${center===c?'selected':''}>${esc(c==='_'?name:c+' · '+name)}</option>`).join('')}</select>${browse('center','centro de costo')}</span></div>`
  const tick=(k,label)=>`<label class="tickbox"><input type="checkbox" data-auxpref="${k}" ${p[k]?'checked':''}>${label}</label>`
  const bar=`<div class="auxModes">${choices('scope',scope,[['single','Una cuenta'],['range','Un rango'],['all','Todas']])}${scope==='all'?tick('includeIdle','Incluir cuentas sin movimientos'):''}${tick('auxStamp','Imprimir hora y fecha')}</div>
    <div class="auxSelectors">${scope==='all'?'':pick('first',scope==='single'?'Cuenta':'Cuenta inicial',first)}${scope==='range'?pick('last','Cuenta final',last):''}${centers}
    <label class="auxField">Nombre del archivo<input id="auxFilename" maxlength="90" placeholder="Automático" value="${esc(p.filename)}"></label></div>
    <div class="auxIssue" role="alert"></div>`
  let model
  try{model=auxiliaryBook(b,p)}
  catch(err){return paper(bar,`<p class="empty" role="alert">${esc(err.message)}</p>`,'','auxReport invalidAux')}
  const {title,scope:desc,stamp}=auxHeader(ctx,p)
  const rows=model.groups.map(({a,rows})=>`<tbody class="auxGroup">
    <tr class="entryHead"><td colspan="3">${accountButton(a,auxLabel(a))}</td>${fig(a.opening)}${fig(a.debit)}${fig(a.credit)}${fig(a.delta)}${fig(a.balance)}</tr>
    ${rows.map(({e,line:l,date,change,running})=>{
      if(change)return `<tr class="bridgeLine"><td>${shortDate(date)}</td><td colspan="6">Diferencia de apertura de FoxPro · ${amount(change)}</td>${fig(running)}</tr>`
      const cc=l.center==='_'?'':l.center
      const num=seriesPrefix(e)+e.type+' '+(cc?cc+' ':'')+pad(e.number)
      return `<tr class="movement" data-act="detail" data-year="${date.slice(0,4)}" data-id="${e.id}"><td>${shortDate(date)}</td>
        <td><button class="entryNo" data-act="detail" data-year="${date.slice(0,4)}" data-id="${e.id}" title="${esc(d.centers[l.center])}">${esc(num)}</button></td>
        <td colspan="2">${a.leaf?'':accountButton(l,l.code)+' · '}${esc(l.note||e.memo)}${l.date&&l.date!==date?'<small>Fecha de línea · '+shortDate(l.date)+'</small>':''}</td>
        ${fig(l.debit||null)}${fig(l.credit||null)}<td></td>${fig(running)}</tr>`
    }).join('')||'<tr><td colspan="8" class="idle">Sin movimientos en el período.</td></tr>'}
    </tbody>`).join('')
  const head=companyHeader(ctx,title,8,desc).replace('<strong>',()=> (stamp?`<div class="stamp">${esc(stamp)}</div>`:'')+'<strong>')
  const table=`<table class="compact foxBook auxPaper"><colgroup>${[9,14,19,12,11.5,11.5,11,12].map(w=>`<col style="width:${w}%">`).join('')}</colgroup>${head}
    <tr class="colheads"><th>Fecha</th><th>Comprobante</th><th>Descripción</th><th class="num">Saldo<br>anterior</th><th class="num">Debe</th><th class="num">Haber</th><th class="num">Saldo<br>${d.range?'del período':'del mes'}</th><th class="num">Saldo<br>actual</th></tr></thead>
    ${rows||'<tbody><tr><td colspan="8" class="empty">Sin movimientos para esta selección.</td></tr></tbody>'}
    <tfoot><tr class="paperSum"><td colspan="4">Totales</td>${fig(model.debit)}${fig(model.credit)}<td colspan="2"></td></tr></tfoot></table>`
  return paper(bar,table+(model.hasBridge?bridgeNote:''),model.groups.length+(model.groups.length===1?' cuenta':' cuentas')+' · '+model.count+(model.count===1?' movimiento':' movimientos')+' · Comprobante por tipo, centro y número. Pulsá una partida para abrirla.','auxReport')
}

// Las salidas a archivo comparten filas y centavos con la vista previa.
export function auxiliaryRows(ctx,p){
  const {title,scope,stamp,centerName}=auxHeader(ctx,p)
  const model=auxiliaryBook(ctx.b,p)
  const rows=[[ctx.company],[title.toUpperCase()],[denomination],[scope,centerName,ctx.mode,stamp],[],
    ['Cuenta','Nombre','Fecha','Tipo','Centro','Número','Descripción','Saldo anterior','Debe','Haber','Variación','Saldo actual']]
  for(const {a,rows:lines} of model.groups){
    rows.push([a.code,a.name,'','','','','Resumen de cuenta',a.opening,a.debit,a.credit,a.delta,a.balance])
    for(const {date,e,line,change,running} of lines){
      if(change)rows.push([a.code,a.name,shortDate(date),'','','','Diferencia de apertura de FoxPro',null,null,null,change,running])
      else rows.push([line.code,ctx.b.map[line.code].name,shortDate(date),e.type,line.center==='_'?'':line.center,
        seriesPrefix(e)+pad(e.number),line.note||e.memo,null,line.debit,line.credit,null,running])
    }
  }
  rows.push(['','','','','','','TOTALES',null,model.debit,model.credit])
  return rows
}


// Paquete ZIP sin compresión para OOXML. Todo se genera en el equipo del usuario.
function zipXml(files){
  const utf=new TextEncoder(),chunks=[],directory=[]
  let offset=0,dirLength=0
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
    return n
  })
  for(const [path,xml] of Object.entries(files)){
    const name=utf.encode(path),data=utf.encode(xml)
    let crc=-1
    for(const byte of data)crc=(crc>>>8)^crcTable[(crc^byte)&255]
    const h=new DataView(new ArrayBuffer(30))
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(12,33,true)
    h.setUint32(14,~crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true)
    h.setUint16(26,name.length,true)
    const c=new DataView(new ArrayBuffer(46))
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true)
    new Uint8Array(c.buffer,6,26).set(new Uint8Array(h.buffer,4))
    c.setUint32(42,offset,true)
    chunks.push(h.buffer,name,data);directory.push(c.buffer,name)
    offset+=30+name.length+data.length;dirLength+=46+name.length
  }
  const end=new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true);end.setUint16(8,directory.length/2,true);end.setUint16(10,directory.length/2,true)
  end.setUint32(12,dirLength,true);end.setUint32(16,offset,true)
  return new Blob([...chunks,...directory,end.buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
// Para Excel se toman los centavos del mismo modelo que usa el informe.
// Los códigos y correlativos se conservan como texto, incluso con ceros iniciales.
export function reportSheet(ctx,page,report,code){
  const {d,b,m,company,mode,center,template}=ctx
  const sheet={rows:[],bold:new Set()}
  const heading=(title,caption,headers,widths,note='',extra='')=>{
    sheet.title=title
    sheet.widths=widths
    const scope=[mode,center?d.centers[center]:'Todos los centros','USD'].join(' · ')
    sheet.rows.push([company],[caption],[scope],[note],[extra],headers)
  }
  const add=(row,bold=false)=>{
    if(bold)sheet.bold.add(sheet.rows.length)
    sheet.rows.push(row)
  }
  if(page==='journal'){
    const j=dailyJournal(b)
    heading('Libro diario',intervalTitle('Diario general',d,m),
      ['Fecha','Comprobante','Cuenta','Nombre de la cuenta','Concepto de la aplicación','Fecha de línea','Debe','Haber'],
      [15,20,21,41,54,16,19,19])
    for(const {e,lines,debit,credit} of j.groups){
      for(const {line:l,account} of lines)add([shortDate(e.date),ref(e),l.code,account,l.note||e.memo,
        l.date&&l.date!==e.date?shortDate(l.date):'',l.debit,l.credit])
      add(['',ref(e),'','Total de la partida','','',debit,credit],true)
    }
    add(['','','',d.range?'Total del período':'Total del mes','','',j.debit,j.credit],true)
  }else if(page==='ledger'&&reportPrefs.ledger==='aux'){
    const a=b.map[code]
    const {groups}=auxiliaryBook(b,{scope:'single',first:code})
    heading('Auxiliar por cuenta',intervalTitle('Auxiliar',d,m),
      ['Fecha','Partida','Concepto','Centro','Dif. de apertura','Debe','Haber','Saldo'],
      [15,19,56,18,19,19,19,19],a.code+' · '+a.name)
    add(['','','Saldo inicial',null,null,null,null,a.opening],true)
    for(const {date,e,line,change,running} of groups[0].rows){
      if(change)add([shortDate(date),'','Diferencia de apertura de FoxPro','',change,null,null,running])
      else add([shortDate(date),ref(e),(a.leaf?'':line.code+' · ')+(line.note||e.memo),
        line.center==='_'?'Sin centro':line.center,null,line.debit,line.credit,running])
    }
    add(['','','Movimientos y saldo final','',null,a.debit,a.credit,a.balance],true)
  }else if(page==='trial'||page==='ledger'){
    const trial=page==='trial'
    const prefs=trial?trialPrefs:reportPrefs
    const monthly=trial&&prefs.monthly,delta=monthly||trial&&prefs.delta,bridge=b.hasBridge&&!monthly
    const level=trial?prefs.depth:Math.min(prefs.depth,Math.max(1,...b.accounts.filter(a=>!a.leaf).map(a=>a.level)))
    const levelName=level==='detail'?'Solo detalle':level==='all'?'Todos los niveles':'Hasta nivel '+level
    const model=trial?trialModel(b,level,prefs.zeros,monthly):generalLedger(b,level,prefs.ledgerZeros)
    const headers=['Cuenta','Nombre de la cuenta',...monthly?[]:['Saldo inicial'],...bridge?['Dif. de apertura']:[],
      'Cargos','Abonos',...delta?[d.range?'Saldo del período':'Saldo del mes']:[],...monthly?[]:['Saldo final']]
    heading(titles[page],intervalTitle(titles[page],d,m),headers,[21,48,...headers.slice(2).map(()=>20)],
      [levelName,monthly?'Solo movimientos':'',trial&&prefs.stamp?new Date().toLocaleString('es-SV'):''].filter(Boolean).join(' · '),
      bridge?'Las diferencias de apertura de FoxPro se muestran por separado.':'')
    for(const a of model.rows)add([a.code,a.name,...monthly?[]:[a.opening],...bridge?[a.bridge||0]:[],
      a.debit,a.credit,...delta?[a.delta]:[],...monthly?[]:[a.balance]],!a.parent)
    add(['','Totales',...monthly?[]:[null],...bridge?[null]:[],model.debit,model.credit],true)
    if(trial){
      for(const [label,n] of [['Saldo deudor',model.debtor],['Saldo acreedor',model.creditor],['Diferencia',model.debtor-model.creditor]])
        add(['',label,...Array(headers.length-3).fill(null),n],true)
    }
  }else if(page==='reports'&&report==='income'){
    const er=incomeStatement(d,m,center,reportPrefs.monthly)
    heading('Estado de resultados',incomeTitle(d,m,er.first),['Código','Concepto','Parcial','Total'],
      [18,57,20,20],incomeNote(er))
    for(const r of er.rows)add([r.code||'',incomeLabel(ctx,r),r.partial?r.value:null,r.partial?null:r.value],
      ['group','subtotal','grand'].includes(r.kind))
  }else if(page==='reports'&&report==='balance'){
    const bg=balanceSheet(b,template,reportPrefs.zeros)
    const tee=reportPrefs.layout==='tee'
    heading(tee?'Balance general en T':'Balance general','Estado de situación financiera al '+cutDate(d,m),
      tee?['Activo','Importe','','Pasivo y patrimonio','Importe']:['Concepto','Parcial','Total'],
      tee?[49,20,4,49,20]:[59,20,20],d.range?displayRange(d.range):'')
    const total=r=>['group','subtotal','grand'].includes(r.kind)
    if(tee)bg.left.forEach((a,i)=>{
      const z=bg.right[i]
      add([a.label,a.value,null,z.label,z.value],total(a)||total(z))
    })
    else for(const r of bg.vertical)add([r.label,total(r)?null:r.value,total(r)?r.value:null],total(r)||r.kind==='sectionTitle')
    if(bg.gap)add(['Diferencia de balance',...tee?[null,null,null]:[null],bg.gap],true)
  }else throw Error('Informe de Excel desconocido.')
  return sheet
}

// El símbolo queda fijo en dólares aunque Excel tenga otra moneda predeterminada.
// Las cuatro secciones representan positivos, negativos, ceros y texto.
const accountingUSD='_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)'

export function auxiliaryFile(rows,format,title='Libro auxiliar',sheet={}){
  if(format!=='xlsx'){
    const sep=format==='csv'?',':'\t'
    const cell=v=>{
      if(v==null)return ''
      if(typeof v==='number')return (v/100).toFixed(2)
      const text=String(v).replace(/[\r\n\t]+/g,' ').replace(/^(\s*[=+@-])/,"'$1")
      return sep===','?'"'+text.replaceAll('"','""')+'"':text
    }
    return new Blob(['\uFEFF',rows.map(r=>r.map(cell).join(sep)).join('\r\n')],{type:(sep===','?'text/csv':'text/plain')+';charset=utf-8'})
  }
  const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const relationships=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    items.map(([type,path],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${path}"/>`).join('')+'</Relationships>'
  const monthly=['T12','T12 Balance general'].includes(title)
  const flow=title==='Flujo de efectivo'
  const matrix=monthly||title==='ER por centro de costo'
  function column(n){
    let label=''
    while(n>0){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26)}
    return label
  }
  const widths=sheet.widths?.slice()||(matrix?[12,46,...Array(rows[5].length-2).fill(monthly?16:21)]:flow?[18,72,22]:title==='Conciliación bancaria'?[43,21,18,50]:[22,39,17,20,10,13,54,18,18,18,18,18])
  const merged=[1,2,3]
  for(const i of [3,4])if(rows[i]?.length===1&&rows[i][0])merged.push(i+1)
  const data=rows.map((row,i)=>{
    const flowTotal=flow&&i>5&&row.length===3&&(row[2]==null||/^(Flujo neto|Resultado ajustado|Efectivo y equivalentes al final|Diferencia por conciliar|Aumento )/.test(row[1]))
    const highlight=i===0||i===1||i===5||row[6]==='Resumen de cuenta'||(matrix&&i>5&&!row[0])||flowTotal||sheet.bold?.has(i)||(!flow&&i===rows.length-1)
    const cells=row.map((v,k)=>{
      if(v==null)return ''
      const r=column(k+1)+(i+1)
      if(typeof v==='number'){
        const digits=Math.floor(Math.abs(v)/100).toString().length
        widths[k]=Math.max(widths[k]||0,digits+Math.floor((digits-1)/3)+9)
        return `<c r="${r}" s="${highlight?3:2}"><v>${(v/100).toFixed(2)}</v></c>`
      }
      const safe=esc(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
      return `<c r="${r}" t="inlineStr" s="${highlight?1:0}"><is><t xml:space="preserve">${safe}</t></is></c>`
    }).join('')
    const mergeNote=i>=3&&merged.includes(i+1)
    return `<row r="${i+1}"${mergeNote?' ht="31" customHeight="1"':''}>${cells}</row>`
  }).join('')
  const cols=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')
  const last=column(widths.length)
  const pane=matrix?'xSplit="2" ySplit="6" topLeftCell="C7" activePane="bottomRight"':'ySplit="6" topLeftCell="A7" activePane="bottomLeft"'
  return zipXml({
    '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[['workbook','sheet.main'],['styles','styles'],['worksheets/sheet1','worksheet']].map(([path,type])=>`<Override PartName="/xl/${path}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`).join('')}</Types>`,
    '_rels/.rels':relationships([['officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml':`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${esc(title)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':relationships([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
    'xl/styles.xml':`<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="${esc(accountingUSD)}"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">${[0,1,2,3].map(n=>`<xf numFmtId="${n>1?164:0}" fontId="${n%2}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment vertical="top" ${n>1?'horizontal="right"':'wrapText="1"'}/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${main}">${matrix?'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>':''}<sheetViews><sheetView workbookViewId="0"><pane ${pane} state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data}</sheetData><mergeCells count="${merged.length}">${merged.map(n=>`<mergeCell ref="A${n}:${last}${n}"/>`).join('')}</mergeCells><pageSetup paperSize="1" orientation="${flow?'portrait':'landscape'}" fitToWidth="1"/></worksheet>`
  })
}

// Bandas de impresión de las partidas. La hoja se mide en el navegador
// antes de paginar para respetar los conceptos de varias líneas.
const vAmount=(v,zero=false)=>v||zero?fmt.format(v/100):''
// Formato legal en papel carta. Las coordenadas del original se expresan
// en puntos desde el margen de 18 pt. El detalle se ordena por lado y por cuenta.
function legalVoucher(ctx,e,concept){
  const date=shortDate(e.date)
  const number=seriesPrefix(e)+pad(e.number)
  const name=esc(ctx.d.types[e.type]||e.type)
  const rows=voucherRows(e,ctx.b.map,true,concept)
  const header=n=>`<div class="vHeader">
    <div class="legalCompany">${esc(ctx.company)}</div><div class="legalPage">Pag. ${n}</div>
    <div class="legalType">${name} No. ${number}</div>
    <div class="legalInfo"><span>FECHA</span><span>${date}</span>${n===1?`<span>CONCEPTO GENERAL</span><span>${esc(e.memo)}</span>`:''}</div>
    <div class="legalGrid legalTitles"><span>CUENTA</span><span>DESCRIPCION</span><span>PARCIALES</span><span>CARGO</span><span>ABONO</span></div>
  </div>`
  const html=rows.map(r=>{
    const center=r.center&&r.center!=='_'?esc(r.center):''
    const code=r.group||!concept||!r.depth?esc(r.code):''
    return `<div class="legalGrid vLine${r.depth===0?' legalMajor':''}">
      <span>${code}${center?`<i>${center}</i>`:''}</span><span>${esc(r.name)}</span>
      <span class="partial${Math.min(r.depth,3)}">${vAmount(r.partial)}</span>
      <span>${vAmount(r.debit)}</span><span>${vAmount(r.credit)}</span></div>`
  })
  const totals=(debit,credit,carry='')=>`<div class="legalGrid vTotal"><span>${carry||'TOTALES .....'}</span><span>${vAmount(debit,true)}</span><span>${vAmount(credit,true)}</span></div>`
  const signatures='<div class="vSigs"><span>HECHO POR</span><span>REVISADO POR</span><span>AUTORIZADO POR</span></div>'
  const sheet=(n,body,foot,previous='')=>`<article class="vSheet legal">${header(n)}${previous}<div class="vBody">${body}</div>${foot}${signatures}</article>`
  return {rows,html,sheet,totals,carry:true}
}

export function voucherBands(ctx,e,{format='legal',concept=true}={},today){
  if(format==='legal')return legalVoucher(ctx,e,concept)
  const half=format==='half'
  const type=esc(ctx.d.types[e.type]||e.type)
  const number=seriesPrefix(e)+pad(e.number)
  const memo=esc(e.memo)
  const date=shortDate(e.lines[0]?.date||e.date)
  const currency='<div class="vCurrency">(VALORES EN &nbsp;DOLARES)</div>'
  const company=`<div class="vCompany">${esc(ctx.company)}</div>`
  const rows=voucherRows(e,ctx.b.map,half,concept)
  const signatures=half?'<div class="vSigs"><span>HECHO POR</span><span>REVISADO POR</span><span>AUTORIZADO POR</span></div>':''
  function header(n){
    if(half)return `<div class="vHeader">${company}<div class="vPage">Pag. &nbsp; ${n}</div>${currency}
      <div class="vType">${type} No. ${number}</div>
      <div class="vHalfInfo"><span>FECHA</span><span>${date}</span>${n===1?`<span>CONCEPTO GENERAL</span><span>${memo}</span>`:''}</div>
      <div class="vGrid vLabels"><span>CUENTA</span><span>DESCRIPCION</span><span>PARCIALES</span><span>CARGO</span><span>ABONO</span></div></div>`
    const meta=`<div class="vMeta"><div class="vInfo"><b>TIPO</b><span>${type}</span><b>NUMERO</b><span>${number}</span><b>FECHA</b><span>${date}</span></div><div class="vMemo"><b>CONCEPTO GENERAL</b>${memo}</div></div>`
    return `<div class="vHeader">${`<div class="vRun"><span>${esc(today)}</span><span>${n}</span></div>`}${company}${currency}
      <div class="vGrid vLabels"><span>CUENTA</span><span>NOMBRE</span><span>CONCEPTO</span><span>DEBE</span><span>HABER</span></div>${meta}</div>`
  }
  function row(r){
    const cc=r.center&&r.center!=='_'?`<small>${esc(r.center)}</small>`:''
    const third=half?`<span class="vPartial d${Math.min(r.depth,3)}">${vAmount(r.partial)}</span>`:`<span>${esc(r.note)}</span>`
    return `<div class="vGrid vLine${half&&r.depth===0?' vMajor':''}"><span>${esc(r.code)}${cc}</span><span>${esc(r.name)}</span>${third}<span>${vAmount(r.debit)}</span><span>${vAmount(r.credit)}</span></div>`
  }
  function totals(debit,credit,carry=''){
    return `<div class="vGrid vTotal${carry?' vCarry':''}"><span></span><span></span><span>${carry||(half?'TOTALES .....':'TOTAL')}</span><span>${vAmount(debit,true)}</span><span>${vAmount(credit,true)}</span></div>`
  }
  const sheet=(n,body,foot,previous='')=>`<article class="vSheet ${format}">${header(n)}${previous}<div class="vBody">${body}</div>${foot}${signatures}</article>`
  return {rows,html:rows.map(row),sheet,totals,carry:half}
}
