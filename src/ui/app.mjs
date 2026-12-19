import {bankPage,bindBank,bankOutput,unsavedBank} from './conciliacion.mjs'
import {navigation,titles,isReportPage,voucherBands,auxPrefs,auxiliaryReport,auxiliaryFile,reportSheet,auxiliaryRows,t12Report,t12Rows,cashFlowRows,centerIncomeRows,comparingCenters,financialReport,journalReport,ledgerReport,reportPrefs,adminPage,adminDialog,annualDialog,trialReport,trialPrefs,closurePage} from './interfaz.mjs'
let profile,co
import {accountMatches,bindAccount,closePicker,searchableSelect} from './cuentas.mjs'
import {entryGroups,nextNumber,entryRestriction,originalLine,catalogTree,voucherBatch,twelveMonths,selectDates,auditByDate,displayRange,lastDay,validateDates,months,period as buildPeriod,kinds,cents,book,ref,sum,outstanding,difference} from '../domain/modelo.mjs'
import {icon as ic} from './iconos.mjs'

const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money=n=>usd.format(n/100)
const amt=n=>n?money(n):'<span class="muted">—</span>'
const date=s=>s.split('-').reverse().join('/')
const opts=(obj,selected)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${String(selected)===k?'selected':''}>${esc(v)}</option>`).join('')
const index=(items,key,fn)=>Object.fromEntries(items.map(x=>[x[key],fn(x)]))
const btn=(action,label,icon='',style='',attr='')=>`<button type="button" class="btn ${style}" data-act="${action}" ${attr}>${icon?ic(icon):''}${label}</button>`
const tag=(closed)=>`<span class="tag ${closed?'grey':''}">${closed?ic('lock',14):'<i></i>'}Mes ${closed?'cerrado':'abierto'}</span>`

let reportsOpen=false
let year=2026,m=12,local=true,types={},selectedCheck='leaf',data,b,page='home',center='',code='1101',span=12,report='income',filter='',kind='',timer,request=0,busy=false
const modal=$('#modal')
const currentName=()=>co.name
const period=m=>buildPeriod(year,m)
const mode=()=>local?'Libros locales':'FoxPro · Solo lectura'
const enabled=()=>data.periods.filter(p=>p.active).map(p=>p.month)
const closed=()=>!!data.periods[m-1].closed
const monthName=()=>months[m-1]+' '+year
const actions=(print=true)=>btn('csv','CSV','download')+(print?btn('print','Imprimir','printer'):'')
const create=()=>co.role==='reader'?'':!local?btn('work','Libros locales','copy','primary'):(closed()||data.periods[m-1].blockedBy)?btn('periods','Ver cierres','lock'):btn('new','Nueva partida','plus','primary')

// Los libros de trabajo conservan un único mes. Una vista de rango solo sirve para consulta.
const datedPages=new Set(['journal','ledger','auxiliary','trial','reports','t12','entries','accounts','audit','bank'])
const supportsDates=()=>datedPages.has(page)
let selection=null,draft=null,trail=[]
const view=()=>selection?.doc||(page==='t12'&&rolling?.doc)||data
const range=()=>selection?.dates
const firstOfYear=()=>period(enabled()[0])+'-01'
function defaultDates(){
  if(page==='t12'&&view().range)return view().range
  if(page==='audit')return {from:year+'-01-01',to:year+'-12-31'}
  const accumulated=page==='reports'&&report!=='balance'&&!reportPrefs.monthly
  return {from:accumulated?firstOfYear():period(m)+'-01',to:lastDay(year,m)}
}
function resetDates(){
  selection=null;draft=null;trail=[]
}
function readDates(form){
  const iso=s=>{
    const v=s.trim()
    const parts=v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/)||v.match(/^(\d{2})(\d{2})(\d{4})$/)
    return parts?parts[3]+'-'+parts[2].padStart(2,'0')+'-'+parts[1].padStart(2,'0'):v
  }
  return {from:iso(form.elements.from.value),to:iso(form.elements.to.value)}
}
function dateInput(key,title,iso){
  const standard=/^\d{4}-\d{2}-\d{2}$/.test(iso)
  return `<div class="dateInput">
    <label for="date-${key}">${title}</label>
    <div class="dateEntry"><input id="date-${key}" name="${key}" required maxlength="10" autocomplete="off" inputmode="numeric" placeholder="dd/mm/aaaa" value="${esc(standard?date(iso):iso)}">
     <span class="datePicker">${ic('calendar',16)}<input type="date" data-day="${key}" aria-label="Calendario ${title.toLowerCase()}" value="${standard?iso:''}"></span>
    </div>
  </div>`
}
function editDates(input){
  const form=input.form
  const key=input.dataset.day
  if(key)form.elements[key].value=input.value?date(input.value):''
  draft=readDates(form)
  if(!key){
    const picker=form.querySelector('[data-day="'+input.name+'"]')
    if(picker)picker.value=/^\d{4}-\d{2}-\d{2}$/.test(draft[input.name])?draft[input.name]:''
  }
  const applied=range()||defaultDates()
  if(draft.from===applied.from&&draft.to===applied.to)draft=null
  rangeMessage(draft?'Fechas sin aplicar.':'')
}
function periodBar(){
  if(!supportsDates())return ''
  const dates=draft||range()||defaultDates()
  const tip=page==='reports'&&report==='balance'?'Saldos al '+date((range()||defaultDates()).to):
    page==='audit'?'Por fecha de registro':page==='accounts'?'Saldos a la fecha final':''
  const back=trail.at(-1)
  return `${back?`<button class="backReport" data-act="backReport">${ic('left',16)} Volver a ${esc(back.label)}</button>`:''}
    <form id="dateForm" class="dateBar" novalidate>
      ${dateInput('from','Desde',dates.from)}${dateInput('to','Hasta',dates.to)}
      <button class="btn primary" type="submit">Aplicar</button>
      <div class="dateShortcuts">
        ${page==='audit'?btn('resetDates','Por ejercicio','','small'):btn('resetDates',page==='t12'?'Últimos 12 meses':'Mes','','small')+btn('quarter','Trimestre','','small')+btn('fullYear','Año','','small')}
      </div>
      <small class="dateHint">${tip}</small>
      <span id="rangeError" role="status" aria-live="polite">${draft?'Fechas sin aplicar.':''}</span>
    </form>`
}
function rangeMessage(s){
  const node=$('#rangeError')
  if(node)node.textContent=s
  else toast(s)
}
async function applyDates(dates){
  if(busy)return false
  const {from,to}=dates
  const audit=page==='audit'
  busy=true
  try{
    validateDates(from,to)
    const lo=+from.slice(0,4),hi=+to.slice(0,4)
    const years=data.years.filter(y=>audit||y>=lo&&y<=hi)
    if(!audit&&(years[0]!==lo||years.at(-1)!==hi))throw Error('Elegí fechas dentro de los ejercicios disponibles, de '+data.years[0]+' a '+data.years.at(-1)+'.')
    rangeMessage('Consultando libros…')
    $('#shell').inert=true
    const docs=await Promise.all(years.map(y=>api(y)))
    if(audit){
      selection={dates,rows:auditByDate(docs,from,to)}
    }else{
      const doc=selectDates(docs,from,to)
      selection={dates,doc}
      data=docs.at(-1);year=data.year;m=+to.slice(5,7);types=data.types
      if(center&&!Object.hasOwn(doc.centers,center))center=''
      if(!doc.accounts.some(a=>a.code===code))code=doc.accounts[0].code
    }
    draft=null
    render()
    return true
  }catch(err){rangeMessage(err.message);return false}
  finally{busy=false;$('#shell').inert=false}
}
function changePeriod(shortcut){
  if(shortcut==='resetDates'){
    selection=null;draft=null
    if(page==='reports'&&report!=='balance')reportPrefs.monthly=true
    render()
    return
  }
  const first=shortcut==='quarter'?Math.floor((m-1)/3)*3+1:1
  const min=Math.max(first,enabled()[0])
  const max=Math.min(shortcut==='quarter'?first+2:12,enabled().at(-1))
  applyDates({from:period(min)+'-01',to:lastDay(year,max)})
}
async function outputReport(action){
  if(page==='auxiliary'&&$('[data-aux][aria-invalid]'))return $('[data-aux][aria-invalid]').focus()
  if(!modal.open&&draft&&!await applyDates(draft))return
  if(page==='bank'&&!modal.open)return bankOutput(action)
  if(!modal.open&&page==='reports'&&report==='cashflow'&&action!=='print')return exportMatrix(action,'Flujo de efectivo',cashFlowRows(reportContext()))
  if(!modal.open&&page==='reports'&&comparingCenters(report,center)&&action!=='print')return exportMatrix(action,'ER por centro de costo',centerIncomeRows(reportContext()))
  if(page==='t12'&&!modal.open){
    if(!view().range)return toast('Esperá a que se cargue el reporte.')
    if(action!=='print')return exportMatrix(action,reportPrefs.t12View==='balance'?'T12 Balance general':'T12',t12Rows(t12Context()))
  }
  if(action==='batch')return voucherDialog()
  if(page==='auxiliary'){
    if($('.invalidAux'))return toast('Revisá las cuentas seleccionadas.')
    if(action!=='print')return exportAux(action)
  }
  if(action==='xlsx'&&!modal.open&&isReportPage(page)){
    const sheet=reportSheet(reportContext(),page,report,code)
    return exportMatrix(action,sheet.title,sheet.rows,sheet)
  }
  if(action==='csv')csv()
  else window.print()
}
document.addEventListener('submit',ev=>{
  if(ev.target.id==='renumberForm'){ev.preventDefault();previewRenumber(ev.target);return}
  if(ev.target.id!=='dateForm')return
  ev.preventDefault()
  if(!busy)applyDates(readDates(ev.target))
})
function openAccount(acct,from,to,selectedCenter){
  if(!b.map[acct])return
  if(modal.open)modal.close()
  let periodDoc
  if(page==='t12'){
    const d=view()
    periodDoc=from?selectDates(d.docs,from,to):d
    if(!periodDoc.accounts.some(a=>a.code===acct))return toast('Esta cuenta no figura en el catálogo del mes elegido.')
  }
  const aux=page==='auxiliary'&&auxPrefs.scope==='single'
  if(!aux||acct!==code){
    const label=page==='reports'?(report==='income'?'Estado de resultados':report==='cashflow'?'Flujo de efectivo':'Balance general'):aux?'Auxiliar · '+code:titles[page]
    trail.push({page,report,center,kind,filter,code,selection,data,year,m,scroll:window.scrollY,x:$('.t12Scroll,.centerIncome .printArea')?.scrollLeft,label,prefs:{...reportPrefs},auxPrefs:{...auxPrefs}})
  }
  if(periodDoc){
    selection={dates:periodDoc.range,doc:periodDoc}
    data=periodDoc.docs.at(-1);year=data.year;m=+periodDoc.range.to.slice(5,7);types=data.types
  }
  if(!selection&&page==='reports'&&report!=='balance'&&!reportPrefs.monthly){
    const dates=defaultDates()
    selection={dates,doc:selectDates([data],dates.from,dates.to)}
  }
  if(!supportsDates())center=''
  else if(page==='reports'&&selectedCenter!==undefined)center=selectedCenter
  draft=null
  auxPrefs.scope='single';auxPrefs.filename='';code=acct;page='auxiliary';reportsOpen=true;render();window.scrollTo(0,0)
}
function backReport(){
  const prev=trail.pop()
  if(!prev)return
  ;({page,report,center,kind,filter,code,selection,data,year,m}=prev)
  reportsOpen=isReportPage(page)
  types=data.types;draft=null
  Object.assign(reportPrefs,prev.prefs);Object.assign(auxPrefs,prev.auxPrefs)
  render();window.scrollTo(0,prev.scroll)
  const scroller=$('.t12Scroll,.centerIncome .printArea')
  if(prev.x&&scroller)scroller.scrollLeft=prev.x
}

const printHead=()=>`<div class="printHead">Loto Pharelio · ${esc(currentName())} · ${range()?displayRange(range()):monthName()} · ${mode()} · USD</div>`
function toast(msg){
  const t=$('#toast')
  t.textContent=msg;t.classList.add('show')
  clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),3700)
}
async function call(path,payload){
  const response=await fetch('/api'+path,{cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})})
  if(response.status===401){lock();throw Error('La sesión terminó.')}
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'No se completó la operación.')
  return result
}
function lock(){
  profile=null
  location.replace('/')
}
export async function start(current){
  profile=current
  const c=profile.companies[0]
  if(!c)throw Error('Sin empresas asignadas.')
  await load(c.initial,true,c.id)
}
const api=(yr,payload,edit=local,company=co.id)=>call('/libros/'+company+'/'+(edit?'local':'fox')+'/'+yr,payload)
async function load(yr=year,edit=local,company=co.id){
  const id=++request
  busy=true
  try{
    const next=await api(yr,null,edit,company)
    if(id!==request)return
    if(year!==yr||local!==edit||co?.id!==company){center='';kind='';filter=''}
    if(local!==edit||co?.id!==company)t12Trees=emptyTrees()
    if(co?.id!==company){
      reportPrefs.incomeView='consolidated';catalog.selected='';catalog.folded.clear();page='home';reportsOpen=false;code='1101'
      m=next.hasFox?(next.entries.at(-1)?.month||12):12
      trialPrefs.depth='all';Object.assign(auxPrefs,{scope:'single',last:'',includeIdle:false,filename:''})
    }
    co=profile.companies.find(c=>c.id===company)
    resetDates()
    rolling=null
    data=next;year=yr;local=edit;types=data.types
    if(!data.periods[m-1]?.active)m=enabled().at(-1)
    if(!data.accounts.some(a=>a.code===code))code=data.accounts[0].code
    render()
  }catch(err){
    if(!data)$('#shell').innerHTML=`<div class="loading">No se pudo abrir Loto Pharelio. ${btn('reloadApp','Reintentar')}</div>`
    else toast(err.message)
  }finally{if(request===id)busy=false}
}
async function manage(form){
  const payload=Object.fromEntries(new FormData(form))
  if(payload.confirm!==undefined&&payload.confirm!==payload.password)throw Error('Las contraseñas no coinciden.')
  const access=Object.fromEntries(profile.companies.map(c=>[c.id,payload['grant-'+c.id]]))
  const result=await call('/administrar',{...payload,year:Number(payload.year),enabled:payload.enabled==='on',action:form.dataset.manage,access})
  if(result.logout)return lock()
  form.reset();modal.close();modal.innerHTML=''
  profile=await call('/perfil')
  if(result.id)await load(payload.year*1,true,result.id)
  else render()
  toast('Cambios guardados.')
}
function admin(){return adminPage(profile,co,{btn,table})}
// El corte automático de T12 pertenece solo a este reporte. No cambia
// el mes de trabajo ni el rango explícito que comparten los informes.
let rolling=null
const emptyTrees=()=>({income:{byCode:new Map()},balance:{byCode:new Map()}})
let t12Trees=emptyTrees()
function t12Context(){
  return {...reportContext(),t12View:reportPrefs.t12View,t12Tree:t12Trees[reportPrefs.t12View]}
}
function changeT12Tree(el){
  const {act,code}=el.dataset
  if(act==='t12Toggle')t12Trees[reportPrefs.t12View].byCode.set(code,el.getAttribute('aria-expanded')!=='true')
  else t12Trees[reportPrefs.t12View]={all:act==='t12Expand',byCode:new Map()}
  const x=$('.t12Scroll').scrollLeft
  $('.card.t12').outerHTML=t12()
  $('.t12Scroll').scrollLeft=x
  const focus=$$('.t12 [data-act="'+act+'"]').find(button=>button.dataset.code===code)
  focus?.focus({preventScroll:true})
}
function prepareT12(){
  if(rolling?.base===data&&rolling.month===m)return
  const state={base:data,month:m}
  rolling=state
  function finish(previous){
    try{state.doc=twelveMonths(previous?[previous,state.base]:[state.base],state.month)}
    catch(err){state.error=err.message}
  }
  if(m===12||!data.years.includes(year-1))return finish()
  api(year-1).then(finish,err=>{state.error=err.message}).then(()=>{
    if(rolling===state&&page==='t12'&&!selection&&data===state.base&&m===state.month)render()
  })
}
function t12(){
  if(view().range)return t12Report(t12Context(),!selection)
  if(rolling.error)return `<div class="warningBox">${esc(rolling.error)} ${btn('retryT12','Volver a consultar')}</div>`
  return '<div class="loading" role="status">Consultando el ejercicio anterior…</div>'
}
function exportMatrix(format,title,rows,sheet){
  const {from,to}=view().range||defaultDates()
  const a=document.createElement('a')
  a.download=[co.id,local?'local':'fox',title.replaceAll(' ','-'),from,to].join('-')+'.'+format
  a.href=URL.createObjectURL(auxiliaryFile(rows,format,title,sheet))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function render(){
  closePicker()
  if(page==='t12'&&!selection){
    prepareT12()
    if(rolling.doc&&center&&!Object.hasOwn(rolling.doc.centers,center))center=''
  }
  const waiting=page==='t12'&&!view().range
  b=book(view(),m,center)
  document.body.classList.toggle('trialPrint',['trial','reports','journal','ledger','auxiliary','bank','t12'].includes(page))
  document.title=titles[page]+' · '+currentName()+' · Loto Pharelio V2'
  const yearMenu=opts(Object.fromEntries(data.years.map(y=>[y,y])),year)
  const monthMenu=opts(Object.fromEntries(enabled().map(i=>[i,months[i-1]])),m)
  const companyMenu=opts(index(profile.companies,'id',c=>c.name),co.id)
  const showFox=data.hasFox||co.fox
  const matrixOutput=page==='bank'||(isReportPage(page)&&page!=='auxiliary')
  const mainActions=waiting?'':page==='accounts'?btn('account','Agregar cuenta','plus','primary',catalogRestriction()?'disabled':''):matrixOutput?btn('xlsx','Excel','download')+btn('csv','CSV')+btn('print','Imprimir','printer'):page==='auxiliary'?btn('xlsx','Excel','download')+btn('txt','TXT')+btn('csv','CSV')+btn('print','Imprimir','printer','primary'):range()&&['entries','accounts'].includes(page)?'':['home','entries'].includes(page)?create():['periods','checks','accounts','admin','renumber'].includes(page)?'':actions()
  $('#shell').innerHTML=`<aside id="side">
  <div class="brand"><img src="/logo.svg#llama" width="51" height="51" alt=""><div class="brandType">Loto Pharelio <span class="ver">V2</span><small>Contabilidad para empresas</small></div></div>
  ${navigation(page,profile.master,data.hasFox,reportsOpen)}
  <div class="sidefoot"><button class="nav" data-act="logout">${ic('lock',18)} Cerrar sesión</button>
  <div class="local"><i></i><div>${esc(profile.name)}<small>${profile.master?'Usuario maestro':co.role==='reader'?'Consulta':'Registro'} · ${profile.cloud?'Nube':'Local'}</small></div></div></div></aside>
  <div id="shade" data-act="menu"></div>
  <div class="main"><header><button class="icon menu" data-act="menu" aria-label="Menú">${ic('menu',23)}</button>
  <div class="pick company"><span class="building">${ic('building',19)}</span><strong>${esc(currentName())}</strong>${ic('chev',15)}<select id="company" aria-label="Empresa">${companyMenu}</select></div>
  <div class="right">${showFox?`<button class="demo switch" data-act="switch" title="Cambiar entre FoxPro y libros locales">${ic(local?'copy':'lock',15)} ${mode()} ${ic('undo',13)}</button><span class="sep"></span>`:''}
  ${range()?`<div class="period rangePill">${ic('calendar',16)} ${displayRange(range())} <button data-act="resetDates" title="Quitar rango" aria-label="Quitar rango">${ic('x',16)}</button></div>`:`<div class="period"><button class="icon" data-act="prev" aria-label="Mes anterior" ${m===enabled()[0]?'disabled':''}>${ic('left',17)}</button>
  <div class="pick">${ic('calendar',17)}${months[m-1]}${ic('chev',14)}<select id="month" aria-label="Mes">${monthMenu}</select></div>
  <div class="pick year">${year}${ic('chev',14)}<select id="year" aria-label="Ejercicio">${yearMenu}</select></div>
  <button class="icon" data-act="next" aria-label="Mes siguiente" ${m===enabled().at(-1)?'disabled':''}>${ic('right',17)}</button></div>`}</div>
  </header><main>${printHead()}<div class="heading"><div class="title"><h1>${page==='home'?'Resumen contable':titles[page]}</h1>${!range()&&!['accounts','periods','audit','admin','renumber','t12'].includes(page)?tag(closed()):''}</div>
  <div class="toolbar">${page==='entries'&&canAddType()?btn('types','Tipos de comprobante','layers'):''}${mainActions}</div></div>
  ${waiting?'':notice()+periodBar()}${ {home,entries,accounts,renumber,journal,ledger,auxiliary,trial,reports,t12,bank,periods,audit,checks,admin}[page]()}</main></div>`
  if(page==='bank'){
    bindBank()
    searchableSelect($('#bkAccount'),'Cuenta bancaria')
  }
  if(page==='ledger')searchableSelect($('#code'),'Cuenta')
  if(page==='auxiliary')for(const input of $$('[data-aux]')){
    bindAccount(input,b.accounts,input.dataset.aux==='first'?code:auxPrefs.last,{draft:a=>updateAux(input,a)})
  }
}
function go(target){
  if(target==='renumber'&&!profile.master)return
  const preserveCenter=(range()||target==='t12'&&page==='reports')&&['journal','trial','ledger','auxiliary','entries','reports','t12'].includes(target)&&!(target==='reports'&&report!=='income')
  if(!supportsDates()||!datedPages.has(target)||target==='audit'||page==='audit')resetDates()
  else {draft=null;trail=[]}
  if(target==='ledger')reportPrefs.ledger='general'
  reportsOpen=isReportPage(target)
  page=target;if(!preserveCenter)center='';kind='';filter=''
  render();window.scrollTo(0,0)
}
function notice(){
  if(page==='admin'||page==='renumber'||page==='bank')return ''
  if(range()||page==='t12')return view().unresolved&&page!=='audit'?`<div class="warningBox">${view().unresolved} partida(s) con diferencia dentro del período.</div>`:''
  const count=data.issues.filter(r=>r.month===m&&r.center==='all'&&b.map[r.code].leaf).length
  const block=data.periods[m-1].blockedBy
  const label=local?'Arrastre automático entre meses y ejercicios'+(data.hasFox?' · FoxPro intacto':''):'Importación del '+new Date(data.imported).toLocaleDateString('es-SV')+' · Sin sincronización automática'
  return `<div class="strip ${count?'warn':''}"><span>${label}</span>
   ${!data.hasFox||page==='checks'?'':`<button class="link" data-act="go" data-page="checks">${count?count+' aperturas distintas en FoxPro':'Ver conciliación'} ${ic('right',14)}</button>`}</div>
   ${data.unresolved?`<div class="warningBox"><button data-act="periods">${data.unresolved} partida(s) con diferencia en ${year}. Revisar antes de cerrar →</button></div>`:''}
   ${block&&!closed()&&page!=='periods'?`<div class="warningBox">El cierre de ${block} protege los saldos de este mes. Reabrí ese período para registrar cambios.</div>`:''}`
}
const colors=['#149a87','#9284dc','#edaf57','#608bd1','#df817d','#65b4bd']
function stat(label,key,icon,tone){
  const value=b.current[key],prev=enabled().includes(m-1)?b.prev?.[key]:null
  const pct=prev?100*(value-prev)/Math.abs(prev):null
  const good=key==='expense'?pct<=0:pct>=0
  const nums=b.series.slice(Math.max(0,m-8),m).filter(q=>enabled().includes(q.month)).map(q=>q[key])
  const min=Math.min(...nums),max=Math.max(...nums)
  const pts=nums.map((v,i)=>[2+i*102/(nums.length-1||1),38-33*(v-min)/(max-min||1)])
  const path=pts.map(([x,y],i)=>i===0?'M'+x+','+y:`C${x-8},${pts[i-1][1]} ${x-8},${y} ${x},${y}`).join(' ')
  return `<article class="card stat ${tone}">
    <div class="label"><span class="tile">${ic(icon,18)}</span>${label}</div>
    <div class="number">${money(value)}</div>
    <div class="compare">${pct===null?'Sin comparación anterior':`<b class="${good?'pos':'neg'}">${ic(pct>=0?'up':'down',14)}${Math.abs(pct).toFixed(1)}%</b> vs. ${months[m-2].toLowerCase()}`}</div>
    ${pts.length>1?`<svg class="spark" viewBox="0 0 108 48" aria-hidden="true"><defs><linearGradient id="${key}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${path} L104 48 H2Z" fill="url(#${key})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`:''}
  </article>`
}
function graph(){
  const rows=span===12?b.series:b.series.slice(Math.max(0,m-6),Math.max(m,6))
  const values=rows.flatMap(s=>[s.income,s.expense])
  const size=Math.max(0,...values)-Math.min(0,...values)||100
  const scale=10**Math.floor(Math.log10(size/4))
  const step=Math.max(1,[1,1.5,2,2.5,3,4,5,6,8,10].map(v=>Math.ceil(v*scale)).find(n=>n>=size/4)||1)
  const lo=Math.floor(Math.min(...values,0)/step)*step,hi=Math.ceil(Math.max(...values,1)/step)*step
  const ratio=n=>100*n/(hi-lo)
  let grid=''
  for(let i=lo;i<=hi;i+=step)grid+=`<div class="tick" style="bottom:${ratio(i-lo)}%"><span>${(i/100).toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2}).toLowerCase()}</span></div>`
  const bar=(v,id)=>`<span class="bar ${id}" style="height:${ratio(Math.abs(v))}%;bottom:${ratio(Math.min(v,0)-lo)}%"></span>`
  return `<article class="card graph"><div class="cardtop"><h2>Ingresos y gastos</h2><div class="seg">${[6,12].map(n=>btn('span',n+' meses','',span===n?'on':'','data-val="'+n+'"')).join('')}</div></div>
  <div class="legend"><span><i></i>Ingresos</span><span><i></i>Gastos</span><small>USD</small></div>
  <div class="plot">${grid}<div class="bars">${rows.map((s,j)=>`<button data-act="month" data-val="${s.month}" ${enabled().includes(s.month)?'':'disabled'} class="pair ${m===s.month?'sel':''}" aria-label="${s.name}, ingresos ${money(s.income)}, gastos ${money(s.expense)}">
  ${bar(s.income,'income')}${bar(s.expense,'expense')}<span class="axis">${s.name.slice(0,3)}</span>
  <span class="tip ${j<=1?'first':j>=rows.length-2?'last':''}"><b>${s.name} ${year}</b>Ingresos · ${money(s.income)}<br>Gastos · ${money(s.expense)}</span></button>`).join('')}</div></div></article>`
}
function donut(){
  const groups=b.accounts.filter(a=>a.parent==='4'&&a.delta!==0).sort((a,c)=>c.delta-a.delta)
  const total=b.current.expense,positive=total>0&&groups.every(a=>a.delta>0)
  let off=0
  return `<article class="card donut"><h2>Gastos por categoría</h2>
  ${positive?`<div class="wheel"><svg viewBox="0 0 120 120" aria-hidden="true">${groups.map((a,i)=>{
    const pct=a.delta*100/total, start=off;off+=pct
    return `<circle cx="60" cy="60" r="51" fill="none" pathLength="100" stroke="${colors[i%colors.length]}" stroke-width="14" stroke-dasharray="${Math.max(.01,pct-.65)} 100" stroke-dashoffset="${-start}" />`
  }).join('')}</svg><div><small>Total</small><strong>${money(total)}</strong></div></div>`:`<p class="empty">Gasto neto del mes · ${money(total)}</p>`}
  <div class="categories">${groups.map((a,i)=>`<button data-act="ledger" data-code="${a.code}"><i style="background:${colors[i%colors.length]}"></i><span class="category" title="${esc(a.name)}">${esc(a.name.toLowerCase())}</span><b>${money(a.delta)}</b>${positive?`<span>${(a.delta*100/total).toFixed(1)}%</span>`:''}</button>`).join('')}</div></article>`
}
function home(){
  return `<section class="stats">${stat('Ingresos','income','up','teal')}${stat('Gastos','expense','down','violet')}${stat('Resultado del mes','net','trend','blue')}</section>
  <section class="charts">${graph()}${donut()}</section>
  <section class="card"><div class="cardtop padded"><h2>Últimas partidas</h2><button class="link" data-act="go" data-page="entries">Ver todas ${ic('arrow',16)}</button></div>${list(b.entries.slice(-5).reverse())}</section>`
}
function table(headers,rows,foot='',cls=''){
  return `<div class="tablewrap"><table class="${cls}"><thead><tr>${headers.map(h=>`<th class="${h.startsWith('#')?'num':''}">${h.replace(/^#/,'')}</th>`).join('')}</tr></thead>
  <tbody>${rows||`<tr><td class="empty" colspan="${headers.length}">Sin movimientos para esta selección.</td></tr>`}</tbody>${foot?'<tfoot><tr>'+foot+'</tr></tfoot>':''}</table></div>`
}
const val=n=>`<td class="num">${amt(n)}</td>`
const detailLink=e=>`<button data-act="detail" data-year="${e.date.slice(0,4)}" data-id="${e.id}" class="link ref">${ref(e)}</button>`
const accountLink=a=>`<button class="link" data-act="ledger" data-code="${a.code}">${a.code} · ${esc(a.name)}</button>`
const detailRow=e=>`<tr class="pointer" data-act="detail" data-year="${e.date.slice(0,4)}" data-id="${e.id}">`
function entryBook(yr){
  return selection?.doc?view().docs.find(d=>d.year===yr):data.year===yr?data:null
}
function entryOrigin(e){
  return e.foxId?'Copia local modificada · FoxPro fila '+e.foxId:e.local?'Registro local':'FoxPro · Fila '+e.id
}
function entryButtons(e,compact=false){
  const yr=+e.date.slice(0,4)
  if(entryRestriction(entryBook(yr),e,co.role))return ''
  const attrs=`data-year="${yr}" data-id="${e.id}"`
  const action=(key,label,icon)=>{
    const title=label+' '+ref(e)+' · '+date(e.date)
    return btn(key,compact?`<span>${label}</span>`:label,icon,key==='deleteEntry'?'entryDelete':'entryEdit',
      attrs+` title="${esc(title)}"${compact?` aria-label="${esc(title)}"`:''}`)
  }
  return `<div class="entryActions${compact?' compactActions':''}">${action('editEntry','Modificar','edit')}${action('deleteEntry','Eliminar','trash')}</div>`
}
function entryChange(action,id,yr){
  const doc=entryBook(yr),e=doc?.entries.find(a=>a.id===id)
  const restriction=entryRestriction(doc,e,co.role)
  if(restriction)return toast(restriction)
  if(action==='editEntry')return compose(e,action,doc)
  dialog('Eliminar '+ref(e),`<form data-action="deleteEntry" data-year="${yr}" data-month="${e.month}" data-id="${id}">
    <div class="formbody deleteEntryBody">
      <div><small>${date(e.date)} · ${esc(entryOrigin(e))}</small><p><strong>${esc(e.memo||'Sin concepto')}</strong></p>
      <p>Debe ${money(sum(e.lines,l=>l.debit))} · Haber ${money(sum(e.lines,l=>l.credit))}</p></div>
      <p>Se quitará la partida de los libros locales y se recalcularán los saldos. El correlativo quedará reservado y el historial se conservará en la bitácora.${doc.hasFox?' FoxPro quedará intacto.':''}</p>
      ${field('Motivo de eliminación','<input name="reason" required maxlength="150" autocomplete="off">')}
      <label class="tickbox"><input type="checkbox" name="confirm" value="yes" required>Confirmo que quiero eliminar ${ref(e)} de los libros locales.</label>
    </div><div class="error" role="alert"></div>
    <div class="modalfoot">${btn('exit','Cancelar')}<button class="btn danger catDelete" type="submit">Eliminar partida</button></div>
  </form>`,'',months[e.month-1]+' '+yr)
}
function list(rows){
  const editable=page==='entries'&&local&&co.role==='master'
  return table(['Fecha','Partida','Concepto','Centro de costo','#Debe','#Haber',editable?'Acciones':''],rows.map(e=>{
    const cc=new Set(e.lines.map(l=>l.center))
    return `${detailRow(e)}<td>${date(e.date)}</td><td>${detailLink(e)}</td><td class="memo">${esc(e.memo)} ${outstanding(e)?'<small class="flag neg">Descuadrada</small>':e.reversedBy?'<small class="flag">Revertida</small>':''}</td><td>${cc.size===1?esc(view().centers[e.lines[0].center]):'Varios'}</td>${val(sum(e.lines,l=>l.debit))}${val(sum(e.lines,l=>l.credit))}<td class="muted entryTools">${(editable&&entryButtons(e,true))||ic('right',16)}</td></tr>`
  }).join(''),'','entryList')
}
const ccFilter=()=>`<select aria-label="Centro de costo" id="center">${opts({'':'Todos los centros',...view().centers},center)}</select>`
const search=placeholder=>`<label class="search">${ic('search',17)}<input id="query" type="search" value="${esc(filter)}" aria-label="Buscar" placeholder="${placeholder}"></label>`
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function matchingEntries(){
  const query=norm(filter.trim())
  if(!query)return b.entries
  return b.entries.filter(e=>norm([ref(e),view().types[e.type],e.memo,e.date,date(e.date),...e.lines.map(l=>l.code+' '+b.map[l.code].name+' '+l.note)].join(' ')).includes(query))
}
function entryResults(groups){
  const rows=groups.get(kind).slice().reverse()
  return list(rows)+`<div class="summary" role="status">${rows.length} ${rows.length===1?'partida':'partidas'} · Importe completo de los comprobantes seleccionados</div>`
}
function refreshEntries(){
  const groups=entryGroups(view().types,matchingEntries())
  for(const button of $$('#typeStrip button')){
    const key=button.dataset.val
    button.setAttribute('aria-pressed',String(key===kind))
    button.querySelector('strong').textContent=groups.get(key).length
  }
  $('#listingType').textContent=kind?view().types[kind]:'Todos los tipos'
  $('#results').innerHTML=entryResults(groups)
}
const canAddType=()=>local&&co.role==='master'
function typeDialog(){
  if(!canAddType())return
  const rows=Object.entries(view().types).map(([key,name])=>`<li><b>${esc(key)}</b><span>${esc(name)}</span></li>`).join('')
  dialog('Tipos de comprobante',`<form data-action="addType">
    <div class="formbody">
      <ul class="typeNames" aria-label="Tipos de esta empresa">${rows}</ul>
      <h3>Agregar tipo</h3>
      <div class="newType">
        ${field('Código','<input name="code" maxlength="6" pattern="[a-zA-Z0-9]{1,6}" required autocomplete="off" placeholder="NC" autofocus>')}
        ${field('Nombre','<input name="name" maxlength="60" required autocomplete="off" placeholder="Nota de crédito">')}
      </div>
      <small>Usá de 1 a 6 letras o números. El tipo quedará disponible en todos los ejercicios de esta empresa, con correlativo propio por mes.</small>
    </div>${footer('Agregar tipo')}</form>`,'', 'Configuración')
}
function entries(){
  if(!Object.hasOwn(view().types,kind))kind=''
  const groups=entryGroups(view().types,matchingEntries())
  const cards=[...groups].map(([key,rows])=>{
    const name=key?view().types[key]:'Todas las partidas'
    const title=name===name.toUpperCase()&&name.length>5?name.charAt(0)+name.slice(1).toLowerCase():name
    return `<button type="button" data-act="entryType" data-val="${esc(key)}" aria-pressed="${key===kind}">
      <span class="typeCode">${key?esc(key):ic('layers',17)}</span><strong>${rows.length}</strong>
      <span class="typeTitle">${esc(title)}</span></button>`
  }).join('')
  return `<div id="typeStrip" role="group" aria-label="Partidas por tipo de comprobante">${cards}</div>
  <section class="card"><div class="filters"><span id="listingType">${esc(kind?view().types[kind]:'Todos los tipos')}</span>${search('Partida, concepto o cuenta')}${ccFilter()}${actions(false)}${btn('print','Imprimir listado','printer')}${btn('batch','Imprimir partidas','printer')}</div><div id="results">${entryResults(groups)}</div></section>`
}

const catalog={selected:'',folded:new Set(),rows:[]}

function renumberChoices(query='',selected=''){
  const term=norm(query.replaceAll('*','').trim())
  const matches=accountMatches(b.accounts.filter(a=>a.parent),term)
  return matches.map(a=>`<button type="button" data-act="renumberPick" data-code="${a.code}" aria-pressed="${a.code===selected}">
    <span><b>${a.code}</b><small>${a.leaf?'Detalle':'Agrupadora'}</small></span>
    <span>${esc(a.name)}</span>${ic('right',15)}</button>`).join('')||'<p class="empty">Sin coincidencias.</p>'
}
function renumber(){
  if(!profile.master)return ''
  const reason=catalogRestriction()
  if(reason)return `<section class="card catNotice">${esc(reason)}${!local?btn('work','Libros locales','copy'):''}</section>`
  return `<section class="card rnCard">
    <div class="rnSource">
      <h2>Cuenta actual</h2>
      <label class="search">${ic('search',17)}<input type="search" id="renumberSearch" autocomplete="off" placeholder="Buscar por código o nombre" aria-label="Buscar cuenta actual"></label>
      <div id="renumberOptions">${renumberChoices()}</div>
    </div>
    <div class="rnTarget">
      <div class="rnContext">${ic('lock',15)} Usuario maestro · ${esc(currentName())}</div>
      <h2>Nuevo número</h2>
      <form id="renumberForm" autocomplete="off">
        <input name="code" type="hidden">
        <div id="renumberSelection">Seleccioná la cuenta que querés cambiar.</div>
        <label>Cambiar a<input name="newCode" maxlength="14" required disabled placeholder="Nuevo código" pattern="[0-9A-Z]+"></label>
        <small id="renumberHint">Se conserva la cuenta de acumulación. Los rubros principales tienen números fijos.</small>
        <p>El nuevo código se verá en los libros locales de esta empresa, incluidos los meses anteriores. Los importes y los archivos de FoxPro se conservan.</p>
        <div class="error" role="alert"></div>
        <div class="rnActions">${btn('rnReset','Limpiar')}<button type="submit" class="btn primary" disabled>Revisar cambio ${ic('arrow',16)}</button></div>
      </form>
    </div></section>`
}
function pickRenumber(acct){
  const a=b.map[acct],form=$('#renumberForm')
  if(!form||!profile.master||!a?.parent)return
  for(const button of $$('#renumberOptions button'))button.setAttribute('aria-pressed',button.dataset.code===acct)
  form.elements.code.value=acct
  const next=form.elements.newCode
  next.disabled=false;next.value=acct
  form.querySelector('[type=submit]').disabled=false
  form.querySelector('.error').textContent=''
  $('#renumberSelection').innerHTML=`<b>${a.code} · ${esc(a.name)}</b>
    <small>${a.leaf?'Detalle':'Agrupadora'} · Nivel ${a.level}</small>
    <small>Superior · ${a.parent} · ${esc(b.map[a.parent].name)}</small>`
  $('#renumberHint').textContent='Conservá el prefijo '+a.parent+'. Usá hasta 14 caracteres en total.'+(a.leaf?'':' El prefijo de las subcuentas también cambiará.')
  next.focus();next.setSelectionRange(a.parent.length,acct.length)
}
async function previewRenumber(form){
  const err=form.querySelector('.error')
  if(busy||!profile.master||catalogRestriction())return
  const submit=form.querySelector('[type=submit]')
  busy=true;submit.disabled=true;err.textContent='';$('#shell').inert=true
  try{
    const payload={action:'previewRenumber',code:form.elements.code.value,newCode:form.elements.newCode.value.trim(),month:m,local,revision:data.revision,token:crypto.randomUUID()}
    const preview=await api(year,payload)
    const {from,to,changes,years,movements,entries}=preview
    const rows=changes.map(r=>`<tr><td>${esc(r.code)}</td><td><b>${esc(r.newCode)}</b></td><td class="memo">${esc(r.name)}</td></tr>`).join('')
    dialog('Confirmar cambio de número',`<form data-action="renumber">
      <input type="hidden" name="code" value="${esc(from)}"><input type="hidden" name="newCode" value="${esc(to)}">
      <div class="rnPreview">
        <h2>${esc(from)} &nbsp; → &nbsp; ${esc(to)}</h2>
        <p>${changes.length===1?'Una cuenta':changes.length+' cuentas, incluidas las subcuentas'} · ${entries} ${entries===1?'partida':'partidas'} · ${movements} ${movements===1?'movimiento':'movimientos'}</p>
        <p>Ejercicios de ${esc(currentName())} · ${years.join(', ')}</p>
        <small>El cambio incluye el historial local, incluso períodos cerrados. Se conservan las fechas, los importes y los cierres. La bitácora guardará el número anterior y el nuevo.</small>
      </div>
      ${table(['Número actual','Nuevo número','Descripción'],rows,'','rnChanges')}
      <label class="tickbox rnConfirm"><input type="checkbox" name="confirm" value="yes" required>Confirmo los códigos y los ejercicios indicados.</label>
      ${footer('Confirmar cambio')}</form>`,'wide')
  }catch(e){err.textContent=e.message}
  finally{busy=false;submit.disabled=false;$('#shell').inert=false}
}

function catalogRestriction(){
  if(!local)return 'La consulta de FoxPro es de solo lectura. Para editar, usá Libros locales.'
  if(co.role==='reader')return 'Tu usuario tiene acceso de consulta.'
  if(range())return 'Para modificar el catálogo, volvé a un mes abierto.'
  if(data.annual||data.periods[m-1].blockedBy||closed())return 'Seleccioná un mes abierto sin cierres posteriores para modificar el catálogo.'
  return ''
}
function accounts(){
  const reason=catalogRestriction()
  const notice=reason?`<div class="catNotice">${esc(reason)}${!local?btn('work','Libros locales','copy'):range()?btn('resetDates','Volver al mes'):''}</div>`:''
  return `<section class="card catalogCard">${notice}<div class="filters">${search('Nombre o código')}
    <select id="kind" aria-label="Rubro">${opts({'':'Todos los rubros',...Object.fromEntries(kinds.slice(1).map((v,i)=>[i+1,v]))},kind)}</select>
    <div class="catExpand">${btn('catExpand','Expandir todo')}${btn('catFold','Contraer todo')}</div>${actions()}</div>
    <div id="results">${catalogRows()}</div></section>`
}
function catalogRows(){
  const tree=catalogTree(b,{query:filter,kind,folded:catalog.folded})
  catalog.rows=tree.map(r=>r.a.code)
  if(!tree.length)return '<div class="empty">No hay cuentas que coincidan con la búsqueda.</div>'
  if(!catalog.rows.includes(catalog.selected))catalog.selected=tree.find(r=>filter&&norm(r.a.code+' '+r.a.name).includes(norm(filter)))?.a.code||catalog.rows[0]
  const canEdit=!catalogRestriction()
  const act=(action,i,title,code,disabled=false)=>`<button class="catIcon" type="button" title="${title}" aria-label="${title} ${code}" data-act="${action}" data-code="${code}" ${disabled?'disabled':''}>${ic(i,16)}</button>`
  const rows=tree.map(({a,branch,open})=>{
    const code=a.code
    const toggle=branch?`<button class="catToggle" data-act="catToggle" data-code="${code}" title="${open?'Contraer':'Expandir'} ${code}" aria-expanded="${open}" aria-label="${open?'Contraer':'Expandir'} ${code}" ${filter.trim()?'disabled':''}>${ic(open?'chev':'right',16)}</button>`:'<i class="catDot"></i>'
    return `<tr class="catRow ${a.leaf?'':'catGroup'} ${a.parent?'':'catRoot'}" data-act="catSelect" data-code="${code}" aria-selected="${catalog.selected===code}">
      <td><div class="catCode" style="--depth:${a.level-1}">${toggle}<button class="accountAccess" title="Abrir auxiliar de ${code}" data-act="ledger" data-code="${code}">${code}</button></div></td>
      <td><button type="button" class="catName" data-act="catSelect" data-code="${code}">${esc(a.name)}</button></td>
      <td class="catLevel">${a.level}</td><td><span class="catKind">${a.leaf?'Detalle':'Agrupadora'}</span></td>${val(a.balance)}
      <td class="catTools"><div>${!a.leaf&&canEdit?act('account','plus','Agregar subcuenta de',code):''}${canEdit?act('editAccount','edit','Modificar',code)+act('deleteAccount','trash','Eliminar',code):''}${act('catBalances','calendar','Saldos mensuales de',code,!!range())}${act('ledger','ledger','Movimientos de',code)}</div></td></tr>`
  }).join('')
  return `<div class="catBar">${catalogBar()}</div>`+table(['Código','Descripción','Nivel','Tipo',range()?'#Saldo al corte':'#Saldo al mes','Acciones'],rows,'','catTree')+
    `<div class="summary">${tree.length} de ${b.accounts.length} cuentas visibles · Solo las cuentas de detalle permiten registrar movimientos.</div>`
}
function catalogBar(){
  const pos=catalog.rows.indexOf(catalog.selected),a=b.map[catalog.selected]
  const text=kinds[a.kind]+' · Nivel '+a.level+(a.cost?' · Con centro de costo':'')
  const click=(act,name,i,disabled=false)=>btn(act,name,i,'small',`data-code="${a.code}" ${disabled?'disabled':''}`)
  return `<div class="catCurrent"><div class="catStep">${btn('catPrev','','left','small','aria-label="Cuenta anterior" '+(pos<=0?'disabled':''))}${btn('catNext','','right','small','aria-label="Cuenta siguiente" '+(pos===catalog.rows.length-1?'disabled':''))}</div>
    <div><strong>${a.code} · ${esc(a.name)}</strong><small>${text}</small></div></div>
    <div class="catButtons">${click('editAccount','Modificar','edit',!!catalogRestriction())}${click('deleteAccount','Eliminar','trash',!!catalogRestriction())}
    ${click('catBalances','Saldos mensuales','calendar',!!range())}${click('ledger','Movimientos','ledger')}</div>`
}
function selectCatalog(acct,scroll=false){
  if(!catalog.rows.includes(acct)||!$('.catBar'))return
  catalog.selected=acct
  $('.catBar').innerHTML=catalogBar()
  const selected=$('.catRow[aria-selected="true"]')
  if(selected)selected.setAttribute('aria-selected','false')
  const row=$('.catRow[data-code="'+acct+'"]')
  row.setAttribute('aria-selected','true')
  if(scroll)row.scrollIntoView({block:'nearest'})
}
function monthlyBalances(acct){
  if(range())return
  const a=b.map[acct]
  const rows=enabled().map(month=>{
    const r=book(data,month).map[acct]
    return `<tr><td>${months[month-1]}</td>${val(r.opening)}${val(r.debit)}${val(r.credit)}${val(r.delta)}${val(r.balance)}</tr>`
  }).join('')
  dialog('Saldos mensuales',`<div class="padded"><b>${acct} · ${esc(a.name)}</b></div>
   ${table(['Mes','#Saldo anterior','#Cargos','#Abonos','#Variación','#Saldo final'],rows)}
   <div class="modalfoot">${btn('exit','Volver')}${btn('ledger','Movimientos de '+months[m-1],'ledger','primary','data-code="'+acct+'"')}</div>`,'wide',year)
}

function reportContext(){
  return {d:view(),b,m,center,mode:mode(),ccFilter,template:co.template,company:co.reportName||co.name}
}

function auxOptions(){return {...auxPrefs,first:code}}
function auxiliary(){
  if(!b.map[auxPrefs.last])auxPrefs.last=b.leaves.at(-1)?.code||b.accounts.at(-1).code
  return auxiliaryReport(reportContext(),auxOptions())
}

// Consulta de catálogo con el atajo * de CGRMOV01.
function browseAux(key){
  const isCenter=key==='center'
  const items=isCenter?[{code:'',name:'Todos los centros'},...Object.entries(view().centers).map(([code,name])=>({code,name}))]:b.accounts
  const label=isCenter?'Centro de costo':auxPrefs.scope==='single'?'Cuenta':key==='first'?'Cuenta inicial':'Cuenta final'
  dialog(label,`<div class="auxBrowse"><label class="search">${ic('search',17)}<input type="search" id="auxSearch" placeholder="Buscar por código o nombre" aria-label="Buscar por código o nombre" autocomplete="off" autofocus></label>
    <div id="auxOptions"></div></div>`,'',range()?displayRange(range()):monthName())
  const list=$('#auxOptions'),query=$('#auxSearch')
  function show(){
    const search=norm(query.value.trim()).replaceAll('*','')
    const options=accountMatches(items,search)
    list.innerHTML=options.map(a=>`<button type="button" data-act="auxPick" data-key="${key}" data-code="${esc(a.code)}"><b>${esc(a.code)}</b><span>${esc(a.name)}</span></button>`).join('')||'<p class="quiet">Sin coincidencias.</p>'
    list.scrollTop=0
  }
  query.addEventListener('input',show)
  query.addEventListener('keydown',ev=>{
    if(ev.key==='Enter'){ev.preventDefault();list.querySelector('button')?.click()}
  })
  show();query.focus()
}

function updateAux(input,a){
  const issue=$('.auxIssue')
  if(a){
    if(input.dataset.aux==='first')code=a.code
    else auxPrefs.last=a.code
  }
  const ok=a&&!$('[data-aux][aria-invalid]')
  issue.textContent=ok?'':'Elegí una cuenta del catálogo por código o nombre.'
  const panel=$('.auxReport')
  const t=document.createElement('template')
  if(ok)t.innerHTML=auxiliary()
  panel.classList.toggle('invalidAux',!ok||!!t.content.querySelector('.invalidAux'))
  panel.querySelector('.summary')?.remove()
  panel.querySelector('.printArea').innerHTML=t.content.querySelector('.printArea')?.innerHTML||''
  const summary=t.content.querySelector('.summary')
  if(summary)panel.append(summary)
}
function exportAux(format){
  const blob=auxiliaryFile(auxiliaryRows(reportContext(),auxOptions()),format)
  const file=auxPrefs.filename.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g,'_').replace(/\.(xlsx?|csv|txt)$/i,'').replace(/[. ]+$/,'')
  const scope=auxPrefs.scope==='all'?'todas':code+(auxPrefs.scope==='range'?'-'+auxPrefs.last:'')
  const dates=range()||defaultDates()
  const a=document.createElement('a')
  a.download=(file||[co.id,local?'local':'fox','auxiliar',scope,dates.from,dates.to].join('-'))+'.'+format
  a.href=URL.createObjectURL(blob)
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function journal(){return journalReport(reportContext())}
function ledger(){return ledgerReport(reportContext(),code)}
function trial(){return trialReport(b,view(),m,center,mode(),{ccFilter})}
function reports(){return financialReport(reportContext(),report)}
function periods(){return closurePage(data,profile.master&&local,{table,tag,val,btn,detailLink})}
function bank(){
  return bankPage({...reportContext(),co,dates:range()||defaultDates(),render,save:saveBank})
}
async function saveBank(payload,done){
  if(busy)return
  if(draft)throw Error('Aplicá primero las fechas y revisá los movimientos del período.')
  const dates=range()
  busy=true;$('#shell').inert=true
  try{
    await api(year,{...payload,local,month:m,revision:data.revision,token:crypto.randomUUID()})
    done()
  }finally{busy=false;$('#shell').inert=false}
  if(dates)await applyDates(dates)
  else await load(year)
  toast('Conciliación bancaria guardada')
}
window.addEventListener('beforeunload',ev=>{
  if(profile&&unsavedBank()){ev.preventDefault();ev.returnValue=true}
})
function checks(){
  if(!data.hasFox)return '<section class="card padded">Este ejercicio se creó en Loto Pharelio y no tiene importación de FoxPro.</section>'
  const t=data.total,meta=data.manifest
  const a=data.issues.filter(r=>r.month===m)
  const details=a.filter(r=>r.center==='all'&&b.map[r.code].leaf)
  const issues=a.filter(r=>selectedCheck==='cc'?r.center!=='all':r.center==='all'&&(selectedCheck==='all'||b.map[r.code].leaf))
  const fox=data.entries.filter(e=>e.month===m&&!e.local)
  const odd=fox.flatMap(e=>e.lines.filter(l=>l.date!==e.date||(!l.debit&&!l.credit)).map(l=>({e,l})))
  const issuesView=table(['Cuenta','Centro','#Cierre anterior','#Apertura FoxPro','#Diferencia'],issues.map(r=>`<tr><td>${accountLink(b.map[r.code])}</td><td>${r.center==='all'?'Consolidado':esc(data.centers[r.center])}</td>${val(r.prior)}${val(r.opening)}${val(r.opening-r.prior)}</tr>`).join(''))
  const spare=t.spare||[]
  const differences=spare.filter(p=>p.differences)
  const ym=p=>p.ym.slice(4)+'/'+p.ym.slice(0,4)
  return `<section class="card auditBox"><h2>Importación de ${esc(currentName())}</h2><p>${new Date(data.imported).toLocaleString('es-SV')} · ${t.months} meses con partidas · ${t.accounts} cuentas · ${t.centers} centros de costo${t.lastEntry?' · Última partida del histórico '+date(t.lastEntry):''}</p>
  <p>Las ${t.entries} partidas activas cuadran. Se cotejaron ${t.lines.toLocaleString('en-US')} líneas con ${t.matched.toLocaleString('en-US')} saldos de cuenta y ${t.matchedCC.toLocaleString('en-US')} por centro. Los cargos, abonos y saldos finales coinciden al centavo usando las aperturas guardadas. Esta revisión corresponde a la última importación de FoxPro.</p>
  <details><summary>Origen y registros excluidos</summary>
  ${table(['Tabla','Registros','Marcados como borrados','Activos'],meta.map(r=>`<tr><td>${esc(r.file)}</td><td>${r.records}</td><td>${r.deleted}</td><td>${r.active}</td></tr>`).join(''))}
  ${t.intermediate?`<p>También se verificaron ${t.intermediate} meses intermedios con saldos y sin partidas.</p>`:''}
  ${spare.length?`<p>Se conservaron para revisión los saldos sin partidas fuera del intervalo importado (${spare.map(ym).join(', ')}).</p>`:''}
  ${differences.length?`<p>Cuentas con diferencias entre los saldos por centro y el consolidado en esos meses · ${differences.map(p=>ym(p)+' ('+p.differences+')').join(', ')}</p>`:''}</details></section>
  <section class="card"><div class="auditBox"><h2>Arrastre de saldos · ${monthName()}</h2>
  <p>${details.length?details.length+' cuentas de detalle con una apertura distinta del cierre anterior.':'Sin diferencias de apertura en cuentas de detalle.'} Esta tabla compara la apertura de FoxPro con su cierre del mes anterior. En los libros locales cada apertura se recalcula desde el cierre anterior, también al cambiar de año.</p>
  <div class="seg">${[['leaf','Detalle'],['all','Todos los niveles'],['cc','Por centro']].map(([v,name])=>btn('checktab',name,'',selectedCheck===v?'on':'','data-val="'+v+'"')).join('')}</div></div>
  ${issues.length?issuesView:'<div class="summary">Sin diferencias en esta selección.</div>'}</section>
  <section class="card"><div class="auditBox"><h2>Revisión del detalle · ${monthName()}</h2>
  <p>En todo el histórico hay ${t.dates} líneas con una fecha distinta a la de su partida, ${t.zeros} líneas en cero y ${t.emptyMemo} ${t.emptyMemo===1?'partida':'partidas'} sin concepto. Se conservan los registros y ambas fechas. Los libros se ordenan por la fecha de la partida.</p></div>
  ${odd.length?table(['Partida','Cuenta','Fecha de partida','Fecha de línea','Observación'],odd.map(({e,l})=>`<tr><td>${detailLink(e)}</td><td>${l.code}</td><td>${date(e.date)}</td><td>${date(l.date)}</td><td>${l.date!==e.date?'Fecha distinta':'Sin importe'}</td></tr>`).join('')):''}
  ${fox.filter(e=>!e.memo).map(e=>`<div class="summary">Sin concepto · ${detailLink(e)}</div>`).join('')}</section>`
}
function audit(){
  const rows=selection?.rows||data.audit
  return `<section class="card"><div class="padded quiet">Historial de operaciones de ${esc(currentName())} · ${range()?displayRange(range()):year} · Hora local</div>${table(['Fecha y hora','Usuario','Período','Operación','Detalle'],rows.map(r=>`<tr><td>${new Date(r.time).toLocaleString('es-SV')}</td><td>${esc(r.actor)}</td><td>${months[r.month-1]||'Ejercicio'} ${r.year||year}</td><td>${esc(r.action)}</td><td class="memo">${esc(r.detail)}</td></tr>`).join(''))}</section>`
}
function dialog(title,html,cls='',stamp=monthName()){
  closePicker()
  modal.className=cls
  modal.innerHTML=`<div class="modalhead"><div><small>${esc(currentName())} · ${stamp} · ${mode()}</small><h2 id="dialogTitle">${title}</h2></div><button class="icon" data-act="exit" aria-label="Cerrar">${ic('x',22)}</button></div>${html}`
  searchableSelect($('#modal select[name="target"]'),'Cuenta de patrimonio')
  searchableSelect($('#modal select#parent'),'Cuenta de acumulación')
  if(!modal.open)modal.showModal()
}

let voucherFormat='legal',includeConcept=true
const voucherFormats={legal:'Legal',prelim:'Preliminar',half:'Papel ½ carta'}
function voucherDialog(single=null){
  voucherFormat='legal';includeConcept=true
  const options=single?'':`<div class="voucherSettings">
    <label class="auxField">Tipo de partida<select id="vType">${opts({'':'Todos los tipos',...view().types},kind)}</select></label>
    <label class="auxField">Núm. inicial<input id="vFirst" inputmode="numeric" maxlength="6" placeholder="Desde el primero"></label>
    <label class="auxField">Núm. final<input id="vLast" inputmode="numeric" maxlength="6" placeholder="Hasta el último"></label></div>`
  const stamp=single?date(single.date):range()?displayRange(range()):monthName()
  const header=single?'Imprimir partida '+esc(ref(single)):'Imprimir partidas'
  dialog(header,`<div class="voucherPanel">${options}
    <div class="voucherSettings"><div class="seg">${Object.entries(voucherFormats).map(([k,label])=>btn('vFormat',label,'',k===voucherFormat?'on':'',`data-val="${k}" aria-pressed="${k===voucherFormat}"`)).join('')}</div>
    <label class="tickbox" id="vCheck"><input type="checkbox" id="vConcept" ${includeConcept?'checked':''}>Incluir concepto de línea</label>
    <div class="vActions">${btn(single?'detail':'exit',single?'Volver':'Cancelar','','',single?`data-year="${single.date.slice(0,4)}" data-id="${single.id}"`:'')}${btn('vPrint','Imprimir','printer','primary')}</div></div>
    <div class="voucherStatus" role="status"></div></div>
    <div id="voucherPages" aria-label="Vista previa"></div>`,'wide vouchers',stamp)
  const ctx=reportContext()
  const source=single?[single]:matchingEntries()
  const notice=[!single&&filter?'Búsqueda «'+filter+'»':'',!single&&center?'Partidas completas del centro '+view().centers[center]:''].filter(Boolean)
  const target=$('#voucherPages')
  const refresh=()=>{
    const status=$('.voucherStatus'),print=$('[data-act="vPrint"]')
    const settings=single?{}:{type:$('#vType').value,first:$('#vFirst').value.trim(),last:$('#vLast').value.trim()}
    for(const btn of $$('[data-act="vFormat"]')){
      const active=btn.dataset.val===voucherFormat
      btn.classList.toggle('on',active);btn.setAttribute('aria-pressed',active)
    }
    $('#vCheck').hidden=voucherFormat==='prelim'
    try{
      const entries=voucherBatch(source,settings)
      if(!entries.length)throw Error('No hay partidas que coincidan con la selección.')
      const count=renderVouchers(target,ctx,entries)
      const pending=entries.filter(e=>difference(e)).length
      status.textContent=[entries.length+' partida'+(entries.length===1?'':'s'),count+' hoja'+(count===1?'':'s'),
        voucherFormat==='half'?'Media carta (8.5 × 5.5 pulg.)':'Carta (8.5 × 11 pulg.)',...notice,
        pending?pending+' con diferencia':''].filter(Boolean).join(' · ')
      status.classList.toggle('bad',pending>0)
      print.disabled=false
    }catch(err){
      target.replaceChildren()
      status.classList.add('bad');status.textContent=err.message;print.disabled=true
    }
  }
  for(const el of $$('.voucherSettings input, .voucherSettings select')){
    el.addEventListener('input',()=>{includeConcept=$('#vConcept').checked;refresh()})
  }
  for(const button of $$('[data-act="vFormat"]')){
    button.addEventListener('click',()=>{voucherFormat=button.dataset.val;refresh()})
  }
  refresh()
  modal.scrollTop=0
}
function renderVouchers(target,ctx,entries){
  const today=new Date().toLocaleDateString('es-SV',{year:'numeric',month:'2-digit',day:'2-digit'})
  const options={format:voucherFormat,concept:includeConcept}
  const models=entries.map(e=>voucherBands(ctx,e,options,today))
  // Primero medir todas las líneas en una sola actualización del documento.
  target.innerHTML=models.map(v=>v.sheet(1,v.html.join(''),v.totals(0,0))).join('')
  const pages=[]
  for(const [i,v] of models.entries()){
    const sheet=target.children[i]
    const height=el=>el?.getBoundingClientRect().height||0
    const footer=height(sheet.querySelector('.vTotal'))
    const room=parseFloat(getComputedStyle(sheet).height)-height(sheet.querySelector('.vHeader'))-height(sheet.querySelector('.vSigs'))-footer-3
    const heights=Array.from(sheet.querySelectorAll('.vLine'),height)
    let pageNo=1,body='',used=0,previous='',debit=0,credit=0
    for(const [k,row] of v.rows.entries()){
      const needed=heights[k]+(row.group?(heights[k+1]||0):0)
      if(body&&used+needed>room){
        pages.push(v.sheet(pageNo++,body,v.carry?v.totals(debit,credit,'PASAN ....'):'',previous))
        previous=v.carry?v.totals(debit,credit,'VIENEN ....'):''
        used=v.carry?footer:0;body=''
      }
      body+=v.html[k];used+=heights[k]
      debit+=row.debit;credit+=row.credit
    }
    pages.push(v.sheet(pageNo,body,v.totals(debit,credit),previous))
  }
  target.innerHTML=pages.join('')
  target.scrollTop=0
  return pages.length
}

// El diálogo nativo se imprime como una única capa en algunos navegadores.
// Para la impresión se usa una copia en el flujo normal del documento.
function clearVoucherPrint(){
  $('#voucherPrint')?.remove();$('#voucherSize')?.remove()
  document.body.classList.remove('printingVoucher')
}
window.addEventListener('beforeprint',()=>{
  clearVoucherPrint()
  if(!modal.open)return
  const preview=$('#voucherPages')
  const single=modal.querySelector('[data-act="voucher"]')
  if(!preview&&!single)return
  const target=document.createElement('div')
  target.id='voucherPrint'
  document.body.append(target)
  if(preview)target.innerHTML=preview.innerHTML
  else{
    const e=lookupEntry(+single.dataset.id,+single.dataset.year)
    if(!e)return clearVoucherPrint()
    voucherFormat='legal';includeConcept=true
    renderVouchers(target,reportContext(),[e])
  }
  const style=document.createElement('style')
  style.id='voucherSize'
  style.textContent='@page{size:'+(voucherFormat==='half'?'8.5in 5.5in':'letter portrait')+';margin:.25in;@bottom-right{content:none}}'
  document.head.append(style)
  document.body.classList.add('printingVoucher')
})
window.addEventListener('afterprint',clearVoucherPrint)
function lookupEntry(id,yr){
  return entryBook(yr)?.entries.find(e=>e.id===id)
}

function entry(id){return data.entries.find(e=>e.id===id)}
function rangeDetail(id,yr){
  const doc=entryBook(yr)
  const e=doc?.entries.find(r=>r.id===id)
  if(!e)return toast('No se encontró la partida del ejercicio.')
  const jump=`data-year="${yr}" data-id="${id}"`
  const related=e.reversal||e.reversedBy
  const refEntry=related&&doc.entries.find(r=>r.id===related)
  const lines=e.lines.map(l=>`<tr><td>${accountLink(b.map[l.code])}</td><td class="memo">${esc(l.note||'—')}${l.date!==e.date?'<br>Fecha de línea · '+date(l.date):''}</td><td>${esc(doc.centers[l.center])}</td>${val(l.debit)}${val(l.credit)}</tr>`).join('')
  dialog('Partida '+ref(e),`<div class="padded"><small>${date(e.date)} · ${esc(doc.types[e.type])} · ${esc(entryOrigin(e))}</small>
   <p>${esc(e.memo)}</p>${outstanding(e)?'<div class="warningBox">Partida descuadrada</div>':''}
   ${refEntry?(e.reversal?'Revierte la partida ':'Revertida por ')+detailLink(refEntry):''}</div>
   ${table(['Cuenta','Detalle','Centro','#Debe','#Haber'],lines,`<td colspan="3">Totales</td>${val(sum(e.lines,l=>l.debit))}${val(sum(e.lines,l=>l.credit))}`)}
   <div class="modalfoot entryFoot">${entryButtons(e)}${btn('voucher','Imprimir','printer','','data-id="'+e.id+'" data-year="'+e.date.slice(0,4)+'"')}${btn('viewMonth','Ir a la partida','arrow','primary',jump)}</div>`,'wide',months[e.month-1]+' '+yr)
}
function viewMonth(id,yr){
  const doc=entryBook(yr)
  const e=doc?.entries.find(r=>r.id===id)
  if(!e)return
  modal.close();resetDates()
  data=doc;year=yr;types=doc.types;m=e.month
  go('entries');detail(id)
}

function detail(id){
  const e=entry(id)
  if(e.month!==m){m=e.month;render()}
  const lines=e.lines.map(l=>`<tr><td>${accountLink(b.map[l.code])}</td><td class="memo">${esc(l.note||'—')}${l.date!==e.date?'<br>Fecha de línea · '+date(l.date):''}</td><td>${esc(data.centers[l.center])}</td>${val(l.debit)}${val(l.credit)}</tr>`).join('')
  dialog('Partida '+ref(e),`<div class="padded"><small>${date(e.date)} · ${esc(types[e.type])} · ${esc(entryOrigin(e))}</small><p>${esc(e.memo)}</p>${outstanding(e)?`<div class="warningBox">Partida descuadrada · Diferencia de ${money(Math.abs(difference(e)))}</div>`:''}${e.reversal?'Revierte la partida '+detailLink(entry(e.reversal)):e.reversedBy?'Revertida por '+detailLink(entry(e.reversedBy)):''}</div>
  ${table(['Cuenta','Detalle','Centro','#Debe','#Haber'],lines,`<td colspan="3">Totales</td>${val(sum(e.lines,l=>l.debit))}${val(sum(e.lines,l=>l.credit))}`)}
  <div class="modalfoot entryFoot">${entryButtons(e)}${local&&co.role!=='reader'&&e.local&&!e.annual&&!closed()&&!data.periods[m-1].blockedBy&&(profile.master||!difference(e))&&!e.reversal&&!e.reversedBy?btn('reverse','Revertir','undo','danger','data-id="'+id+'"'):''}${btn('voucher','Imprimir','printer','','data-id="'+e.id+'" data-year="'+e.date.slice(0,4)+'"')}${local&&profile.master&&!closed()&&!data.periods[m-1].blockedBy&&outstanding(e)?btn('correct','Corregir','check','primary','data-id="'+id+'"'):''}${local&&co.role!=='reader'?btn('copy','Copiar a mes abierto','copy','primary','data-id="'+id+'"'):''}</div>`,'wide')
}
const field=(label,input)=>`<label>${label}${input}</label>`
const footer=(label)=>`<div class="error" role="alert"></div><div class="modalfoot">${btn('exit','Cancelar')}<button type="submit" class="btn primary">${label}</button></div>`
const amountField=(key,v)=>`<input inputmode="decimal" class="amount" autocomplete="off" aria-label="${key==='debit'?'Debe':'Haber'}" data-key="${key}" placeholder="$0.00" value="${v?money(v):''}">`
// Al editar se muestra el número simple. Fuera del campo se usa el
// mismo formato en dólares que en los totales del comprobante.
modal.addEventListener('focusin',({target})=>{
  if(!target.matches('#entryForm .amount')||!target.value)return
  const n=cents(target.value)
  if(Number.isFinite(n)){
    target.value=(n/100).toFixed(2)
    target.select()
  }
})
modal.addEventListener('focusout',({target})=>{
  if(!target.matches('#entryForm .amount'))return
  const n=cents(target.value)
  if(Number.isFinite(n))target.value=target.value.trim()?money(n):''
})
function bindLine(row,accounts){
  const code=row.querySelector('[data-key="code"]')
  bindAccount(row.querySelector('[data-account]'),accounts,code.value,{
    draft:a=>{
      const next=a?.code||''
      if(code.value!==next){code.value=next;recompute(true)}
    }
  })
}
function newLine(l={},doc=data,retain=false){
  return `<tr class="line" ${retain&&Number.isInteger(l.rec)?'data-rec="'+l.rec+'"':''}><td><input required aria-label="Cuenta" data-account><input type="hidden" data-key="code" value="${esc(l.code)}"></td>
  <td><select data-key="center" aria-label="Centro de costo">${opts(doc.centers,l.center||'_')}</select></td>
  <td><input data-key="note" aria-label="Detalle" placeholder="Opcional" maxlength="200" value="${esc(l.note)}"></td>
  <td>${amountField('debit',l.debit)}</td><td>${amountField('credit',l.credit)}</td>
  <td><button type="button" class="icon" data-act="remove" aria-label="Quitar línea">${ic('x',16)}</button></td></tr>`
}
function lines(){
  return $$('#entryForm .line').map(row=>{
    const line=Object.fromEntries([...row.querySelectorAll('[data-key]')].map(el=>[el.dataset.key,el.classList.contains('amount')?cents(el.value):el.value]))
    if(row.dataset.rec)line.rec=+row.dataset.rec
    return line
  })
}
function recompute(reset=false){
  const form=$('#entryForm')
  const items=lines(),d=sum(items,l=>l.debit),h=sum(items,l=>l.credit)
  const doc=entryBook(+form.dataset.year)
  const prior=form.dataset.action==='editEntry'?doc.entries.find(e=>e.id===+form.dataset.id):null
  const complete=items.every(l=>l.code)
  const valid=complete&&Number.isFinite(d+h)&&items.length>0&&items.every(l=>(l.debit>0)!==(l.credit>0)||originalLine(prior,l))
  const missing=items.find(l=>l.code&&l.center==='_'&&doc.accounts.find(a=>a.code===l.code)?.cost&&!originalLine(prior,l))
  const ok=valid&&d===h&&!missing
  $('#debit').textContent=Number.isFinite(d)?money(d):'—'
  $('#credit').textContent=Number.isFinite(h)?money(h):'—'
  $('#diff').textContent=missing?'Elegí un centro de costo para '+missing.code:ok?'Partida cuadrada':!Number.isFinite(d+h)?'Revisá el importe. Usá hasta dos decimales, por ejemplo $1,234.56.':!complete?'Elegí una cuenta de detalle por línea':!valid?'Ingresá un importe por línea':'Diferencia de '+money(Math.abs(d-h))+(d>h?' · Falta haber':' · Falta debe')
  $('#diff').className=ok?'ok':''
  const exception=profile.master&&valid&&!missing&&!ok&&['save','editEntry'].includes(form.dataset.action)
  const check=$('#exception')
  if(reset)check.checked=false
  $('#allowDiff').hidden=!exception
  $$('.line .icon').forEach(el=>el.disabled=items.length<=(profile.master?1:2))
  const save=$('#entryForm [type="submit"]')
  save.disabled=!ok&&!(exception&&check.checked)
  save.textContent=exception?'Guardar con diferencia':form.dataset.action==='correct'?'Guardar corrección':prior?'Guardar cambios':'Guardar partida'
}
function nextEntryLabel(type){
  const number=nextNumber(data.entries,m,type,data.reservedEntries)
  return number>999999?'Serie agotada':ref({type,number})
}
function compose(e,action='save',doc=data){
  const fix=action!=='save',editing=action==='editEntry'
  const month=fix?e.month:m,yr=doc.year,state=doc.periods[month-1]
  if(state.closed||state.blockedBy||!doc.local||co.role==='reader')return toast('Este mes no admite registros.')
  const today=new Date(),start=buildPeriod(yr,month)
  const day=today.getFullYear()===yr&&month===today.getMonth()+1?today.getDate():1
  const dateVal=fix?e.date:start+'-'+String(day).padStart(2,'0')
  dialog(editing?'Modificar '+ref(e):fix?'Corregir '+ref(e):e?'Copiar '+ref(e):'Nueva partida',`<form id="entryForm" data-id="${fix?e.id:''}" data-action="${action}" data-month="${month}" data-year="${yr}"><div class="inputgrid">
  ${field('Fecha',`<input type="date" name="date" required min="${start}-01" max="${lastDay(yr,month)}" value="${dateVal}">`)}
  ${field('Tipo',`<select name="type" ${fix?'disabled':''}>${opts(doc.types,e?.type||(page==='entries'&&kind)||'PD')}</select>${fix?'':'<small id="nextEntry" aria-live="polite"></small>'}`)}
  ${field('Concepto',`<input name="memo" required maxlength="120" placeholder="Descripción de la partida" value="${esc(e?.memo)}">`)}</div>
  ${table(['Cuenta','Centro de costo','Detalle','#Debe','#Haber',''],(e?.lines||[{},{}]).map(l=>newLine(l,doc,editing)).join(''),`<td colspan="3">Totales en USD</td><td class="num" id="debit"></td><td class="num" id="credit"></td><td></td>`,'editor')}
  <div class="under">${btn('line','Agregar línea','plus','small')}<b id="diff"></b></div><div class="exception" id="allowDiff" hidden><label class="tickbox"><input type="checkbox" id="exception">Como maestro, autorizo registrar esta diferencia en los libros locales. Afectará los saldos y quedará en la bitácora.</label></div>${editing?'<p class="editEntryNote">Se conserva el número de partida. Los cambios se guardan en los libros locales y quedan en la bitácora.'+(doc.hasFox?' FoxPro quedará intacto.':'')+'</p>':''}${footer('Guardar partida')}</form>`,'wider',months[month-1]+' '+yr)
  const details=doc.accounts.filter(a=>a.leaf)
  for(const row of $$('#entryForm .line'))bindLine(row,details)
  if(!fix){
    const type=$('#entryForm [name="type"]')
    const updateNumber=()=>{$('#nextEntry').textContent='Al guardar · '+nextEntryLabel(type.value)}
    type.addEventListener('change',updateNumber)
    updateNumber()
  }
  recompute()
}
function confirmAction(action,n,id){
  const reverse=action==='reverse',close=action==='close'
  const title=reverse?'Revertir '+ref(entry(id)):(close?'Cerrar ':'Reabrir ')+months[n-1].toLowerCase()
  dialog(title,`<form data-action="${action}" data-month="${n}" data-id="${id}"><div class="formbody">
  <p>${reverse?'Se creará '+esc(nextEntryLabel(entry(id).type))+' con los importes invertidos. La original conservará su número en el historial.':close?'El mes quedará bloqueado para nuevas partidas y reversiones.':'El mes volverá a admitir partidas. Los reportes posteriores reflejarán los cambios.'}</p>
  ${field('Motivo',`<input name="reason" required maxlength="${reverse?85:120}">`)}</div>${footer(title)}</form>`)
}

function accountDialog(action,acct){
  const reason=catalogRestriction()
  if(reason)return toast(reason)
  const a=b.map[acct]||b.map[catalog.selected]||b.accounts[0]
  const create=action==='account',locked=data.accountLocks?.[a.code]
  const title=esc(a.code+' · '+a.name)
  if(action==='deleteAccount'){
    const text=locked?`<p>${esc(locked)} Solo se pueden eliminar cuentas sin subcuentas, saldos ni movimientos.</p>`:
      `<p>Se quitará del catálogo de ${year} y de los ejercicios siguientes de esta empresa. La baja quedará registrada en la bitácora.</p>`
    dialog(locked?'No se puede eliminar':'Eliminar cuenta',`<form data-action="deleteAccount"><div class="formbody"><b>${title}</b>${text}
      <input type="hidden" name="code" value="${a.code}"></div><div class="error" role="alert"></div>
      <div class="modalfoot">${btn('exit',locked?'Entendido':'Cancelar')}${locked?'':'<button class="btn danger catDelete" type="submit">Eliminar cuenta</button>'}</div></form>`)
    return
  }
  const parent=create&&!a.leaf?a.code:a.parent||''
  const groups=b.accounts.filter(g=>!g.leaf&&g.code.length<14)
  const options=groups.map(g=>`<option value="${g.code}" ${parent===g.code?'selected':''}>${g.code} · ${esc(g.name)}</option>`).join('')
  const superior=create?`<select name="parent" id="parent">${options}<option value="">Sin superior · Nuevo rubro</option></select>`:
    `<input value="${parent?esc(parent+' · '+b.map[parent].name):'Sin superior'}" readonly><input type="hidden" name="parent" value="${parent}">`
  const code=create?parent:a.code
  const hasCenters=Object.keys(data.centers).some(c=>c!=='_')
  dialog(create?'Agregar cuenta':'Modificar cuenta',`<form id="catalogForm" data-action="${action}"><div class="formbody">
    ${field('Cuenta de acumulación',superior)}
    <div class="catFields">${field('Código',`<input required id="newcode" name="code" autocomplete="off" maxlength="14" pattern="[0-9A-Z]+" value="${code}" ${create?'':'readonly'}>`)}
    <div id="catInfo"></div></div>
    ${field('Descripción',`<input required name="name" maxlength="45" value="${create?'':esc(a.name)}" autocomplete="off">`)}
    <div class="catFlags">
      <label class="tickbox"><input type="checkbox" id="catLeaf" ${create||a.leaf?'checked':''} ${!create&&locked?'disabled':''}>Cuenta de detalle</label>
      <label class="tickbox"><input type="checkbox" id="catCost" ${!create&&a.cost?'checked':''} data-available="${hasCenters}">Maneja centro de costo</label>
      <small id="catHint"></small>${!create&&locked?`<small>El tipo está protegido. ${esc(locked)}</small>`:''}
    </div>
    <small>El cambio se aplica desde ${year} en los libros locales de esta empresa.</small></div>
    ${footer(create?'Agregar cuenta':'Guardar cambios')}</form>`)
  updateAccountFields()
  const input=create?$('#newcode'):$('#catalogForm [name="name"]')
  input.focus();input.setSelectionRange(input.value.length,input.value.length)
}
function updateAccountFields(){
  const form=$('#catalogForm'),parent=form.elements.parent.value
  const a=b.map[parent],code=$('#newcode')
  const leaf=$('#catLeaf'),cost=$('#catCost')
  if(form.dataset.action==='account'){
    leaf.disabled=!a
    if(!a)leaf.checked=false
  }
  const level=a?a.level+1:1
  $('#catInfo').textContent=(kinds[a?.kind||+code.value[0]]||'Rubro')+' · Nivel '+level
  cost.disabled=!leaf.checked||cost.dataset.available!=='true'
  if(cost.disabled)cost.checked=false
  $('#catHint').textContent=leaf.checked?'Permite registrar cargos y abonos. No admite subcuentas.':'Agrupa subcuentas. Su saldo se calcula automáticamente.'
}

modal.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
modal.addEventListener('submit',async ev=>{
  ev.preventDefault()
  if(busy)return
  const form=ev.target,action=form.dataset.action
  if(form.dataset.manage){
    busy=true
    try{await manage(form)}catch(err){form.querySelector('.error').textContent=err.message}finally{busy=false}
    return
  }
  const p={action,local,revision:data.revision,month:Number(form.dataset.month||m),...Object.fromEntries(new FormData(form))}
  if(form.id==='catalogForm'){
    p.group=$('#catLeaf').checked?'off':'on'
    p.cost=$('#catCost').checked?'on':'off'
  }
  if(['save','correct','editEntry'].includes(action)){p.lines=lines();p.acceptDifference=$('#exception').checked}
  if(['reverse','correct','editEntry','deleteEntry'].includes(action))p.id=Number(form.dataset.id)
  const body=JSON.stringify(p)
  if(form.lastBody!==body){form.lastBody=body;form.token=crypto.randomUUID()}
  p.token=form.token
  busy=true
  const submit=form.querySelector('[type=submit]')
  submit.disabled=true
  try{
    const result=await api(Number(form.dataset.year||year),p)
    modal.close()
    if(action==='addType'){
      const dates=range()
      kind=result.code;filter='';center='';trail=[]
      busy=false
      if(!dates||!await applyDates(dates))await load(year)
      toast('Tipo de comprobante agregado · '+result.code)
      return
    }
    if(action==='deleteEntry'||action==='editEntry'){
      const dates=range()
      trail=[]
      busy=false
      if(dates){
        if(!await applyDates(dates))await load(year)
      }else await load(year)
      toast(action==='deleteEntry'?'Partida eliminada de los libros locales.':'Partida modificada. Se conservó el correlativo.')
      return
    }
    const changed=['account','editAccount','deleteAccount'].includes(action)
    if(changed){
      kind='';filter=''
      catalog.selected=action==='deleteAccount'?b.map[p.code].parent:result.code
      for(let a=b.map[p.parent||catalog.selected];a;a=b.map[a.parent])catalog.folded.delete(a.code)
    }
    if(action==='renumber'){
      catalog.selected=p.newCode;catalog.folded.clear()
      page='accounts';code=p.newCode;center='';kind='';filter=''
      auxPrefs.last='';auxPrefs.filename=''
    }
    if(result.id){center='';kind=page==='entries'&&kind&&p.type?p.type:'';filter=''}
    if(result.next){m=1;page='periods'}
    await load(result.next||year)
    if(changed||action==='renumber')selectCatalog(catalog.selected,true)
    if(result.id&&entry(result.id)&&!['annual','undoAnnual'].includes(action)){m=entry(result.id).month;render();detail(result.id)}
    toast(action==='renumber'?'Número de cuenta actualizado · '+p.code+' → '+p.newCode:'Cambios guardados en los libros locales')
  }catch(err){
    form.querySelector('.error').textContent=err.message
  }finally{busy=false;submit.disabled=false;if(modal.open&&$('#entryForm'))recompute()}
})
function csv(){
  const rows=$$('main table tr:not(.paperHead)').map(tr=>[...tr.cells].filter(td=>!(td.closest('.entryList')&&td===tr.lastElementChild)&&!td.classList.contains('catTools')&&!(page==='accounts'&&td.tagName==='TH'&&td.textContent==='Acciones')).flatMap(td=>{
    if(td.hasAttribute('data-cents'))return [(Number(td.dataset.cents)/100).toFixed(2)]
    let text=(td.querySelector('.catCode button.accountAccess')?.textContent||td.innerText).trim().replace(/\r?\n/g,' ').replaceAll('"','""')
    if(/^[=+@-]/.test(text))text="'"+text
    return ['"'+text+'"',...Array(td.colSpan-1).fill('')]
  }).join(','))
  const filters=$$('main .filters select, main .filters .on, main .filters input[type=search], #listingType').map(el=>el.selectedOptions?.[0]?.textContent||el.value||el.textContent).filter(Boolean).join(' · ')
  const lead=$('.paperHead h2')?.textContent||titles[page]
  const dates=range()?displayRange(range()):page==='audit'?String(year):monthName()
  const header='"Loto Pharelio · '+[currentName(),lead,lead.toLowerCase().includes(dates.toLowerCase())?'':dates,filters,mode()+' · USD'].filter(Boolean).join(' · ').replaceAll('"','""')+'"'
  for(const note of $$('.statementNote,.rangeNote'))rows.push('"'+note.textContent.replaceAll('"','""')+'"')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF',header,'\r\n',rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download='Loto-Pharelio-'+co.id+'-'+(local?'local':'fox')+'-'+(page==='reports'?report==='income'?'resultados-'+(range()?'periodo':reportPrefs.monthly?'mes':'acumulado'):'balance-'+reportPrefs.layout:page==='ledger'&&reportPrefs.ledger==='aux'?'aux-'+code:page)+'-'+(range()?range().from+'_'+range().to:page==='audit'?year:period(m))+'.csv'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
document.addEventListener('click',ev=>{
  const el=ev.target.closest('[data-act]')
  if(!el||busy)return
  const {act,val:arg,page:target,code:acct}=el.dataset,id=Number(el.dataset.id)
  switch(act){
    case 'toggleReports':
      reportsOpen=!reportsOpen
      el.setAttribute('aria-expanded',String(reportsOpen))
      $('#reportLinks').hidden=!reportsOpen
      return
    case 'go':go(target);break

    case 'logout':call('/salir',{}).finally(lock);break
    case 'reloadApp':location.reload();break
    case 'switch':case 'work':{const next=local&&!data.hasFox?co.initial:year;load(next,!local);break}
    case 'correct':compose(entry(id),'correct');break
    case 'editEntry':case 'deleteEntry':entryChange(act,id,+el.dataset.year);break
    case 'companyNew':case 'userNew':case 'password':case 'permissions':adminDialog(act,arg,profile,year,{dialog,footer});break
    case 'pickCo':load(profile.companies.find(c=>c.id===arg).initial,true,arg);break
    case 'annual':case 'undoAnnual':case 'nextYear':annualDialog(act,data,{dialog,footer,field,val,table});break
    case 'checktab':selectedCheck=arg;render();break
    case 'menu':document.body.classList.toggle('menuopen');return
    case 'periods':go('periods');break
    case 'prev':case 'next':case 'month':
      resetDates();m=arg?+arg:enabled()[enabled().indexOf(m)+(act==='prev'?-1:1)]
      if(page==='periods')go('home');else render()
      break
    case 'span':span=+arg;render();break
    case 'resetDates':case 'quarter':case 'fullYear':changePeriod(act);break
    case 'backReport':backReport();break
    case 'reportPref':{
      const k=el.dataset.key
      if(k==='report'&&report!==arg){report=arg;center='';draft=null}
      if(k==='incomeView'){reportPrefs.incomeView=arg;center=''}
      if(k==='scope'){auxPrefs.scope=arg;auxPrefs.filename=''}
      if(k==='layout'||k==='ledger'||k==='t12View')reportPrefs[k]=arg
      if(k==='monthly'){reportPrefs.monthly=arg==='month';draft=null}
      render();break
    }
    case 'auxBrowse':browseAux(el.dataset.key);break
    case 'auxPick':
      if(el.dataset.key==='center')center=acct
      else if(el.dataset.key==='first')code=acct
      else auxPrefs.last=acct
      modal.close();render();break
    case 'ledger':openAccount(acct,el.dataset.from,el.dataset.to,el.dataset.center);break
    case 'balanceT12':reportPrefs.t12View='balance';go('t12');break
    case 'retryT12':load(year);break
    case 't12Expand':case 't12Fold':case 't12Toggle':changeT12Tree(el);break
    case 'types':typeDialog();break
    case 'entryType':kind=arg;refreshEntries();break
    case 'new':compose();break
    case 'copy':{
      const e=entry(id)
      if(closed()||data.periods[m-1].blockedBy){
        const open=data.periods.find(o=>o.active&&!o.closed&&!o.blockedBy)
        if(!open)return toast('Reabrí un período para copiar.')
        m=open.month;render()
      }
      compose(e);break
    }
    case 'line':{
      if($$('.line').length>=100)return toast('Máximo de 100 líneas.')
      const doc=entryBook(+$('#entryForm').dataset.year)
      $('.editor tbody').insertAdjacentHTML('beforeend',newLine({},doc))
      const row=$('.editor tbody tr:last-child')
      bindLine(row,doc.accounts.filter(a=>a.leaf))
      row.querySelector('[data-account]').focus()
      recompute();break
    }
    case 'remove':el.closest('tr').remove();recompute(true);break
    case 'renumberPick':pickRenumber(acct);break
    case 'rnReset':render();break
    case 'catSelect':selectCatalog(acct);break
    case 'catPrev':case 'catNext':selectCatalog(catalog.rows[catalog.rows.indexOf(catalog.selected)+(act==='catPrev'?-1:1)],true);break
    case 'catFold':case 'catExpand':case 'catToggle':
      if(act==='catFold'){catalog.folded=new Set(b.accounts.filter(a=>!a.leaf).map(a=>a.code));filter='';$('#query').value=''}
      else if(act==='catExpand')catalog.folded.clear()
      else if(catalog.folded.has(acct))catalog.folded.delete(acct)
      else{catalog.folded.add(acct);catalog.selected=acct}
      $('#results').innerHTML=catalogRows();break
    case 'catBalances':monthlyBalances(acct);break
    case 'account':case 'editAccount':case 'deleteAccount':accountDialog(act,acct);break
    case 'detail':if(selection?.doc||page==='reports'&&report==='cashflow')rangeDetail(id,+el.dataset.year);else detail(id);break
    case 'viewMonth':viewMonth(id,+el.dataset.year);break
    case 'exit':modal.close();break
    case 'close':case 'reopen':case 'reverse':confirmAction(act,+arg||m,id);break
    case 'voucher':voucherDialog(lookupEntry(id,+el.dataset.year));break
    case 'vPrint':if(!el.disabled)window.print();break
    case 'batch':case 'xlsx':case 'txt':case 'csv':case 'print':outputReport(act);break
    case 'refresh':location.reload();break
  }
  document.body.classList.remove('menuopen')
})
document.addEventListener('input',ev=>{
  if(ev.target.form?.id==='dateForm'){
    editDates(ev.target)
    return
  }
  if(ev.target.id==='renumberSearch'){
    $('#renumberOptions').innerHTML=renumberChoices(ev.target.value,$('#renumberForm [name="code"]').value)
    return
  }
  if(ev.target.form?.id==='renumberForm'){
    if(ev.target.name==='newCode')ev.target.value=ev.target.value.toUpperCase()
    ev.target.form.querySelector('.error').textContent=''
    return
  }
  if(ev.target.id==='auxFilename')auxPrefs.filename=ev.target.value
  if(ev.target.id==='newcode'){ev.target.value=ev.target.value.toUpperCase();updateAccountFields()}
  if(ev.target.id==='query'){
    filter=ev.target.value
    if(page==='accounts'){catalog.selected='';$('#results').innerHTML=catalogRows()}
    else refreshEntries()
  }
  if(ev.target.matches('#entryForm .amount')){
    if(Number.isFinite(cents(ev.target.value)))ev.target.removeAttribute('aria-invalid')
    else ev.target.setAttribute('aria-invalid','true')
    recompute(true)
  }else if(ev.target.closest('.line')&&ev.target.dataset.key==='center')recompute(true)
})
document.addEventListener('change',ev=>{
  const v=ev.target.value
  if(busy)return
  if(ev.target.form?.id==='dateForm'){
    editDates(ev.target)
    const key=ev.target.name
    const iso=key&&readDates(ev.target.form)[key]
    if(iso&&/^\d{4}-\d{2}-\d{2}$/.test(iso))ev.target.value=date(iso)
    return
  }
  if(ev.target.dataset.auxpref){auxPrefs[ev.target.dataset.auxpref]=ev.target.checked;render();return}
  if(ev.target.dataset.option){reportPrefs[ev.target.dataset.option]=ev.target.checked;render();return}
  if(ev.target.dataset.trial){trialPrefs[ev.target.dataset.trial]=ev.target.checked;render();return}
  switch(ev.target.id){
    case 'exception':recompute();return
    case 'company':load(profile.companies.find(c=>c.id===v).initial,true,v);return
    case 'month':resetDates();m=+v;break
    case 'year':load(+v);return
    case 'center':center=v;if(page==='reports'&&report==='income')reportPrefs.incomeView='centers';break
    case 'kind':kind=v;break
    case 'majorDepth':reportPrefs.depth=+v;break
    case 'depth':trialPrefs.depth=v;break
    case 'code':code=v;break
    case 'parent':$('#newcode').value=v;updateAccountFields();return
    case 'catLeaf':updateAccountFields();return
    default:return
  }
  render()
})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')document.body.classList.remove('menuopen')
  if(page==='auxiliary'&&!modal.open&&e.key==='*'&&(e.target.dataset.aux||e.target.id==='center')){
    e.preventDefault();browseAux(e.target.dataset.aux||'center')
  }
})
