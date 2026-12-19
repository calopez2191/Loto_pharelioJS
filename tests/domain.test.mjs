import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {books,plan,Rechazo} from '../src/domain/libros.mjs'
import {firstYear} from '../src/domain/ejercicios.mjs'
import {book,cents,nextNumber,trialModel} from '../src/domain/modelo.mjs'
const master={name:'maestro',role:'master'}
function example(){
  const seeds=[firstYear(2026),firstYear(2027)],events=[]
  const current=()=>books('Prueba',seeds,events)
  const save=(p={},actor=master)=>{
    const req={action:'save',month:1,date:'2026-01-05',type:'PD',memo:'Apertura',local:true,
      token:randomUUID(),revision:events.length,lines:[{code:'1101',debit:1200,credit:0,center:'_'},
      {code:'3101',debit:0,credit:1200,center:'_'}],...p}
    const {event}=plan(current(),2026,req,actor)
    events.push({event,year:2026,seq:events.length+1,time:new Date().toISOString()})
    return event
  }
  return {current,save}
}
test('El arrastre de diciembre llega al año siguiente sin posteo',()=>{
  const {current,save}=example()
  save()
  assert.equal(book(current()[1],1).map['1101'].opening,1200)
  assert.equal(trialModel(book(current()[0],1),'all',true,false).debit,1200)
})
test('Se reservan los números eliminados',()=>{
  const {save,current}=example()
  const {entry}=save()
  save({action:'deleteEntry',id:entry.id,confirm:'yes',reason:'Prueba'})
  const d=current()[0]
  assert.equal(nextNumber(d.entries,1,'PD',d.reservedEntries),2)
})
test('Los permisos se toman del servidor',()=>{
  const {save}=example()
  assert.throws(()=>save({role:'master'},{name:'consulta',role:'reader'}),Rechazo)
})
test('El cierre detecta diferencias y protege la serie',()=>{
  const {save}=example()
  save({acceptDifference:true,lines:[{code:'1101',debit:1500,credit:0,center:'_'}]})
  assert.throws(()=>save({action:'close',reason:'Prueba'}),Rechazo)
})
test('Importes en centavos y formato moneda',()=>{
  assert.equal(cents('$1,290.01'),129001)
  assert.equal(cents('3,01'),301)
  assert.ok(Number.isNaN(cents('3.001')))
})
