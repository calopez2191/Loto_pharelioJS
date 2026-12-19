import {bankMoves,bankTotals,bankCents,fullMonth,previousReport} from '../domain/banco.mjs'
import {displayRange} from '../domain/modelo.mjs'
import {auxiliaryFile} from './interfaz.mjs'

const choices=new Map(),drafts=new Map()
let active
const $=s=>document.querySelector(s)
const short=s=>s.split('-').reverse().join('/')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money=n=>n==null?'—':usd.format(n/100)
const text=n=>n==null?'':(n/100).toFixed(2)
const name=a=>a.code+' · '+a.name
const option=(items,sel)=>items.map(a=>`<option value="${esc(a.code)}" ${a===sel?'selected':''}>${esc(name(a))}</option>`).join('')
const isBank=a=>(a.reportCode??a.code).startsWith('110102')||/\bbancos?\b/i.test(a.name)
const noteNoPrior='Sin conciliación guardada del mes anterior. Solo se incluyen movimientos del período.'
const totals=s=>bankTotals(s.rows,s.marked,bankCents(s.value),s.a.balance)
const status=t=>t.gap==null?'Ingresá el saldo del extracto':t.gap!==0?'Diferencia por aclarar':t.pending.length?'Cuadra con pendientes':'Conciliado'
const openCount=n=>n+(n===1?' pendiente':' pendientes')
const counts=(s,t)=>status(t)+' · En el extracto '+t.cleared+' de '+s.rows.length+' · '+openCount(t.pending.length)
const signatures='<div class="bkSigns"><span>Elaborado por</span><span>Revisado por</span></div>'
function amounts(t){
  return [['Saldo final según extracto',t.closing],['(+) Depósitos y otras entradas pendientes',t.incoming],
    ['(−) Cheques y otras salidas pendientes',t.outgoing],['Saldo bancario ajustado',t.adjusted],
    ['Saldo según libros',t.balance],['Diferencia por aclarar',t.gap]]
}
function pendingGroups(t){
  return [['Depósitos y otras entradas pendientes',t.pending.filter(x=>x.amount>0),t.incoming],
    ['Cheques y otras salidas pendientes',t.pending.filter(x=>x.amount<0),t.outgoing]]
}
function report(s,t){
  if(t.closing==null)return '<p>Ingresá un saldo final válido para emitir el reporte.</p>'
  const parts=pendingGroups(t).filter(([,rows])=>rows.length).map(([title,rows,total])=>`
    <table class="bkOutstanding"><thead><tr><th colspan="4">${title}</th></tr>
    <tr><th>Fecha</th><th>Partida</th><th>Concepto</th><th class="num">Importe</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td>${short(r.date)}</td><td>${esc(r.ref)}</td><td>${esc(r.memo)}</td><td class="num">${money(Math.abs(r.amount))}</td></tr>`).join('')}
    <tr class="bkTotal"><td colspan="3">Total</td><td class="num">${money(total)}</td></tr></tbody></table>`).join('')
  return `<div class="bkHead"><strong>${esc(s.company)}</strong><h2>Conciliación bancaria</h2>
    <div>${esc(name(s.a))}</div>${displayRange(s.dates)} · ${esc(s.mode)} · USD</div>
    <table class="bkAmounts"><tbody>${amounts(t).map(([label,n],i)=>`<tr class="${[3,5].includes(i)?'bkTotal':''}"><td>${label}</td><td class="num">${money(n)}</td></tr>`).join('')}</tbody></table>
    <p>${counts(s,t)}</p>
    ${s.priorCount?`<p>Incluye ${openCount(s.priorCount)} del mes anterior.</p>`:''}
    ${parts}${signatures}`
}
export function bankExportRows(s,t){
  const rows=[[s.company],['Conciliación bancaria · '+name(s.a)],[displayRange(s.dates)+' · '+s.mode+' · USD'],
    [counts(s,t)],[],
    ['Concepto','Importe en USD'],...amounts(t)]
  for(const [title,list,n] of pendingGroups(t)){
    if(!list.length)continue
    rows.push([],[title],['Fecha','Partida','Importe','Concepto'])
    for(const r of list)rows.push([short(r.date),r.ref,Math.abs(r.amount),r.memo])
    rows.push(['Total',null,n])
  }
  return rows
}
function rowHtml(r,i,s){
  const checked=s.marked.has(r.key)
  const link=r.prior?esc(r.ref):`<button class="link" data-act="detail" data-year="${r.date.slice(0,4)}" data-id="${r.id}">${esc(r.ref)}</button>`
  return `<tr class="${checked?'bkChecked':''}"><td><input type="checkbox" data-bk="${i}" aria-label="En extracto · ${short(r.date)} · ${esc(r.ref)} · ${money(r.amount)} · línea ${i+1}" ${checked?'checked':''}></td>
    <td>${short(r.date)}</td><td>${link}</td><td class="bkMemo">${r.prior?'<span class="bkPrior">Anterior</span> ':''}${esc(r.memo)||'—'}</td>
    <td class="num">${r.amount>0?money(r.amount):'—'}</td><td class="num">${r.amount<0?money(-r.amount):'—'}</td></tr>`
}
function summary(t){
  return `<div><small>Saldo según libros</small><b>${money(t.balance)}</b></div>
    <div><small>Entradas pendientes (+)</small><b>${money(t.incoming)}</b></div>
    <div><small>Salidas pendientes (−)</small><b>${money(t.outgoing)}</b></div>
    <div><small>Banco ajustado</small><b>${money(t.adjusted)}</b></div>
    <div class="${t.gap===null?'':t.gap===0?'bkGood':'bkDiff'}"><small>Diferencia</small><b>${money(t.gap)}</b></div>`
}
export function bankPage({d,b,mode,company,co,dates,render,save}){
  active=null
  const accounts=b.leaves.filter(a=>a.kind===1)
  const banks=accounts.filter(isBank),others=accounts.filter(a=>!isBank(a))
  if(!accounts.length)return '<section class="card padded">Falta una cuenta de detalle en el activo.</section>'
  const source=co.id+'/'+d.local
  const a=accounts.find(x=>x.code===choices.get(source))||banks.find(x=>x.moves.length)||banks[0]||accounts[0]
  choices.set(source,a.code)
  const reports=d.bankReports||[]
  const saved=reports.find(r=>r.code===a.code&&r.from===dates.from&&r.to===dates.to)
  const prior=previousReport(reports,a.code,dates.from)
  const {rows,zeros}=bankMoves(d.entries,a.code,dates,prior)
  const key=[source,a.code,dates.from,dates.to].join('/')
  const old=drafts.get(key)
  const stale=!!saved&&(saved.changed||saved.bookBalance!==a.balance)
  const s=active={key,a,rows,dates,mode,co,company,saved,stale,source,render,save,
    priorCount:prior?.pending.length||0,writable:d.local&&co.role!=='reader',
    value:text(saved?.closing),marked:new Set(saved?.marked),preview:false,filter:false}
  if(old){
    s.value=old.value
    s.marked=new Set(rows.filter(r=>old.marked.has(r.key)).map(r=>r.key))
    s.filter=old.filter
  }
  const hints=[]
  if(!s.writable)hints.push('Vista de consulta. Podés comparar e imprimir sin guardar.')
  if(!prior&&dates.from.endsWith('-01'))hints.push(noteNoPrior)
  if(s.priorCount)hints.push('Incluye '+openCount(s.priorCount)+' del mes anterior.')
  if(!fullMonth(dates))hints.push('El rango se guarda por separado. Solo los meses completos trasladan pendientes.')
  if(zeros)hints.push('Se omitieron '+zeros+' movimientos de importe cero.')
  if(stale)hints.push('Los libros o los pendientes cambiaron desde que guardaste. Revisá las marcas.')
  if(a.bridge)hints.push('El saldo incluye una diferencia de apertura de FoxPro por '+money(a.bridge)+'.')
  return `<div id="bankPage">
    <section class="card bkPanel">
      <div class="bkSetup">
        <label>Cuenta bancaria<select id="bkAccount">${banks.length?`<optgroup label="Bancos">${option(banks,a)}</optgroup>`:''}
          ${others.length?`<optgroup label="Otras cuentas de activo">${option(others,a)}</optgroup>`:''}</select></label>
        <label>Saldo final del banco (USD)<input id="bkClosing" type="text" inputmode="decimal" autocomplete="off" maxlength="21" placeholder="0.00" value="${esc(s.value)}"></label>
        ${s.writable?'<button class="btn primary" id="bkSave">Guardar conciliación</button>':''}
      </div>
      <div id="bkNumbers" class="bkNumbers" aria-live="polite"></div>
      <div class="bkFoot"><button class="link" data-act="ledger" data-code="${a.code}">Ver libro auxiliar</button><span id="bkState"></span>
        <button class="link" id="bkUndo" hidden>Descartar cambios</button><button class="btn small" id="bkPreview">Ver reporte</button></div>
      <div id="bkError" role="alert"></div>
    </section>
    <section class="card bkWork">
      <div class="bkTools"><div><h2>Movimientos de la cuenta</h2><small>Marcá lo que ya aparece en tu extracto.</small></div>
        <div class="seg"><button id="bkAll" class="btn">Todos</button><button id="bkOpen" class="btn">Pendientes</button></div>
        <button id="bkToggle" class="btn small"></button></div>
      <div class="tablewrap"><table><thead><tr><th>En banco</th><th>Fecha</th><th>Partida</th><th>Concepto</th><th class="num">Entrada</th><th class="num">Salida</th></tr></thead>
        <tbody>${rows.map((r,i)=>rowHtml(r,i,s)).join('')}</tbody></table></div>
      <div id="bkEmpty" class="summary"></div>
      <div class="bkNotes">${hints.map(v=>`<p>${esc(v)}</p>`).join('')}</div>
    </section>
    <section class="card bkPaper"></section>
  </div>`
}

function update(s){
  const t=totals(s),closing=$('#bkClosing')
  const changed=!!(s.value.trim()!==text(s.saved?.closing)||s.marked.size!==(s.saved?.marked.length||0)||s.saved?.marked.some(k=>!s.marked.has(k)))
  if(changed)drafts.set(s.key,{value:s.value,marked:new Set(s.marked),filter:s.filter,writable:s.writable})
  else drafts.delete(s.key)
  const invalid=t.closing===null&&s.value.trim()
  closing.setAttribute('aria-invalid',invalid?'true':'false')
  $('#bkError').textContent=invalid?'Ingresá el saldo con un máximo de dos decimales.':''
  $('#bkNumbers').innerHTML=summary(t)
  const state=changed?(s.writable?'Sin guardar':'Vista previa'):s.stale?'Revisá las marcas':s.saved?'Guardado':''
  $('#bkState').textContent=[state,status(t),'En banco '+t.cleared+' de '+s.rows.length].filter(Boolean).join(' · ')
  $('#bkUndo').hidden=!changed
  $('#bkPreview').textContent=s.preview?'Volver a movimientos':'Ver reporte'
  if(s.writable)$('#bkSave').disabled=t.closing===null||!changed&&!s.stale
  $('#bkToggle').disabled=!s.rows.length
  $('#bkToggle').textContent=s.rows.length&&!t.pending.length?'Desmarcar todos':'Marcar todos'
  $('#bkOpen').textContent='Pendientes ('+t.pending.length+')'
  $('#bkAll').textContent='Todos ('+s.rows.length+')'
  $('#bkOpen').classList.toggle('on',s.filter)
  $('#bkAll').classList.toggle('on',!s.filter)
  $('#bkEmpty').hidden=s.rows.length>0&&(!s.filter||!!t.pending.length)
  $('#bkEmpty').textContent=s.rows.length?'No hay movimientos pendientes.':'Esta cuenta no tiene movimientos en el período.'
  for(const check of s.checks){
    const row=check.closest('tr')
    check.checked=s.marked.has(s.rows[check.dataset.bk].key)
    row.hidden=s.filter&&check.checked
    row.classList.toggle('bkChecked',check.checked)
  }
  $('#bankPage').classList.toggle('bkPreview',s.preview)
  $('.bkPaper').innerHTML=report(s,t)
}
function ready(s){
  if(bankCents(s.value)!==null)return true
  $('#bkError').textContent='Ingresá el saldo final que figura en el extracto. Si es cero, escribí 0.'
  $('#bkClosing').focus()
  return false
}
export function bindBank(){
  const s=active
  if(!s||!$('#bankPage'))return
  s.checks=[...document.querySelectorAll('[data-bk]')]
  $('#bkAccount').onchange=e=>{choices.set(s.source,e.target.value);s.render()}
  $('#bkClosing').oninput=e=>{s.value=e.target.value;update(s)}
  $('#bkClosing').onblur=e=>{
    const n=bankCents(s.value)
    if(n!=null){e.target.value=s.value=text(n);update(s)}
  }
  $('#bkUndo').onclick=()=>{drafts.delete(s.key);s.render()}
  $('#bkAll').onclick=()=>{s.filter=false;update(s)}
  $('#bkOpen').onclick=()=>{s.filter=true;update(s)}
  $('#bkToggle').onclick=()=>{
    s.marked=s.marked.size===s.rows.length?new Set():new Set(s.rows.map(r=>r.key))
    update(s)
  }
  $('#bkPreview').onclick=()=>{if(s.preview||ready(s)){s.preview=!s.preview;update(s)}}
  $('.bkWork').onchange=e=>{
    if(e.target.dataset.bk==null)return
    const key=s.rows[e.target.dataset.bk].key
    if(e.target.checked)s.marked.add(key)
    else s.marked.delete(key)
    update(s)
  }
  if(s.writable)$('#bkSave').onclick=async()=>{
    if(!ready(s))return
    const p={action:'bankReport',code:s.a.code,...s.dates,closing:bankCents(s.value),marked:[...s.marked]}
    try{
      await s.save(p,()=>drafts.delete(s.key))
    }catch(err){if($('#bkError'))$('#bkError').textContent=err.message}
  }
  update(s)
}
export function bankOutput(action){
  const s=active
  if(!s||!$('#bankPage')||!ready(s))return
  if(action==='print')return window.print()
  const blob=auxiliaryFile(bankExportRows(s,totals(s)),action,'Conciliación bancaria')
  const a=document.createElement('a')
  a.download=['Conciliacion-bancaria',s.co.id,s.a.code,s.dates.from,s.dates.to].join('-')+'.'+action
  a.href=URL.createObjectURL(blob)
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
export const unsavedBank=()=>[...drafts.values()].some(s=>s.writable)
