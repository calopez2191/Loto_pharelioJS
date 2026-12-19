import test from 'node:test'
import {accountMatches,exactAccount} from '../src/ui/cuentas.mjs'
import {entryGroups} from '../src/domain/modelo.mjs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {firstYear} from '../src/domain/ejercicios.mjs'
import {bankMoves,bankCents,bankTotals,previousReport} from '../src/domain/banco.mjs'
import {bankExportRows} from '../src/ui/conciliacion.mjs'
import {navigation,isReportPage} from '../src/ui/interfaz.mjs'
import {Rechazo} from '../src/domain/libros.mjs'
import {openBooks} from './memory.mjs'
import {owner} from '../tools/connections.mjs'
import {reportSheet,trialPrefs,cashFlowRows,auxiliaryReport,auxiliaryRows,auxiliaryFile,voucherBands,trialReport,t12Report,t12Rows,centerIncomeRows,financialReport,journalReport,ledgerReport,reportPrefs} from '../src/ui/interfaz.mjs'
import {balanceT12,cashFlow,cents,nextNumber,catalogTree,auxiliaryBook,voucherBatch,voucherRows,selectDates,twelveMonths,t12Model,lastDay,auditByDate,balanceSheet,incomeStatement,incomeByCenter,generalLedger,dailyJournal,book,sum,ref,natural,outstanding,annualPlan,trialModel} from '../src/domain/modelo.mjs'
// Se usa el histórico de referencia solamente en esta prueba local.
const base=new DatabaseSync(':memory:')
base.exec('create table snapshots(year integer primary key, content text);create table validation(id integer primary key,content text);')
const pg=await owner()
try {
  await pg.query('begin read only')
  const co=(await pg.query("select id from loto.companies where org='local' order by position limit 1")).rows[0]
  if(!co)throw Error('Esta prueba requiere el histórico privado.')
  const rows=(await pg.query("select year,content::text from loto.seeds where org='local' and company=$1 order by year",[co.id])).rows
  for(const r of rows)base.prepare('insert into snapshots values(?,?)').run(r.year,r.content)
  const val=(await pg.query("select records::text from loto.imports where org='local' and company=$1",[co.id])).rows[0]
  base.prepare('insert into validation values(1,?)').run(val.records)
  await pg.query('commit')
} finally {await pg.end()}
const books=openBooks(base,true)
const seed=books.snapshot(2026)
const {balances,total}=JSON.parse(base.prepare('SELECT content FROM validation').get().content)
test('Menú de reportes · seis accesos, sección activa y permisos',()=>{
  const reports=['journal','ledger','auxiliary','trial','reports','t12']
  const home=navigation('home',false,false,false)
  assert.match(home,/aria-controls="reportLinks" aria-expanded="false"/)
  assert.match(home,/id="reportLinks"[^>]* hidden>/)
  assert.doesNotMatch(home,/data-page="(?:checks|renumber)"/)
  assert.match(home,/data-page="bank"/)
  assert.equal(isReportPage('bank'),false)
  for(const page of reports){
    const html=navigation(page,true,true,true)
    const group=html.match(/<div id="reportLinks"[^>]*>([\s\S]*?)<\/div>/)[1]
    assert.equal(isReportPage(page),true)
    assert.match(html,/aria-expanded="true"/)
    assert.doesNotMatch(html,/id="reportLinks"[^>]* hidden/)
    assert.deepEqual([...group.matchAll(/data-page="(\w+)"/g)].map(m=>m[1]),reports)
    assert.ok(group.includes('data-page="'+page+'" class="nav active" aria-current="page"'))
    assert.equal(html.match(/aria-current="page"/g).length,1)
    assert.match(html,/data-page="checks"/)
    assert.match(html,/data-page="renumber"/)
  }
})
test('Integridad y registros activos',()=>{
  assert.equal(base.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  let n=0,d=0
  for(const yr of seed.years){
    const data=books.snapshot(yr)
    const keys=new Set()
    for(const e of data.entries){
      assert.equal(e.local,undefined)
      assert.equal(sum(e.lines,l=>l.debit),sum(e.lines,l=>l.credit))
      assert.equal(e.date.slice(0,4),String(yr))
      assert.equal(keys.has(e.month+ref(e)),false)
      keys.add(e.month+ref(e))
      n++;d+=e.lines.length
    }
  }
  assert.equal(total.entries,n);assert.equal(total.lines,d)
  assert.equal(seed.accounts.length,total.accounts)
})
test('Verificación de todos los importes contra SALDOS y SALDOCC después de importar',()=>{
  let n=0,z=0,periods=0
  const normal=Object.groupBy(balances.SALDOS,r=>r.SALFEC)
  const cc=Object.groupBy(balances.SALDOCC,r=>r.SALFEC)
  for(const year of seed.years){
    const data=books.snapshot(year)
    for(const {active,month:m} of data.periods){
      if(!active)continue
      periods++
      const k=String(year)+String(m).padStart(2,'0')
      for(const center of ['',...Object.keys(data.centers)]){
        const b=book(data,m,center)
        if(!center){
          assert.equal(b.debit,b.credit)
          assert.ok(sum(b.leaves,a=>a.balance*natural(a.kind))===0,'Descuadre de balance '+k)
        }
        const list=center?cc[k].filter(r=>(r.CCOSTO||'_')===center):normal[k]
        for(const r of list){
          center?z++:n++
          const a=b.map[r.CUENTA]
          assert.ok(a.opening===r.SALDOANT&&a.debit===r.CARGOS&&a.credit===r.ABONOS&&a.delta===r.SALDOMES&&a.balance===r.SALDO,'Diferencia en '+k)
        }
      }
    }
  }
  assert.equal(n,total.matched);assert.equal(z,total.matchedCC);assert.equal(periods,total.months)
})
test('Las fechas de línea y los importes en cero se conservan',()=>{
  let dates=0,zero=0,differences=0
  for(const yr of seed.years){
    const s=books.snapshot(yr)
    for(const e of s.entries)for(const l of e.lines){
      if(e.date!==l.date)dates++
      if(!l.debit&&!l.credit)zero++
    }
    differences+=s.issues.filter(x=>x.center==='all'&&s.accounts.some(a=>a.leaf&&a.code===x.code)).length
  }
  assert.equal(dates,total.dates);assert.equal(zero,total.zeros);assert.equal(differences,total.leafCarry)
})
test('Copia en memoria aislada, control de cierre, validación, reintento y reversión',()=>{
  const tmp=new DatabaseSync(':memory:')
  for(const row of base.prepare("SELECT sql FROM sqlite_master WHERE type='table'").all())tmp.exec(row.sql)
  tmp.prepare('INSERT INTO snapshots VALUES(?,?)').run(2026,base.prepare('SELECT content FROM snapshots WHERE year=2026').get().content)
  const local=openBooks(tmp)
  const m=12
  const sample={action:'save',month:m,type:'PD',date:'2026-12-17',memo:'Verificación en memoria',token:randomUUID(),lines:seed.accounts.filter(a=>a.leaf).slice(0,2).map((a,i)=>({code:a.code,center:'_',debit:i?0:100,credit:i?100:0}))}
  assert.throws(()=>local.change(2026,sample),Rechazo)
  const send=p=>local.change(2026,{token:randomUUID(),month:m,local:true,revision:local.snapshot(2026,true).revision,...p},{name:'maestro',role:'master'})
  assert.throws(()=>send({...sample,lines:[sample.lines[0],{...sample.lines[1],credit:99}]}),Rechazo)
  assert.throws(()=>send({...sample,date:'2026-11-17'}),Rechazo)
  const before=book(local.snapshot(2026,true),m)
  const {id}=send(sample)
  assert.equal(send(sample).id,id)
  assert.equal(book(local.snapshot(2026,true),m).debit,before.debit+100)
  assert.equal(book(local.snapshot(2026),m).debit,before.debit)
  send({action:'close',reason:'Control'})
  assert.throws(()=>send({...sample,token:randomUUID()}),Rechazo)
  send({action:'reopen',reason:'Control'})
  send({action:'reverse',id,reason:'Control'})
  assert.throws(()=>send({action:'reverse',id,reason:'Control'}),Rechazo)
  const end=book(local.snapshot(2026,true),m)
  assert.ok(end.accounts.every(a=>a.balance===before.map[a.code].balance))
  local.close()
})

const boss={name:'maestro',role:'master'}
function sandbox(){
  const tmp=new DatabaseSync(':memory:')
  for(const row of base.prepare("SELECT sql FROM sqlite_master WHERE type='table'").all())tmp.exec(row.sql)
  for(const row of base.prepare('SELECT * FROM snapshots').all())tmp.prepare('INSERT INTO snapshots VALUES(?,?)').run(row.year,row.content)
  const local=openBooks(tmp)
  const read=y=>local.snapshot(y,true)
  const send=(y,p,actor=boss)=>local.change(y,{token:randomUUID(),month:12,local:true,revision:read(y).revision,...p},actor)
  return {read,send,close:local.close}
}
test('Arrastre entre ejercicios incluso por centro, niveles y totales del balance',()=>{
  const {read,close}=sandbox()
  const last={}
  for(const y of seed.years){
    const d=read(y)
    for(const month of d.periods.filter(q=>q.active)){
      for(const c of ['',...Object.keys(d.centers)]){
        const b=book(d,month.month,c)
        if(last[c])assert.ok(b.accounts.every(a=>a.opening===last[c].map[a.code].balance))
        for(const level of ['all','1','3','detail']){
          const t=trialModel(b,level,false,false)
          assert.equal(t.debit,b.debit)
          if(!c)assert.ok(t.debtor===t.creditor&&t.debit===t.credit)
          assert.ok(t.rows.every(a=>!!(a.opening||a.debit||a.credit||a.balance)))
        }
        last[c]=b
      }
    }
  }
  close()
})
test('Solo el maestro acepta diferencias. Corrección, cierre y reapertura, efecto en enero',()=>{
  const {read,send,close}=sandbox()
  const editor={name:'aux',role:'editor'}
  const [a,b]=seed.accounts.filter(a=>a.kind===1&&a.leaf)
  const sample={action:'save',type:'PD',memo:'Prueba',date:'2026-12-01',lines:[{code:a.code,center:'01',debit:20,credit:0}],acceptDifference:true}
  const before=book(read(2027),1,'01').map[a.code].opening
  assert.throws(()=>send(2026,sample,editor),Rechazo)
  assert.throws(()=>send(2026,{...sample,acceptDifference:false}),Rechazo)
  const {id}=send(2026,sample)
  assert.ok(read(2026).entries.some(outstanding))
  assert.equal(book(read(2027),1,'01').map[a.code].opening,before+20)
  assert.throws(()=>send(2026,{action:'close',reason:'Cierre'}),Rechazo)
  assert.throws(()=>send(2026,{action:'annual',reason:'Cierre',target:'310302'}),Rechazo)
  send(2026,{...sample,action:'correct',id,lines:[...sample.lines,{code:b.code,center:'01',debit:0,credit:20}]})
  assert.ok(!read(2026).entries.some(outstanding))
  send(2027,{action:'close',month:1,reason:'Cierre'})
  assert.throws(()=>send(2026,sample),Rechazo)
  send(2027,{action:'reopen',month:1,reason:'Ajuste'})
  send(2026,{action:'reverse',id,reason:'Reversión'})
  assert.equal(book(read(2027),1,'01').map[a.code].opening,before)
  close()
})
test('Cierre anual, reapertura, protección de movimientos y no duplicación histórica',()=>{
  const {read,send,close}=sandbox()
  const n=read(2025).entries.length
  const op={action:'annual',target:'310302',reason:'Prueba'}
  send(2025,op)
  assert.equal(read(2025).entries.length,n)
  const before=book(read(2026),12)
  assert.ok(annualPlan(read(2026)).lines.length)
  send(2026,op)
  assert.equal(annualPlan(read(2026)).lines.length,0)
  assert.equal(book(read(2027),1).map['4'].opening,0)
  assert.equal(book(read(2027),1).map['5'].opening,0)
  assert.ok(read(2026).periods.every(p=>p.closed))
  assert.throws(()=>send(2026,op),Rechazo)
  assert.throws(()=>send(2025,{action:'undoAnnual',reason:'Reabrir'}),Rechazo)
  send(2026,{action:'undoAnnual',reason:'Reabrir'})
  const after=book(read(2026),12)
  assert.ok(before.accounts.every(a=>after.map[a.code].balance===a.balance))
  assert.equal(read(2026).annual,false)
  close()
})
test('Meses sin actividad importada respetan cierres mensuales y anuales',()=>{
  const {read,send,close}=sandbox()
  const state=()=>read(2027).periods
  const op={month:2,reason:'Prueba'}
  assert.ok(state()[1].extended&&!state()[1].closed)
  send(2027,{...op,action:'close'})
  assert.ok(state()[1].closed)
  assert.equal(state()[0].blockedBy,'2027-02')
  send(2027,{...op,action:'reopen'})
  assert.ok(!state()[1].closed)
  send(2027,{...op,action:'close',month:12})
  assert.throws(()=>send(2027,{action:'annual',reason:'Prueba',target:'310302'}),Rechazo)
  send(2027,{...op,action:'reopen',month:12})
  send(2027,{action:'annual',reason:'Prueba',target:'310302'})
  assert.ok(state().every(p=>p.closed))
  send(2027,{action:'undoAnnual',reason:'Prueba'})
  assert.ok(state().every(p=>!p.closed))
  close()
})

test('Diario, mayor y balance general concilian por mes y centro, sin duplicar niveles',()=>{
  const {read,close}=sandbox()
  for(const yr of seed.years){
    const d=read(yr)
    for(const {month:m} of d.periods.filter(p=>p.active)){
      for(const cc of ['',...Object.keys(d.centers)]){
        const b=book(d,m,cc)
        const j=dailyJournal(b)
        assert.equal(j.groups.length,b.entries.length)
        assert.equal(sum(j.groups,g=>g.lines.length),b.journal.length)
        assert.equal(sum(j.groups,g=>g.debit),b.debit)
        assert.equal(sum(j.groups,g=>g.credit),b.credit)
        if(!cc)assert.ok(j.groups.every(g=>g.credit===g.debit))
        for(const level of [1,3,4]){
          const ml=generalLedger(b,level,m%2===1)
          assert.ok(ml.rows.every(a=>!a.leaf&&a.level<=level))
          assert.ok(ml.debit===j.debit&&ml.credit===j.credit)
        }
        if(cc)continue
        for(const zeros of [true,false]){
          const bg=balanceSheet(b,true,zeros)
          assert.equal(bg.left.length,bg.right.length)
          assert.deepEqual(bg.vertical.filter(a=>a.kind==='grand'),[bg.left.at(-1),bg.right.at(-1)])
          assert.ok(bg.left.at(-1).value===bg.right.at(-1).value&&bg.gap===0)
          assert.equal(bg.assets,sum(b.leaves.filter(a=>a.kind===1),a=>a.balance))
          assert.equal(bg.equity,b.map['3'].balance+b.map['5'].balance-b.map['4'].balance)
        }
      }
    }
  }
  close()
})
test('Resultados de cada período y centro, cierres históricos y reserva e ISR en blanco',()=>{
  const {read,close}=sandbox()
  for(const yr of seed.years){
    const d=read(yr)
    for(const center of ['',...Object.keys(d.centers)]){
      let annual=0
      const start=d.periods.find(p=>p.active).month
      const b0=book(d,start,center)
      const carry=b0.map['5'].opening-b0.map['4'].opening
      let closed=0
      for(const {month:m} of d.periods.filter(p=>p.active)){
        const lines=d.entries.filter(e=>e.month===m)
        const expected=e=>sum(e.lines.filter(l=>(!center||l.center===center)&&['4','5'].includes(l.code[0])),l=>l.credit-l.debit)
        const liquidation=e=>!e.local&&e.month===12&&e.memo.startsWith('CIERRE CONTABLE EJERCICIO/')
        closed-=sum(lines.filter(liquidation),expected)
        const net=sum(lines.filter(e=>!liquidation(e)),expected)
        annual+=net
        const er=incomeStatement(d,m,center)
        const monthly=incomeStatement(d,m,center,true)
        assert.ok(er.net===annual&&monthly.net===net)
        assert.equal(er.first,start)
        assert.equal(monthly.first,m)
        const b=book(d,m,center)
        const item=c=>er.rows.find(r=>r.code===c).value
        assert.equal(er.gross,item('51')-item('40'))
        assert.equal(er.operating,er.gross-item('41'))
        assert.equal(er.net,er.operating-item('48')+item('52'))
        assert.deepEqual(er.rows.filter(r=>r.kind==='pending').map(r=>[r.label,r.value]),[['Reserva legal',null],['ISR',null]])
        assert.equal(er.rows.at(-1).value,er.net)
        assert.ok(er.net+carry-closed===b.map['5'].balance-b.map['4'].balance)
      }
    }
  }
  close()
})
test('ER por centro · cada cuenta y subtotal concilia con el consolidado en meses, acumulados y rangos',()=>{
  const {read,close}=sandbox()
  try{
    for(const local of [true,false]){
      const docs=seed.years.map(y=>local?read(y):books.snapshot(y))
      const annual=docs.find(d=>d.year===2026)
      const span=selectDates(docs,'2025-10-13','2026-04-06')
      for(const [d,m,monthly] of [[annual,12,false],[annual,6,true],[annual,9,false],[span,4,false]]){
        const grouped=incomeByCenter(d,m,monthly)
        const all=incomeStatement(d,m,'',monthly)
        assert.deepEqual(grouped.columns.map(c=>c.code),['01','02','99','_'])
        assert.equal(grouped.rows.length,all.rows.length)
        assert.equal(grouped.excluded,all.excluded)
        for(const [i,r] of grouped.rows.entries()){
          assert.equal(r.value,all.rows[i].value)
          if(r.kind==='pending'){
            assert.equal(r.value,null)
            assert.ok(r.values.every(v=>v===null))
          }else assert.equal(sum(r.values,v=>v),r.value)
        }
        for(const [j,col] of grouped.columns.entries()){
          const single=incomeStatement(d,m,col.code,monthly)
          assert.deepEqual(grouped.rows.map(r=>r.values[j]),single.rows.map(r=>r.value))
        }
      }
    }
  }finally{close()}
})
test('ER por centro · ingresos y gastos en distintos centros de la misma partida, auxiliares y archivos',async()=>{
  const d=firstYear(2026)
  Object.assign(d.centers,{'01':'Ventas & Servicios','02':'Costos','99':'Varios'})
  d.entries.push({date:'2026-12-03',month:12,lines:[
    {code:'5101',center:'01',credit:30000,debit:0},
    {code:'4101',center:'02',debit:4500,credit:0},
    {code:'4101',center:'_',debit:500,credit:0},
    {code:'1101',center:'_',debit:25000,credit:0}]})
  const ctx={d,b:book(d,12),m:12,company:'Empresa',mode:'Prueba',center:'',template:false,ccFilter:()=>'<select id="center"></select>'}
  const previous={...reportPrefs}
  try{
    reportPrefs.incomeView='consolidated'
    const regular=financialReport(ctx,'income')
    assert.match(regular,/statement incomeSheet/)
    assert.match(regular,/Por centro de costo/)
    reportPrefs.incomeView='centers'
    const html=financialReport(ctx,'income')
    assert.match(html,/statement centerSheet/)
    assert.match(html,/01 · Ventas &amp; Servicios/)
    assert.match(html,/data-act="ledger" data-code="5101" data-center="01"/)
    assert.match(html,/data-code="4101" data-center="_"/)
    assert.match(html,/data-code="4101" data-center=""/)
    assert.doesNotMatch(html,/undefined|NaN/)
    assert.match(financialReport({...ctx,center:'02'},'income'),/statement incomeSheet/)
    const rows=centerIncomeRows(ctx)
    assert.deepEqual(rows[5],['Código','Concepto','01 · Ventas & Servicios','02 · Costos','99 · Varios','Sin centro','Consolidado'])
    assert.deepEqual(rows.at(-1).slice(2),[30000,-4500,0,-500,25000])
    for(const label of ['ISR','Reserva legal'])assert.ok(rows.find(r=>r[1]===label).slice(2).every(v=>v===null))
    const xlsx=await auxiliaryFile(rows,'xlsx','ER por centro de costo').text()
    assert.match(xlsx,/mergeCell ref="A4:G4"/)
    assert.ok(xlsx.includes('<c r="G'+rows.length+'" s="3"><v>250.00</v></c>'))
    const csv=await auxiliaryFile(rows,'csv','ER por centro de costo').text()
    assert.match(csv,/300\.00,-45\.00,0\.00,-5\.00,250\.00$/)
    Object.assign(d.centers,{A:'A',B:'B',C:'C'})
    assert.equal(financialReport(ctx,'income').match(/centerSheet centerPrint/g).length,2)
  }finally{Object.assign(reportPrefs,previous)}
})
test('T12 · corte móvil, centros, días parciales y concordancia por cuenta con el ER mensual',()=>{
  const {read,close}=sandbox()
  for(const local of [false,true]){
    const docs=seed.years.map(y=>local?read(y):books.snapshot(y))
    const full=twelveMonths(docs.filter(d=>d.year===2026),12)
    assert.deepEqual(full.range,{from:'2026-01-01',to:'2026-12-31'})
    const rolling=twelveMonths(docs.filter(d=>[2025,2026].includes(d.year)),6)
    assert.deepEqual(rolling.range,{from:'2025-07-01',to:'2026-06-30'})
    const early=twelveMonths([docs[0]],4)
    assert.deepEqual(early.range,{from:'2023-03-01',to:'2023-04-30'})
    for(const d of [full,rolling,early,selectDates(docs,'2024-02-29','2024-04-10')]){
      for(const center of ['',...Object.keys(d.centers)]){
        const {columns,rows,excluded}=t12Model(d,center)
        const er=incomeStatement(d,12,center)
        assert.equal(columns[0].from,d.range.from)
        assert.equal(columns.at(-1).to,d.range.to)
        assert.equal(columns.length,d===early?2:d===full||d===rolling?12:3)
        assert.equal(excluded,er.excluded)
        assert.equal(rows.length,er.rows.findIndex(r=>r.kind==='pending'))
        assert.ok(rows.every((r,i)=>r.value===er.rows[i].value&&r.value===sum(r.values,n=>n)))
        assert.match(rows.at(-1).label,/antes de reservas e impuestos$/)
        assert.equal(rows.at(-1).value,er.net)
        for(const [i,c] of columns.entries()){
          const year=+c.from.slice(0,4),month=+c.from.slice(5,7)
          const source=docs.find(a=>a.year===year)
          const entries=source.entries.filter(e=>e.date>=d.range.from&&e.date<=d.range.to)
          const monthly=incomeStatement({...source,entries},month,center,true)
          assert.equal(rows.at(-1).values[i],monthly.net)
          for(const row of rows.filter(r=>r.code)){
            assert.equal(row.values[i],monthly.rows.find(r=>r.code===row.code)?.value??0)
          }
        }
      }
    }
  }
  close()
})
test('T12 · meses sin actividad, pérdida y cierres y reaperturas en memoria',()=>{
  const d=firstYear(2026)
  const date='2026-02-09'
  d.entries.push({date,month:2,lines:[{code:'4101',center:'_',debit:4150,credit:0}]})
  const r=t12Model(twelveMonths([d],3))
  assert.deepEqual(r.rows.at(-1).values,[0,-4150,0])
  assert.match(r.rows.at(-1).label,/^Pérdida/)
  const {read,send,close}=sandbox()
  const report=()=>t12Model(twelveMonths([read(2026)],12))
  const before=report()
  send(2026,{action:'annual',reason:'Prueba T12',target:'310302'})
  assert.deepEqual(report().rows,before.rows)
  send(2026,{action:'undoAnnual',reason:'Prueba T12'})
  assert.equal(report().excluded,2)
  assert.deepEqual(report().rows,before.rows)
  close()
})
test('T12 · auxiliar por fecha, impresión, Excel y CSV hasta el resultado antes de reservas e impuestos',async()=>{
  const docs=seed.years.map(y=>books.snapshot(y))
  const ctx=d=>({d,b:book(d,12),company:'Empresa & Cía.',mode:'Consulta',template:true,center:'',ccFilter:()=>''})
  const d=selectDates(docs,'2025-07-13','2026-06-11')
  const html=t12Report(ctx(d)),rows=t12Rows(ctx(d))
  assert.match(html,/Empresa &amp; Cía\./)
  assert.match(html,/data-act="ledger" data-code="51" data-from="2025-07-13" data-to="2025-07-31"/)
  assert.match(html,/data-from="2026-06-01" data-to="2026-06-11"/)
  assert.equal(rows[5].length,15)
  assert.deepEqual(rows[5].slice(-2),['Jun 2026','Total'])
  assert.equal(rows.at(-1).at(-1),incomeStatement(d,6).net)
  const xlsx=await auxiliaryFile(rows,'xlsx','T12').text()
  const csv=await auxiliaryFile(rows,'csv','T12').text()
  assert.match(xlsx,/name="T12"/)
  assert.match(xlsx,/mergeCell ref="A1:O1"/)
  assert.ok(xlsx.includes('<c r="O'+rows.length+'" s="3"><v>'+(incomeStatement(d,6).net/100).toFixed(2)+'</v></c>'))
  assert.ok(csv.endsWith((incomeStatement(d,6).net/100).toFixed(2)))
  for(const out of [html,xlsx,csv]){
    assert.match(out,/antes de reservas e impuestos/)
    assert.doesNotMatch(out,/Reserva legal|ISR|antes de impuesto|del ejercicio|undefined|NaN/)
  }
  const long=ctx(selectDates(docs,'2025-01-01','2026-12-31'))
  assert.equal(t12Report(long).match(/monthlyTable t12Paper/g).length,2)
  assert.match(await auxiliaryFile(t12Rows(long),'xlsx','T12').text(),/mergeCell ref="A1:AA1"/)
})
test('T12 · expandir por rama y contraer sin alterar los totales ni el auxiliar',async()=>{
  const d=twelveMonths([seed],12)
  const ctx={d,b:book(d,12),company:'Prueba',mode:'Consulta',template:true,center:'',ccFilter:()=>''}
  const full={all:true},closed={all:false},manual={all:false,byCode:new Map([['51',true],['5101',true]])}
  const openRows=t12Model(d,'',full).rows
  const folded=t12Model(d,'',closed).rows
  const partial=t12Model(d,'',manual).rows
  const codes=rows=>rows.filter(r=>r.code).map(r=>r.code)
  const expected=d.accounts.filter(a=>[4,5].includes(a.kind)&&a.parent)
  assert.deepEqual(codes(openRows).sort(),expected.map(a=>a.code).sort())
  assert.deepEqual(codes(folded).sort(),expected.filter(a=>a.parent==='4'||a.parent==='5').map(a=>a.code).sort())
  assert.deepEqual(codes(partial).sort(),expected.filter(a=>['4','5','51','5101'].includes(a.parent)).map(a=>a.code).sort())
  assert.deepEqual(openRows.filter(r=>!r.code),folded.filter(r=>!r.code))
  assert.deepEqual(partial.at(-1),folded.at(-1))
  for(const r of openRows.filter(r=>r.code)){
    const kids=openRows.filter(a=>a.code&&ctx.b.map[a.code].parent===r.code)
    assert.equal(r.branch,kids.length>0)
    if(!r.branch)continue
    assert.equal(r.expanded,true)
    assert.equal(r.value,sum(kids,a=>a.value))
    assert.ok(r.values.every((v,i)=>v===sum(kids,a=>a.values[i])))
    for(const a of kids){
      assert.ok(openRows.indexOf(r)<openRows.indexOf(a))
      assert.equal(a.depth,r.depth+1)
    }
  }
  const detail=expected.find(a=>a.parent==='5101')
  const open={...ctx,t12Tree:manual}
  const html=t12Report(open)
  assert.match(html,/Expandir todo/)
  assert.match(html,/Contraer todo/)
  assert.match(html,/data-act="t12Toggle" data-code="5101" aria-expanded="true"/)
  assert.match(html,/data-act="t12Toggle" data-code="48" aria-expanded="false"/)
  assert.ok(!html.includes('data-act="t12Toggle" data-code="'+detail.code+'"'))
  assert.ok(html.includes('data-act="ledger" data-code="'+detail.code+'" data-from="2026-01-01" data-to="2026-01-31"'))
  const exported=t12Rows(open)
  assert.deepEqual(exported.slice(6).map(r=>r[0]).filter(Boolean),codes(partial))
  assert.ok(!t12Rows({...ctx,t12Tree:closed}).some(r=>r[0]===detail.code))
  assert.equal(exported.at(-1).at(-1),incomeStatement(d,12).net)
  for(const format of ['xlsx','csv'])assert.ok((await auxiliaryFile(exported,format,'T12').text()).includes(detail.code))
})
test('T12 · el detalle sigue las cuentas renumeradas, las fechas y el centro de costo',()=>{
  const original=firstYear(2026)
  const group=original.accounts.find(a=>a.code==='51')
  Object.assign(group,{code:'53',reportCode:'51'})
  Object.assign(original.accounts.find(a=>a.code==='5101'),{code:'5301',reportCode:'5101',parent:'53',leaf:false})
  original.accounts.push({code:'530101',name:'Servicios',parent:'5301',kind:5,level:4,leaf:true})
  const add=(date,center,credit)=>original.entries.push({date,month:+date.slice(5,7),lines:[{code:'530101',center,credit,debit:0}]})
  add('2026-02-01','A',500);add('2026-02-15','A',1000);add('2026-02-15','B',2200);add('2026-03-01','A',600)
  const d=selectDates([original],'2026-02-02','2026-03-15')
  const {rows}=t12Model(d,'A',{all:true})
  for(const code of ['53','5301','530101']){
    const lines=rows.filter(r=>r.code===code)
    assert.equal(lines.length,1)
    assert.deepEqual(lines[0].values,[1000,600])
  }
  assert.equal(rows.at(-1).value,1600)
  assert.equal(incomeStatement(d,3,'A').rows.some(r=>r.code==='530101'),false)
})
test('Resultados y patrimonio se conservan al cerrar y reabrir en memoria',()=>{
  const {read,send,close}=sandbox()
  const income=()=>incomeStatement(read(2026),12)
  const statement=()=>balanceSheet(book(read(2026),12),true)
  const before=income(),bg=statement()
  assert.equal(before.excluded,0)
  send(2026,{action:'annual',reason:'Cierre en memoria',target:'310302'})
  assert.equal(income().net,before.net)
  assert.equal(income().excluded,1)
  assert.equal(statement().equity,bg.equity)
  assert.equal(statement().result,0)
  send(2026,{action:'undoAnnual',reason:'Reapertura en memoria'})
  assert.equal(income().net,before.net)
  assert.equal(income().excluded,2)
  assert.equal(statement().result,bg.result)
  assert.equal(statement().equity,bg.equity)
  close()
})
test('Las dos presentaciones del balance, el ER, diario y mayor se generan con los datos disponibles',()=>{
  const {read,close}=sandbox()
  const d=read(2026)
  const ctx={d,b:book(d,12),m:12,company:'Prueba & control',mode:'Local',center:'',template:true,ccFilter:()=>''}
  const er=financialReport(ctx,'income')
  assert.equal((er.match(/class="pending"/g)||[]).length,2)
  assert.ok([...er.matchAll(/<tr class="pending[^>]*>(.*?)<\/tr>/gs)].every(r=>!r[1].includes('data-cents')))
  const vertical=financialReport(ctx,'balance')
  reportPrefs.layout='tee'
  const tee=financialReport(ctx,'balance')
  reportPrefs.layout='vertical'
  assert.ok(vertical.includes('balanceSheet vertical')&&tee.includes('balanceSheet tee'))
  for(const html of [er,tee,vertical,journalReport(ctx),ledgerReport(ctx,'1101')]){
    assert.ok(html.includes('Prueba &amp; control'))
    assert.doesNotMatch(html,/undefined|NaN/)
  }
  close()
})


test('Rango por días, apertura, fechas inclusivas y cierre de cada cuenta entre años',()=>{
  const {read,close}=sandbox()
  for(const local of [false,true]){
    const docs=seed.years.map(y=>local?read(y):books.snapshot(y))
    for(const [from,to] of [['2023-03-01','2027-01-31'],['2024-02-29','2024-02-29'],['2025-12-31','2026-01-20'],['2026-03-14','2026-07-04'],['2026-11-12','2027-01-24'],['2026-12-31','2026-12-31']]){
      const d=selectDates(docs,from,to)
      const ms=+from.slice(5,7),me=+to.slice(5,7)
      const start=d.docs[0],end=d.docs.at(-1)
      for(const center of ['',...Object.keys(d.centers)]){
        const b=book(d,me,center)
        const initial=book({...start,entries:start.entries.filter(e=>e.date<from)},ms,center)
        const final=book({...end,entries:end.entries.filter(e=>e.date<=to)},me,center)
        assert.ok(b.accounts.every(a=>a.opening===initial.map[a.code].balance&&a.balance===final.map[a.code].balance))
        const moves=docs.flatMap(doc=>doc.entries).filter(e=>e.date>=from&&e.date<=to)
        const lines=moves.flatMap(e=>e.lines).filter(l=>!center||l.center===center)
        assert.equal(b.journal.length,lines.length)
        assert.equal(b.debit,sum(lines,l=>l.debit))
        assert.equal(b.credit,sum(lines,l=>l.credit))
        assert.ok(b.accounts.every(a=>a.moves.reduce((v,x)=>v+(x.change??((x.line.debit-x.line.credit)*natural(a.kind))),a.opening)===a.balance))
        const er=incomeStatement(d,me,center)
        const nonClosing=moves.filter(e=>!e.memo.startsWith('CIERRE CONTABLE EJERCICIO/'))
        const profit=sum(nonClosing.flatMap(e=>e.lines).filter(l=>(!center||l.center===center)&&/^[45]/.test(l.code)),l=>l.credit-l.debit)
        assert.equal(er.net,profit)
        if(!center){
          assert.equal(balanceSheet(b,true).gap,0)
          assert.equal(generalLedger(b).debit,b.debit)
          assert.equal(trialModel(b,'all',true,false).credit,b.credit)
          assert.equal(dailyJournal(b).groups.length,b.entries.length)
        }
      }
    }
  }
  close()
})
test('Fechas inválidas, ejercicios incompletos y revisiones distintas no se mezclan',()=>{
  const {read,close}=sandbox()
  const docs=[read(2025),read(2026)]
  for(const [from,to] of [['','2026-04-30'],['2026-04-31','2026-05-01'],['2026-02-29','2026-03-01'],['2026-04-30','2026-04-01'],['2024-01-01','2026-01-01']]){
    assert.throws(()=>selectDates(docs,from,to))
  }
  assert.throws(()=>selectDates([read(2023)],'2023-02-28','2023-04-01'))
  assert.throws(()=>selectDates([docs[0],{...docs[1],revision:999}],'2025-12-01','2026-01-01'))
  assert.throws(()=>selectDates([docs[0],{...docs[1],company:'Otra'}],'2025-12-01','2026-01-01'))
  assert.equal(lastDay(2024,2),'2024-02-29')
  assert.equal(lastDay(2026,12),'2026-12-31')
  assert.equal(auditByDate(docs,'1900-01-01','2100-12-31').length,docs.reduce((n,d)=>n+d.audit.length,0))
  close()
})
test('Cada presentación identifica su período y permite abrir cuentas. El diario separa IDs de distintos años',()=>{
  const docs=[books.snapshot(2026),books.snapshot(2027)]
  const d=selectDates(docs,'2026-11-15','2027-01-31'),b=book(d,1)
  assert.ok(b.hasBridge)
  const ctx={d,b,m:1,company:'Empresa',mode:'FoxPro',center:'',template:true,ccFilter:()=>''}
  const initial={...reportPrefs}
  try{
    const tables=[trialReport(b,d,1,'','FoxPro',ctx),journalReport(ctx),ledgerReport(ctx,'1101'),financialReport(ctx,'income'),financialReport(ctx,'balance')]
    reportPrefs.layout='tee';tables.push(financialReport(ctx,'balance'))
    reportPrefs.ledger='aux'
    const aux=ledgerReport(ctx,b.accounts.find(a=>a.bridge).code)
    assert.match(aux,/Diferencia de apertura de FoxPro/)
    for(const html of tables)assert.match(html,/data-act="ledger"/)
    for(const html of [...tables,aux]){
      assert.match(html,/15\/11\/2026 al 31\/01\/2027/)
      assert.doesNotMatch(html,/NaN|undefined/)
    }
    const line={debit:1,credit:0}
    const duplicate=['2025-12-01','2026-01-01'].map(date=>({e:{date,id:1},line}))
    assert.equal(dailyJournal({journal:duplicate}).groups.length,2)
  }finally{Object.assign(reportPrefs,initial)}
})


test('Libro auxiliar · saldos por movimiento, naturaleza, cuentas sin movimiento, centros y años',()=>{
  const docs=seed.years.map(y=>books.snapshot(y))
  let count=0
  for(const d of docs)for(const {active,month} of d.periods){
    if(!active)continue
    for(const center of ['',...Object.keys(d.centers)]){
      const b=book(d,month,center)
      const all=auxiliaryBook(b,{scope:'all'})
      assert.equal(all.debit,b.debit)
      assert.equal(all.credit,b.credit)
      assert.equal(all.count,b.journal.length)
      if(!center)count+=all.count
      for(const {a,rows} of all.groups){
        assert.ok(a.leaf)
        let running=a.opening
        for(const r of rows){
          if(center)assert.equal(r.line.center,center)
          running+=natural(a.kind)*(r.line.debit-r.line.credit)
          assert.equal(r.running,running)
        }
        assert.equal(running,a.balance)
      }
    }
  }
  assert.equal(count,total.lines)
  const d=selectDates(docs,'2026-11-15','2027-01-31')
  const b=book(d,1)
  const all=auxiliaryBook(b,{scope:'all',includeIdle:true})
  assert.equal(all.groups.length,b.leaves.length)
  assert.ok(all.hasBridge)
  for(const {a,rows} of all.groups)assert.equal(rows.at(-1)?.running??a.opening,a.balance)
  const single=auxiliaryBook(b,{scope:'single',first:'1101'})
  const range=auxiliaryBook(b,{scope:'range',first:'1101',last:'1101'})
  assert.equal(range.debit,single.debit);assert.equal(range.credit,single.credit)
  assert.equal(single.groups[0].rows.at(-1).running,b.map['1101'].balance)
  assert.throws(()=>auxiliaryBook(b,{scope:'range',first:'2',last:'1'}),/inicial/)
  assert.throws(()=>auxiliaryBook(b,{scope:'single',first:'xxx'}),/cuenta/)
})
test('Libro auxiliar · vista, archivos Excel, CSV y TXT, encabezado y centro de costo',async()=>{
  const d=selectDates([seed],'2026-01-01','2026-12-31')
  const center=d.entries[0].lines[0].center,b=book(d,12,center)
  const ctx={d,b,m:12,company:'Empresa & Cía.',mode:'FoxPro',center}
  const prefs={scope:'all',includeIdle:true,auxStamp:false}
  const html=auxiliaryReport(ctx,prefs)
  assert.match(html,/Libro auxiliar del 01 de enero de 2026 al 31 de diciembre de 2026/)
  assert.match(html,/data-act="detail"/)
  assert.doesNotMatch(html,/class="stamp"|NaN|undefined/)
  assert.match(auxiliaryReport(ctx,{...prefs,auxStamp:true}),/class="stamp"/)
  const rows=auxiliaryRows(ctx,prefs)
  assert.deepEqual(rows.at(-1).slice(8),[b.debit,b.credit])
  const lines=rows.slice(6).filter(r=>r[2]&&r[5])
  assert.equal(lines.length,b.journal.length)
  assert.equal(sum(lines,r=>r[8]),b.debit)
  assert.equal(sum(lines,r=>r[9]),b.credit)
  assert.equal(rows.slice(6).filter(r=>r[2]&&!r[5]).length,b.leaves.flatMap(a=>a.moves).filter(r=>r.change).length)
  const testRows=[...rows,['=1+1','Café <&>']]
  const xlsx=auxiliaryFile(testRows,'xlsx')
  const bytes=Buffer.from(await xlsx.arrayBuffer())
  assert.equal(bytes.readUInt32LE(),0x04034b50)
  assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50)
  const contents=bytes.toString()
  assert.match(contents,/Café &lt;&amp;&gt;/)
  assert.doesNotMatch(contents,/<f>/)
  for(const format of ['csv','txt']){
    const str=await auxiliaryFile(testRows,format).text()
    assert.ok(str.includes((b.debit/100).toFixed(2)))
    assert.ok(str.includes("'=1+1"))
  }
})
test('Partidas · las tres plantillas conservan el debe y el haber de cada comprobante',()=>{
  let count=0
  for(const year of seed.years){
    const d=books.snapshot(year),b=book(d,12)
    for(const e of d.entries){
      count++
      for(const [half,concept] of [[false,true],[true,false],[true,true]]){
        const rows=voucherRows(e,b.map,half,concept)
        assert.equal(sum(rows,r=>r.debit),sum(e.lines,r=>r.debit))
        assert.equal(sum(rows,r=>r.credit),sum(e.lines,r=>r.credit))
        assert.equal(rows.filter(r=>!r.group).length,e.lines.length)
        if(half){
          assert.ok(rows.filter(r=>r.debit||r.credit).every(r=>b.map[r.code].level===3))
          assert.ok(rows.filter(r=>!r.group).every(r=>r.depth>0))
        }
      }
    }
  }
  assert.equal(count,total.entries)
})
test('Partidas · formato, controles por número y tipo y distinción de asientos locales',()=>{
  const ctx={d:seed,b:book(seed,12),company:'Prueba'}
  const e={...seed.entries[0],memo:'<empresa>',number:'000011'}
  const local={...e,local:true,id:99999}
  const other={...e,type:'XX',number:'000012'}
  const batch=voucherBatch([e,local,other],{type:e.type,first:'11',last:'000011'})
  assert.equal(batch.length,2)
  assert.throws(()=>voucherBatch(batch,{first:'11',last:'2'}),/inicial/)
  assert.throws(()=>voucherBatch(batch,{last:'1.2'}),/dígitos/)
  for(const format of ['prelim','legal','half']){
    const bands=voucherBands(ctx,local,{format},'01/01/2026')
    const html=bands.sheet(1,bands.html.join(''),bands.totals(100,100))
    assert.match(html,/L·000011/);assert.match(html,/&lt;empresa&gt;/)
    assert.doesNotMatch(html,/undefined|NaN|<empresa>/)
    assert.equal(html.includes('vRun'),format==='prelim')
    assert.equal(html.includes('AUTORIZADO POR'),format!=='prelim')
    assert.equal(html.includes('PARCIALES'),format!=='prelim')
  }
})


// Catálogo de pruebas en SQLite en memoria. Nunca se guarda en una empresa.
function catalogFixture(){
  const tmp=new DatabaseSync(':memory:')
  for(const row of base.prepare("SELECT sql FROM sqlite_master WHERE type='table'").all())tmp.exec(row.sql)
  for(const year of [2025,2026,2027]){
    const d=firstYear(year)
    d.centers['01']='Centro principal'
    if(year===2025)d.openings={1:{all:{1101:50,11:50,1:50,3101:50,31:50,3:50},_:{1101:50,11:50,1:50,3101:50,31:50,3:50}}}
    tmp.prepare('INSERT INTO snapshots VALUES(?,?)').run(year,JSON.stringify(d))
  }
  const db=openBooks(tmp)
  const snapshot=(y=2026)=>db.snapshot(y,true)
  const send=(p,year=2026,role='master')=>db.change(year,{month:12,local:true,token:randomUUID(),revision:snapshot(year).revision,...p},{role,name:role})
  const account=(code,year)=>snapshot(year).accounts.find(a=>a.code===code)
  return {send,snapshot,account,close:db.close}
}


test('Partidas · los importes de captura y los totales en USD conservan los centavos',()=>{
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
  for(const n of [0,1,5,10,29,99,100,1345,100000,123456,102345678,999999999999]){
    assert.equal(cents(usd.format(n/100)),n)
    assert.equal(cents((n/100).toFixed(2)),n)
  }
  for(const [raw,n] of [['',0],['  ',0],['0,01',1],['1234,56',123456],['1234.5',123450],['$ 1,234.56',123456],['1,234,567.89',123456789],['1,000',100000],['123.',12300]])assert.equal(cents(raw),n)
  for(const raw of ['$','-1','-$2.35','1.234','0,123','1,23.45','12,345.678','1,2,3','1.2.3','10,000,000,000.00','1e3','(123.50)','2 000'])assert.ok(Number.isNaN(cents(raw)),raw)
})
test('Partidas · modificar y eliminar con bitácora, sin reutilizar id ni correlativo, con arrastre y conciliación',()=>{
  const {send,snapshot,close}=catalogFixture()
  const line=(code,debit,credit)=>({code,center:'01',debit,credit})
  const sale=n=>[line('1102',n,0),line('5101',0,n)]
  const save={action:'save',date:'2026-12-03',memo:'Servicio',type:'PD',lines:sale(1200)}
  const get=id=>snapshot().entries.find(e=>e.id===id)
  const next=()=>book(snapshot(2027),1,'01').map['1102'].opening
  try{
    const {id}=send(save)
    const original=get(id)
    assert.equal(next(),1200)
    const bank={action:'bankReport',from:'2026-12-01',to:'2026-12-31',code:'1102',closing:1200}
    const key=bankMoves([original],bank.code,bank).rows[0].key
    send({...bank,marked:[key]})
    const edit={action:'editEntry',date:'2026-12-08',memo:'Ajuste al servicio',lines:sale(1500),id,number:9,token:randomUUID(),revision:snapshot().revision}
    assert.equal(send(edit).id,id)
    assert.equal(send(edit).id,id)
    assert.equal(get(id).number,original.number)
    assert.equal(ref(get(id)),ref(original))
    assert.equal(get(id).date,edit.date)
    assert.ok(get(id).lines.every(l=>l.date===edit.date))
    assert.equal(snapshot().entries.length,1)
    assert.equal(next(),1500)
    assert.equal(t12Model(twelveMonths([snapshot()],12)).rows.at(-1).value,1500)
    assert.equal(snapshot().audit[0].action,'Modificación de partida')
    assert.equal(snapshot().bankReports[0].changed,true)
    assert.deepEqual(snapshot().bankReports[0].marked,[])
    const remove={action:'deleteEntry',id,confirm:'yes',reason:'Duplicada',token:randomUUID(),revision:snapshot().revision}
    send(remove)
    send(remove)
    assert.equal(get(id),undefined)
    assert.equal(snapshot().entries.length,0)
    assert.equal(next(),0)
    assert.equal(snapshot().bankReports[0].pending.length,0)
    assert.equal(incomeStatement(snapshot(),12).net,0)
    assert.equal(snapshot().audit[0].action,'Eliminación de partida')
    assert.match(snapshot().audit[0].detail,/PD-000001.*Duplicada/)
    assert.equal(nextNumber(snapshot().entries,12,'PD',snapshot().reservedEntries),2)
    assert.throws(()=>send({...remove,token:randomUUID()}),/cambiaron/)
    assert.throws(()=>send({...edit,token:randomUUID(),revision:snapshot().revision}),Rechazo)
    const second=send(save)
    assert.ok(second.id>id)
    assert.equal(ref(get(second.id)),'PD-000002')
    assert.equal(snapshot().bankReports[0].marked.length,0)
    assert.equal(ref(get(send({...save,type:'IN'}).id)),'IN-000001')
  }finally{close()}
})
test('Partidas · seguridad de los cambios, validaciones de detalle, cierres y reversiones',()=>{
  const {send,snapshot,close}=catalogFixture()
  try{
    const lines=[{code:'1101',center:'_',debit:1100,credit:0},{code:'3101',center:'_',debit:0,credit:1100}]
    const save={action:'save',date:'2026-12-01',type:'PD',memo:'Captura',lines}
    const {id}=send(save)
    const edit={...save,action:'editEntry',id}
    const remove={action:'deleteEntry',id,confirm:'yes',reason:'Duplicada'}
    const denied=()=>{
      for(const p of [edit,remove])assert.throws(()=>send(p),Rechazo)
    }
    const first=snapshot().revision
    for(const role of ['reader','editor'])for(const p of [edit,remove])assert.throws(()=>send(p,2026,role),Rechazo)
    for(const p of [{...remove,confirm:''},{...remove,reason:' '},{...remove,month:11},{...edit,id:999},{...edit,type:'CH'},{...edit,date:'2026-11-30'},{...edit,lines:[lines[0]]},{...edit,lines:[{...lines[0],code:'11'},lines[1]]},{...edit,lines:[...lines,{code:'1101',center:'_',credit:0,debit:0}]}])assert.throws(()=>send(p),Rechazo)
    assert.equal(snapshot().revision,first)
    send({...edit,lines:[lines[0]],acceptDifference:true})
    assert.equal(snapshot().unresolved,1)
    send(edit)
    assert.equal(snapshot().unresolved,0)
    send({action:'close',month:1,reason:'Enero'},2027)
    denied()
    send({action:'reopen',month:1,reason:'Reapertura'},2027)
    send({action:'close',reason:'Diciembre'})
    denied()
    send({action:'reopen',reason:'Reapertura'})
    const rev=send({action:'reverse',id,reason:'Anular'})
    denied()
    for(const p of [edit,remove])assert.throws(()=>send({...p,id:rev.id}),Rechazo)
    send({...save,lines:[lines[0],{...lines[1],code:'5101'}]})
    const annual=send({action:'annual',reason:'Prueba',target:'3102'})
    send({action:'undoAnnual',reason:'Reapertura'})
    for(const p of [edit,remove])assert.throws(()=>send({...p,id:annual.id}),Rechazo)
  }finally{close()}
})
test('Partidas · modificar una copia importada respeta FoxPro y conserva el cheque en cero',()=>{
  const {read,send,close}=sandbox()
  try{
    const source=seed.entries.find(e=>e.month===12&&e.lines.some(l=>!l.debit&&!l.credit))
    assert.ok(source)
    const edit={action:'editEntry',id:source.id,date:source.date,memo:'Anulado · Prueba en memoria',lines:source.lines}
    const bad={...source.lines.find(l=>!l.debit&&!l.credit),rec:99999999}
    assert.throws(()=>send(2026,{...edit,lines:[bad]}),Rechazo)
    send(2026,edit)
    const item=read(2026).entries.find(e=>e.id===source.id)
    assert.equal(item.foxId,source.id)
    assert.equal(ref(item),ref(source))
    assert.equal(item.memo,edit.memo)
    assert.deepEqual(item.lines,source.lines)
    send(2026,{action:'deleteEntry',id:source.id,confirm:'yes',reason:'Control'})
    assert.ok(!read(2026).entries.some(e=>e.id===source.id))
    assert.deepEqual(books.snapshot(2026).entries.find(e=>e.id===source.id),source)
  }finally{close()}
})

test('Banco · importes manuales, marcas por renglón y cálculo en centavos',()=>{
  for(const [raw,n] of [['1,200.49',120049],[' -32,05 ',-3205],['0',0],['0.01',1],['$ 34.10',3410],['',null],['34.725',null],['2.5.1',null],['-',null]])assert.equal(bankCents(raw),n)
  const date='2026-12-01'
  const entry={id:1,type:'PD',number:'000001',date,lines:[3000,-1000,3000,0].map(amount=>({code:'1102',center:'_',debit:Math.max(amount,0),credit:Math.max(0,-amount)}))}
  const {rows,zeros}=bankMoves([entry],'1102',{from:date,to:date})
  assert.equal(zeros,1);assert.equal(rows.length,3)
  assert.notEqual(rows[0].key,rows[2].key)
  const marked=new Set([rows[0].key]),calc=n=>bankTotals(rows,marked,n,5000)
  assert.equal(calc(null).gap,null)
  assert.equal(calc(3000).gap,0)
  assert.equal(calc(2999).gap,-1)
  assert.equal(calc(3000).outgoing,1000)
  assert.equal(calc(3000).incoming,3000)
  assert.equal(calc(3000).adjusted,5000)
  assert.equal(calc(3000).cleared,1)
  const all=bankTotals(rows,new Set(rows.map(r=>r.key)),5000,5000)
  assert.equal(all.pending.length,0);assert.equal(all.gap,0)
})
test('Banco · conserva saldos, gestiona pendientes entre años y protege las marcas',()=>{
  const {send,snapshot,close}=catalogFixture()
  try{
    const save={action:'save',type:'PD',date:'2026-12-01',memo:'Cheque',lines:[
      {code:'3101',center:'_',debit:1100,credit:0},{code:'1102',center:'_',debit:0,credit:1100}]}
    send(save)
    const december={action:'bankReport',from:'2026-12-01',to:'2026-12-31',code:'1102',marked:[],closing:0}
    const january={...december,month:1,from:'2027-01-01',to:'2027-01-31'}
    const original=snapshot()
    const key=bankMoves(original.entries,'1102',december).rows[0].key
    for(const bad of [{code:'11'},{code:'3101'},{code:'1103',marked:[key]},{marked:[key,key]},{marked:['otro']},{from:'2026-12-45'},{to:'2027-01-31'},{closing:null},{closing:1.5}]){
      assert.throws(()=>send({...december,...bad}),Rechazo)
    }
    assert.throws(()=>send(december,2026,'reader'),Rechazo)
    send({...december,from:'2026-12-02'},2026,'editor')
    assert.ok(!previousReport(snapshot().bankReports,'1102',january.from))
    send({action:'close',reason:'Control'})
    send(december)
    const prev=previousReport(snapshot(2027).bankReports,'1102',january.from)
    assert.equal(prev.pending[0].key,key)
    assert.equal(prev.bookBalance,-1100)
    assert.equal(snapshot().audit[0].action,'Conciliación bancaria')
    assert.equal(snapshot().periods[11].closed,true)
    assert.deepEqual(original.entries,snapshot().entries)
    assert.deepEqual(original.openings,snapshot().openings)
    assert.equal(bankMoves([],january.code,january,prev).rows[0].prior,true)
    send({...january,marked:[key],closing:-1100},2027)
    const after=()=>snapshot(2027).bankReports.find(r=>r.from===january.from)
    assert.equal(after().pending.length,0)
    assert.deepEqual(after().marked,[key])
    send({...december,marked:[key],closing:-1100})
    assert.deepEqual(after().marked,[])
    assert.equal(after().changed,true)
    assert.equal(previousReport(snapshot().bankReports,'1102',january.from).pending.length,0)
    send({action:'renumber',code:'1102',newCode:'1107',confirm:'yes'},2027)
    assert.ok(snapshot().bankReports.every(r=>r.code==='1107'))
    assert.equal(book(snapshot(),12).map['1107'].balance,-1100)
    assert.equal(previousReport(snapshot().bankReports,'1107',january.from).marked[0],key)
  }finally{close()}
})
test('Banco · el reporte de Excel y CSV incluye solo el detalle pendiente',async()=>{
  const s={a:{name:'Bancos',code:'1102'},dates:{from:'2026-12-01',to:'2026-12-31'},company:'Prueba',mode:'Local',
    rows:[{date:'2026-12-02',amount:601,ref:'PD-000009',memo:'Marcado',key:'1'},{date:'2026-12-03',amount:-450,ref:'CH-000004',memo:'Cheque pendiente',key:'2'}]}
  const t=bankTotals(s.rows,new Set(['1']),601,151)
  const r=bankExportRows(s,t)
  for(const format of ['csv','xlsx']){
    const file=await auxiliaryFile(r,format,'Conciliación bancaria').text()
    assert.ok(file.includes('Conciliación bancaria')&&file.includes('Cheque pendiente')&&file.includes('4.50'))
    assert.ok(!file.includes('PD-000009')&&!file.includes('Marcado'))
  }
})

test('Catálogo · agregar, cambiar y dar de baja sin alterar ejercicios anteriores ni duplicar cuentas',()=>{
  const {account,send,snapshot,close}=catalogFixture()
  try{
    const original={action:'account',parent:'11',code:'1109',name:'Otra caja'}
    assert.throws(()=>send(original,2026,'reader'),/consulta/)
    send(original)
    assert.equal(account('1109',2025),undefined)
    assert.equal(account('1109',2027).name,'Otra caja')
    assert.throws(()=>send(original),/Ya existe/)
    send({action:'nextYear'},2027)
    send({action:'editAccount',code:'1109',group:'on',name:'Cajas auxiliares'})
    assert.ok(!account('1109',2028).leaf)
    assert.equal(snapshot(2028).accounts.filter(a=>a.code==='1109').length,1)
    send({action:'account',parent:'1109',code:'110901',name:'Caja de sucursal',cost:'on'})
    const child=account('110901',2028)
    assert.equal(child.level,4);assert.equal(child.parent,'1109');assert.ok(child.leaf&&child.cost)
    assert.throws(()=>send({action:'deleteAccount',code:'1109'}),/subcuentas/)
    assert.throws(()=>send({action:'editAccount',code:'1109',name:'Otra',group:'off'}),/subcuentas/)
    const b=book(snapshot(),12)
    const ids=opts=>catalogTree(b,opts).map(r=>r.a.code)
    assert.deepEqual(ids({query:'sucursal'}),['1','11','1109','110901'])
    assert.ok(!ids({folded:new Set(['11'])}).includes('110901'))
    assert.ok(!ids({kind:'2'}).includes('11'))
    send({action:'deleteAccount',code:'110901'})
    send({action:'deleteAccount',code:'1109'})
    for(const y of [2026,2027,2028]){
      assert.ok(!account('1109',y)&&!account('110901',y))
    }
    assert.equal(snapshot().audit.filter(r=>r.action==='Baja de cuenta').length,2)
  }finally{close()}
})

test('Catálogo · protección de saldos, partidas, centros, cuentas de detalle y nivel superior',()=>{
  const {account,send,snapshot,close}=catalogFixture()
  try{
    assert.throws(()=>send({action:'deleteAccount',code:'1101'}),/saldos/)
    assert.throws(()=>send({action:'deleteAccount',code:'1'}),/rubro/)
    for(const [code,parent] of [['110101','1101'],['110101','11'],['1101Z','1'],['12','11'],['110','11'],['1111','1111']]){
      assert.throws(()=>send({action:'account',code,parent,name:'Prueba'}),Rechazo)
    }
    assert.throws(()=>send({action:'editAccount',code:'1102',parent:'21',name:'Otra'}),/superior/)
    const save=(code,center='_')=>send({action:'save',memo:'Control',date:'2026-12-01',type:'PD',acceptDifference:true,lines:[{code,center,debit:150,credit:0},{code:'3101',center:'_',credit:150,debit:0}]})
    assert.throws(()=>save('11'),/detalle/)
    send({action:'editAccount',code:'1102',name:'Bancos',cost:'on'})
    assert.throws(()=>save('1102'),/centro de costo/)
    save('1102','01')
    assert.equal(book(snapshot(2027),1).map['1102'].opening,150)
    assert.equal(book(snapshot(),12).map['11'].balance,200)
    assert.throws(()=>send({action:'deleteAccount',code:'1102'},2025),/movimientos/)
    assert.throws(()=>send({action:'editAccount',code:'1102',name:'Caja',group:'on'}),/movimientos/)
    send({action:'editAccount',code:'1102',name:'Cuenta bancaria'})
    assert.ok(account('1102').leaf&&account('1102').cost)
    assert.equal(account('1102',2025).name,'Bancos')
    assert.equal(account('1102',2027).name,'Cuenta bancaria')
    send({action:'close',reason:'Prueba'})
    assert.throws(()=>send({action:'deleteAccount',code:'1103'}),/mes abierto/)
  }finally{close()}
})

test('Legal por defecto · partida de referencia en carta, 35 renglones, 4 mayores y 16 movimientos',()=>{
  const e=seed.entries.find(e=>e.date==='2026-12-01'&&e.type==='PD'&&+e.number===1)
  const b=book(seed,12)
  const v=voucherBands({b,d:seed,company:'Empresa'},e)
  assert.equal(v.rows.length,35)
  assert.equal(v.rows.filter(r=>r.depth===0).length,4)
  assert.equal(v.rows.filter(r=>!r.group).length,16)
  const debit=sum(e.lines,l=>l.debit),credit=sum(e.lines,l=>l.credit)
  assert.equal(sum(v.rows,r=>r.debit),debit)
  assert.equal(sum(v.rows,r=>r.credit),credit)
  const sheet=v.sheet(1,v.html.join(''),v.totals(debit,credit))
  for(const label of ['vSheet legal','PARTIDAS DE DIARIO No. 000001','01/12/2026','PARCIALES','CARGO','ABONO','TOTALES','HECHO POR','REVISADO POR','AUTORIZADO POR']){
    assert.ok(sheet.includes(label),'Falta '+label)
  }
  assert.ok(!sheet.includes('VALORES EN'))
  assert.equal((sheet.match(/400108/g)||[]).length,1)
})

test('Correlativo local · continúa el importado, no rellena huecos ni reutiliza una reversión',()=>{
  const tmp=new DatabaseSync(':memory:')
  for(const row of base.prepare("SELECT sql FROM sqlite_master WHERE type='table'").all())tmp.exec(row.sql)
  const d=firstYear(2026),date='2026-12-02'
  d.native=false
  const lines=['1101','3101'].map((code,i)=>({code,center:'_',note:'',date,debit:i?0:100,credit:i?100:0}))
  d.entries=['000001','000003'].map((number,i)=>({id:i+1,month:12,type:'PD',date,number,memo:'Importada',lines}))
  tmp.prepare('INSERT INTO snapshots VALUES(?,?)').run(2026,JSON.stringify(d))
  const db=openBooks(tmp)
  const snap=()=>db.snapshot(2026,true)
  const send=p=>db.change(2026,{month:12,local:true,revision:snap().revision,token:randomUUID(),...p},{name:'maestro',role:'master'})
  const get=id=>snap().entries.find(e=>e.id===id)
  const save={action:'save',type:'PD',date,memo:'Control',lines}
  try{
    assert.equal(nextNumber(snap().entries,11,'PD'),1)
    assert.throws(()=>send({...save,lines:[]}),Rechazo)
    const request={...save,number:91,token:randomUUID(),revision:0}
    const {id}=send(request)
    assert.equal(send(request).id,id)
    assert.equal(ref(get(id)),'PD-000004')
    assert.throws(()=>send({...request,token:randomUUID()}),/cambiaron/)
    const rev=send({action:'reverse',id,reason:'Control'})
    assert.equal(ref(get(rev.id)),'PD-000005')
    assert.equal(ref(get(id)),'PD-000004')
    assert.equal(get(id).reversedBy,rev.id)
    assert.equal(ref(get(send({...save,type:'IN'}).id)),'IN-000001')
    const pending=send({...save,acceptDifference:true,lines:lines.slice(0,1)})
    assert.equal(ref(get(pending.id)),'PD-000006')
    send({...save,action:'correct',id:pending.id})
    assert.equal(ref(get(pending.id)),'PD-000006')
    assert.equal(nextNumber(snap().entries,12,'PD'),7)
    assert.deepEqual(db.snapshot(2026).entries.map(ref),['PD-000001','PD-000003'])
    assert.equal(ref({...get(id),sharedNumber:false}),'L·PD-000004')
  }finally{db.close()}
})

test('Cambio de número · autorización, vista previa sin escritura, validaciones y reversión',()=>{
  const {send,snapshot,account,close}=catalogFixture()
  try{
    const save={action:'save',type:'PD',date:'2026-12-01',memo:'Prueba',lines:[
      {code:'1101',center:'01',debit:200,credit:0},{code:'3101',center:'01',debit:0,credit:200}]}
    const {id}=send(save)
    const move={action:'renumber',code:'1101',newCode:'1109',confirm:'yes'}
    const preview={...move,action:'previewRenumber'}
    for(const role of ['editor','reader'])for(const p of [move,preview])assert.throws(()=>send(p,2026,role),Rechazo)
    for(const newCode of ['1101','1102','110201','110','2104','11','11-1','','110000000000001']){
      assert.throws(()=>send({...move,newCode}),Rechazo)
    }
    assert.throws(()=>send({...move,code:'1',newCode:'8'}),Rechazo)
    assert.throws(()=>send({...move,confirm:''}),Rechazo)
    const before=snapshot()
    const plan=send(preview)
    assert.deepEqual(plan.years,[2025,2026,2027])
    assert.equal(plan.movements,1);assert.equal(plan.entries,1)
    assert.deepEqual(snapshot(),before)
    const change={...move,revision:before.revision,token:randomUUID()}
    send(change);send(change)
    assert.throws(()=>send({...change,token:randomUUID()}),/cambiaron/)
    assert.equal(snapshot().revision,before.revision+1)
    assert.ok(snapshot().audit[0].detail.includes('1101 → 1109'))
    for(const y of plan.years){
      assert.ok(!account('1101',y)&&account('1109',y).leaf)
      assert.ok(snapshot(y).accountLocks['1109'])
    }
    assert.equal(book(snapshot(2025),12).map['1109'].balance,50)
    assert.equal(book(snapshot(2026),12).map['1109'].balance,250)
    assert.equal(book(snapshot(2027),1,'01').map['1109'].opening,200)
    assert.equal(snapshot().entries[0].lines[0].code,'1109')
    assert.throws(()=>send(save),/detalle/)
    assert.throws(()=>send({action:'deleteAccount',code:'1109'}),/movimientos/)
    send({action:'reverse',id,reason:'Control'})
    assert.equal(book(snapshot(2027),1).map['1109'].opening,50)
    send({action:'close',reason:'Control'})
    assert.throws(()=>send({...move,code:'1109',newCode:'1101'}),/abierto/)
  }finally{close()}
})

test('Cambio de rama · conserva los sufijos, el árbol y los ejercicios nuevos sin duplicar ni revivir códigos',()=>{
  const {send,snapshot,close}=catalogFixture()
  try{
    const add=(code,name)=>send({action:'account',code,parent:'11',name})
    const move=(code,newCode)=>send({action:'renumber',code,newCode,confirm:'yes'})
    add('1109','Otro detalle')
    assert.throws(()=>move('11','12345678901234'),/14 caracteres/)
    move('1109','1108')
    add('1109','Nueva cuenta')
    move('11','13')
    send({action:'nextYear'},2027)
    move('13','11')
    move('1109','1107')
    for(const year of [2026,2027,2028]){
      const d=snapshot(year),b=book(d,12)
      assert.equal(b.accounts.length,Object.keys(b.map).length)
      assert.equal(b.map['1108'].name,'Otro detalle')
      assert.equal(b.map['1107'].name,'Nueva cuenta')
      assert.ok(!b.map['1109']&&!b.map['13'])
      assert.ok(b.leaves.every(a=>a.code.startsWith(a.parent)))
      assert.equal(b.map['11'].balance,50)
    }
  }finally{close()}
})

test('Renumeración en copia de consulta · conserva cada saldo, libro de FoxPro, ER, balance y centros',()=>{
  const tmp=new DatabaseSync(':memory:')
  for(const row of base.prepare("SELECT sql FROM sqlite_master WHERE type='table'").all())tmp.exec(row.sql)
  for(const {year,content} of base.prepare('SELECT * FROM snapshots').all())tmp.prepare('INSERT INTO snapshots VALUES(?,?)').run(year,content)
  const db=openBooks(tmp)
  const snap=y=>db.snapshot(y,true)
  const send=p=>db.change(2026,{month:12,local:true,token:randomUUID(),revision:snap(2026).revision,...p},{role:'master',name:'maestro'})
  try{
    const originals=seed.years.map(snap)
    for(const [code,newCode] of [['51','53'],['1101','1191']]){
      const preview=send({action:'previewRenumber',code,newCode})
      assert.ok(preview.entries>0&&preview.changes.length>1)
      send({action:'renumber',code,newCode,confirm:'yes'})
    }
    const translate=c=>c.replace(/^51/,'53').replace(/^1101/,'1191')
    for(const d of originals){
      const after=snap(d.year)
      assert.deepEqual(db.snapshot(d.year),books.snapshot(d.year))
      assert.equal(after.entries.length,d.entries.length)
      assert.ok(after.entries.every(e=>e.lines.every(l=>after.accounts.some(a=>a.leaf&&a.code===l.code))))
      for(const month of [1,6,12]){
        if(!d.periods[month-1].active)continue
        for(const center of ['',...Object.keys(d.centers)]){
          const old=book(d,month,center),now=book(after,month,center)
          for(const a of old.accounts){
            const r=now.map[translate(a.code)]
            assert.equal(r.opening,a.opening);assert.equal(r.debit,a.debit)
            assert.equal(r.credit,a.credit);assert.equal(r.balance,a.balance)
          }
          for(const k of ['net','gross','operating'])assert.equal(incomeStatement(d,month,center)[k],incomeStatement(after,month,center)[k])
          const bg=b=>balanceSheet(b,true).vertical.map(r=>[r.label,r.value])
          assert.deepEqual(bg(old).sort(),bg(now).sort())
        }
      }
    }
    const range=selectDates(seed.years.map(snap),'2025-12-15','2026-03-30')
    const b=book(range,3)
    assert.ok(b.map['1191']&&!b.map['1101'])
    assert.equal(auxiliaryBook(b,{scope:'single',first:'1191'}).debit,b.map['1191'].debit)
    assert.ok(incomeStatement(range,3).rows.some(r=>r.code==='53'))
  }finally{db.close()}
})

test('Buscador de cuentas · códigos, palabras, tildes y nombres duplicados',()=>{
  const items=[
    {code:'1102',name:'Depósitos en bancos'},
    {code:'1101A',name:'Caja chica'},
    {code:'2101',name:'Caja chica'},
    {code:'1101',name:'Caja'}
  ]
  const codes=q=>accountMatches(items,q).map(a=>a.code)
  assert.deepEqual(codes('1101'),['1101','1101A'])
  assert.deepEqual(codes('caja'),['1101','1101A','2101'])
  assert.deepEqual(codes('banc DEPos'),['1102'])
  assert.deepEqual(codes('caja 110'),['1101A','1101'])
  assert.deepEqual(codes('9999'),[])
  assert.equal(exactAccount(items,'1101a'),items[1])
  assert.equal(exactAccount(items,'1102 · DEPOSITOS EN BANCOS'),items[0])
  assert.equal(exactAccount(items,'depositos en bancos'),items[0])
  assert.equal(exactAccount(items,'caja chica'),undefined)
  assert.equal(exactAccount(items,'11'),undefined)
  assert.equal(exactAccount(items,''),undefined)
})

test('Partidas · tipos por empresa, validación, auditoría y correlativo propio',()=>{
  const {send,snapshot,close}=catalogFixture()
  try{
    const add={action:'addType',code:'nc',name:'  Nota de  crédito '}
    const token=randomUUID()
    assert.throws(()=>send(add,2026,'reader'),/consulta/)
    assert.throws(()=>send({...add,role:'master'},2026,'editor'),/maestro/)
    for(const code of ['','PD','pD','xx-1','<a>','1234567'])assert.throws(()=>send({...add,code}),Rechazo)
    for(const name of ['','diário','x'.repeat(61)])assert.throws(()=>send({...add,name}),Rechazo)
    const created=send({...add,token})
    assert.equal(created.code,'NC')
    assert.deepEqual(send({...add,token}),created)
    assert.throws(()=>send(add),/código/)
    assert.throws(()=>send({...add,code:'NC2',name:'NOTA DE CREDITO'}),/nombre/)
    for(const y of [2025,2026,2027])assert.equal(snapshot(y).types.NC,'Nota de crédito')
    assert.equal(snapshot().audit.filter(r=>r.action==='Alta de tipo de comprobante').length,1)
    assert.equal(snapshot().entries.length,0)
    assert.equal(snapshot().revision,1)
    const payload={action:'save',date:'2026-12-03',memo:'Prueba',type:'NC',lines:[
      {code:'1101',center:'_',debit:500,credit:0},
      {code:'5101',center:'_',debit:0,credit:500}
    ]}
    assert.throws(()=>send({...payload,type:'ZZ'}),/inválido/)
    assert.throws(()=>send({...payload,lines:[{...payload.lines[0],code:'11'},payload.lines[1]]}),/detalle/)
    send(payload,2026,'editor')
    send({...payload,type:'PD'})
    send({...payload,date:'2026-12-05'})
    send({...payload,date:'2026-11-05',month:11})
    const d=snapshot()
    const groups=entryGroups(d.types,book(d,12).entries)
    assert.equal(groups.get('').length,3)
    assert.deepEqual(groups.get('NC').map(ref),['NC-000001','NC-000002'])
    assert.deepEqual(groups.get('PD').map(ref),['PD-000001'])
    assert.deepEqual(groups.get('CH'),[])
    assert.equal(ref(book(d,11).entries[0]),'NC-000001')
    assert.deepEqual(voucherBatch(groups.get(''),{type:'NC',first:'',last:''}),groups.get('NC'))
    const range=selectDates([d],'2026-11-01','2026-12-03')
    assert.equal(entryGroups(range.types,book(range,12,'_').entries).get('NC').length,2)
    send({action:'nextYear'},2027)
    assert.equal(snapshot(2028).types.NC,'Nota de crédito')
  }finally{close()}
})

test('Partidas · el alta de comprobante solo modifica el catálogo local',()=>{
  const {read,send,close}=sandbox()
  try{
    const orig=read(2026)
    const code='QA01'
    send(2026,{action:'addType',code,name:'Tipo de prueba'})
    const after=read(2026)
    assert.equal(after.types[code],'Tipo de prueba')
    assert.equal(books.snapshot(2026,false).types[code],undefined)
    assert.deepEqual(after.entries,orig.entries)
    assert.deepEqual(after.openings,orig.openings)
    assert.deepEqual(after.periods,orig.periods)
  }finally{close()}
})

test('T12 balance · saldos al corte, variaciones, centros, años y meses parciales',()=>{
  for(const local of [false,true]){
    const docs=[2025,2026].map(y=>books.snapshot(y,local))
    const range=selectDates(docs,'2025-10-19','2026-03-10')
    for(const center of ['',...Object.keys(range.centers)]){
      const model=balanceT12(range,center,{all:true},true)
      assert.equal(model.columns.length,6)
      assert.equal(model.columns[0].from,range.range.from)
      assert.equal(model.columns.at(-1).to,range.range.to)
      const start=book(range,3,center)
      for(const [i,col] of model.columns.entries()){
        const cut=book(selectDates(docs,col.from,col.to),+col.to.slice(5,7),center)
        const bg=balanceSheet(cut,true)
        for(const k of ['assets','liabilities','equity','total','result','gap'])assert.equal(model.totals[i][k],bg[k])
        for(const row of model.rows.filter(r=>r.code)){
          assert.equal(row.values[i],cut.map[row.code]?.balance||0)
          assert.equal(row.opening,start.map[row.code]?.opening||0)
          assert.equal(row.value,row.values.at(-1)-row.opening)
        }
      }
      assert.equal(model.rows.at(-2).values.at(-1),balanceSheet(start).total)
      assert.equal(balanceT12(range,center,{all:false}).rows.filter(r=>r.code).length,3)
    }
  }
})

test('T12 balance · arrastre de efectivo, auxiliares, Excel y CSV sin sumar saldos',async()=>{
  const d=firstYear(2026)
  d.openings={1:{all:{1:8000,11:8000,1101:8000,3:8000,31:8000,3101:8000}},2:{all:{1:8000,11:8000,1101:8000,3:8000,31:8000,3101:8000}}}
  const doc=twelveMonths([d],2),model=balanceT12(doc)
  assert.deepEqual(model.rows[0].values,[8000,8000])
  assert.equal(model.rows[0].value,0)
  assert.equal(model.rows.at(-1).value,0)
  const ctx={d:doc,b:book(doc,2),m:2,center:'',t12View:'balance',company:'Prueba & Cía',mode:'Local',ccFilter:()=>''}
  const rows=t12Rows(ctx),html=t12Report(ctx,true)
  assert.deepEqual(rows[5].slice(-3),['Ene 2026','Feb 2026','Variación'])
  assert.deepEqual(rows[6].slice(-3),[8000,8000,0])
  assert.match(html,/data-code="1101" data-from="2026-02-01" data-to="2026-02-28"/)
  assert.match(html,/T12 · Balance general por mes/)
  assert.match(html,/data-act="t12Expand"/)
  const xlsx=await auxiliaryFile(rows,'xlsx','T12 Balance general').text()
  assert.match(xlsx,/mergeCell ref="A1:E1"/)
  assert.match(xlsx,/Variación/)
  assert.match(await auxiliaryFile(rows,'csv').text(),/80.00,80.00,0.00/)
})

test('Flujo indirecto · cada mes importado concilia con el balance y el resultado',()=>{
  for(const year of seed.years)for(const local of [true,false]){
    const d=books.snapshot(year,local)
    let sumChange=0
    for(const p of d.periods.filter(p=>p.active)){
      const f=cashFlow(d,p.month,true)
      const balance=book(d,p.month).map['1101']
      assert.equal(f.start,balance.opening)
      assert.equal(f.end,balance.balance)
      assert.equal(f.profit,incomeStatement(d,p.month,'',true).net)
      assert.equal(f.start+f.operating+f.investing+f.financing,f.end)
      assert.equal(f.gap,0)
      sumChange+=f.change
    }
    const last=d.periods.filter(p=>p.active).at(-1).month
    const f=cashFlow(d,last)
    assert.equal(f.change,sumChange)
    assert.equal(f.gap,0)
  }
})
test('Flujo indirecto · movimientos de operación, inversión y financiación sin duplicar operaciones no monetarias',()=>{
  const d=firstYear(2026)
  for(const [code,name,parent] of [['12','Activo no corriente','1'],['1201','Equipo','12'],['1203','Depreciación acumulada','12'],['2201','Préstamos','2'],['5201','Ganancia en venta de equipo','5']]){
    d.accounts.push({code,name,parent,kind:+code[0],leaf:code.length===4,level:code.length===4?3:2})
  }
  function move(day,items){
    const date='2026-01-'+String(day).padStart(2,'0')
    d.entries.push({id:day,month:1,date,number:day,type:'PD',memo:'Asiento',lines:items.map(([code,n])=>({code,date,center:'_',note:'',debit:Math.max(n,0),credit:Math.max(-n,0)}))})
  }
  move(1,[['1101',20000],['3101',-20000]])
  move(2,[['1102',10000],['1101',-10000]])
  move(3,[['1103',3000],['5101',-3000]])
  move(4,[['1101',1500],['1103',-1500]])
  move(5,[['1201',5000],['1102',-5000]])
  move(6,[['4101',1000],['1203',-1000]])
  move(7,[['1201',15000],['2201',-15000]])
  move(8,[['1102',9000],['2201',-9000]])
  move(9,[['2201',2000],['4101',200],['1102',-2200]])
  move(10,[['1201',12000],['2101',-12000]])
  let f=cashFlow(d,1)
  assert.equal(f.profit,1800)
  assert.equal(f.operating,1300)
  assert.equal(f.investing,-5000)
  assert.equal(f.financing,27000)
  assert.equal(f.gap,0)
  assert.equal(f.excluded,2)
  assert.ok(f.review.some(r=>r.e.id===9))
  move(11,[['1102',4800],['1203',1000],['1201',-5000],['5201',-800]])
  f=cashFlow(d,1)
  assert.equal(f.operating,1300)
  assert.equal(f.investing,-200)
  assert.equal(f.gap,0)
  const partial=cashFlow(selectDates([d],'2026-01-04','2026-01-06'),1)
  assert.equal(partial.start,20000)
  assert.equal(partial.operating,1500)
  assert.equal(partial.end,16500)
  assert.equal(partial.gap,0)
  move(12,[['1101',500]])
  const pending=cashFlow(d,1)
  assert.equal(pending.gap,500)
  assert.equal(pending.review.at(-1).e.id,12)
})

test('Flujo indirecto · una salida al banco no se atribuye al préstamo de otra operación del comprobante',()=>{
  for(const grouped of [false,true]){
    const d=firstYear(2026)
    d.accounts.push({code:'2201',name:'Préstamo',parent:'2',kind:2,level:2,leaf:true})
    const date='2026-01-17'
    const raw=[['4101',1000,'Comisión'],['1103',130,'Comisión'],['1101',-1130,'Comisión'],
      ['2201',5944,'Reclasificación'],['4101',49,'Reclasificación'],['2101',-5993,'Reclasificación']]
    if(grouped)raw.sort((a,b)=>b[1]-a[1])
    d.entries.push({id:1,month:1,date,number:1,type:'PD',memo:'Varios',
      lines:raw.map(([code,n,note])=>({code,date,center:'_',note:grouped?note:'',debit:Math.max(n,0),credit:Math.max(-n,0)}))})
    const f=cashFlow(d,1)
    assert.equal(f.operating,-1130)
    assert.equal(f.financing,0)
    assert.equal(f.gap,0)
    assert.match(f.review[0].reason,grouped?/descripción/:/bloques/)
  }
})

test('Flujo indirecto · rangos, cierres, reaperturas y exportación en dólares',async()=>{
  const {read,send,close}=sandbox()
  try{
    const before=cashFlow(read(2026),12)
    send(2026,{action:'annual',reason:'Prueba del flujo',target:'310302'})
    for(const current of [cashFlow(read(2026),12),afterReopen()]){
      for(const k of ['start','end','operating','investing','financing','profit','change','gap'])assert.equal(current[k],before[k])
    }
    function afterReopen(){
      send(2026,{action:'undoAnnual',reason:'Prueba del flujo'})
      return cashFlow(read(2026),12)
    }
    const d=selectDates([read(2025),read(2026)],'2025-09-05','2026-06-17')
    const f=cashFlow(d,6)
    const ctx={d,b:book(d,6),m:6,center:'',company:'Prueba & Cía.',mode:'Local',ccFilter:()=>''}
    const prev=reportPrefs.flowDetail
    try{
      reportPrefs.flowDetail=true
      const html=financialReport(ctx,'cashflow'),rows=cashFlowRows(ctx)
      assert.equal(f.gap,0)
      assert.equal(f.start,ctx.b.map['1101'].opening)
      assert.equal(f.end,ctx.b.map['1101'].balance)
      assert.ok(rows.some(r=>r[1]==='Flujo neto de operación'&&r[2]===f.operating))
      assert.match(html,/data-act="ledger" data-code="1101/)
      for(const out of [html,...await Promise.all(['xlsx','csv'].map(type=>auxiliaryFile(rows,type,'Flujo de efectivo').text()))]){
        assert.match(out,/Método indirecto/)
        assert.match(out,/05\/09\/2025 al 17\/06\/2026/)
        assert.match(out,/Diferencia por conciliar/)
        assert.doesNotMatch(out,/NaN|undefined/)
      }
    }finally{reportPrefs.flowDetail=prev}
  }finally{close()}
})

test('Excel · formato contable USD para importes y totales, códigos de texto y celdas vacías',async()=>{
  const rows=[['Empresa'],['Prueba'],['USD'],[],[],['Código','Concepto','Mes','Total'],
    ['00001','Prueba',0,123400],['','Resultado',null,-5678]]
  for(const title of ['T12','T12 Balance general','Flujo de efectivo','Conciliación bancaria','Libro auxiliar','ER por centro de costo']){
    const xml=await auxiliaryFile(rows,'xlsx',title).text()
    assert.ok(xml.includes('numFmtId="164" formatCode="_(&quot;$&quot;* #,##0.00_);_(&quot;$&quot;* (#,##0.00);_(&quot;$&quot;* &quot;-&quot;??_);_(@_)"'))
    assert.equal([...xml.matchAll(/<xf numFmtId="164"/g)].length,2)
    assert.match(xml,/<c r="A7" t="inlineStr" s="0"><is><t xml:space="preserve">00001</)
    assert.ok(xml.includes('<c r="C7" s="2"><v>0.00</v>'))
    assert.ok(xml.includes('<c r="D7" s="2"><v>1234.00</v>'))
    assert.match(xml,/<c r="D8" s="[23]"><v>-56\.78<\/v>/)
    assert.doesNotMatch(xml,/<c r="C8"/)
  }
  const csv=await auxiliaryFile(rows,'csv','T12').text()
  assert.match(csv,/"00001","Prueba",0\.00,1234\.00/)
  assert.match(csv,/"Resultado",,-56\.78/)
})

test('Excel · diario, mayor, comprobación y estados respetan el período y el formato contable',async()=>{
  const d=selectDates([seed],'2026-01-05','2026-06-17')
  const b=book(d,6),ctx={d,b,m:6,center:'',company:'Prueba',mode:'Local',template:true}
  const previous={...reportPrefs},trial={...trialPrefs}
  const check=async(page,report,code)=>{
    const sheet=reportSheet(ctx,page,report,code)
    assert.equal(sheet.widths.length,sheet.rows[5].length)
    const xml=await auxiliaryFile(sheet.rows,'xlsx',sheet.title,sheet).text()
    assert.ok(xml.includes('numFmtId="164"'))
    const values=sheet.rows.flat().filter(v=>typeof v==='number')
    assert.ok(values.length>0)
    assert.deepEqual([...xml.matchAll(/<c r="[A-Z]+\d+" s="[23]"><v>(-?\d+\.\d\d)<\/v>/g)].map(m=>m[1]),values.map(n=>(n/100).toFixed(2)))
    assert.doesNotMatch(xml,/undefined|NaN|<f>/)
    return sheet.rows
  }
  try{
    assert.deepEqual((await check('journal')).at(-1).slice(-2),[b.debit,b.credit])
    reportPrefs.ledger='general'
    assert.deepEqual((await check('ledger')).at(-1).slice(-2),[b.debit,b.credit])
    reportPrefs.ledger='aux'
    assert.equal((await check('ledger','','1101')).at(-1).at(-1),b.map['1101'].balance)
    for(const monthly of [true,false]){
      Object.assign(trialPrefs,{depth:'detail',monthly,delta:true})
      const rows=await check('trial')
      assert.deepEqual(rows.at(-4).slice(-2),[b.debit,b.credit])
      assert.equal(rows[6].length,rows[5].length)
    }
    const income=await check('reports','income')
    assert.equal(income.at(-1).at(-1),incomeStatement(d,6).net)
    assert.ok(income.find(row=>row[1]==='ISR').slice(-2).every(v=>v==null))
    for(const layout of ['tee','vertical']){
      reportPrefs.layout=layout
      const rows=await check('reports','balance')
      assert.equal(rows.find(row=>row.includes('Total pasivo y patrimonio')).at(-1),balanceSheet(b).total)
    }
  }finally{Object.assign(reportPrefs,previous);Object.assign(trialPrefs,trial)}
})

test.after(()=>books.close())
