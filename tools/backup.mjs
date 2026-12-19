import {options} from './connections.mjs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {mkdirSync,renameSync,existsSync} from 'node:fs'

const db=options()
const root=join(process.env.LOCALAPPDATA,'LotoPharelioV2')
const backups=join(root,'backups')
mkdirSync(backups,{recursive:true})
const file=join(backups,'loto-'+new Date().toISOString().replace(/[:.]/g,'-')+'.dump')
if(existsSync(file)||existsSync(file+'.tmp'))throw Error('Ya existe el archivo.')
const bin=name=>join(root,'pgsql','bin',name+'.exe')
execFileSync(bin('pg_dump'),['-w','-h',db.host,'-p',String(db.port),'-U',db.user,'-d',db.database,
  '--format=custom','--file',file+'.tmp'],{windowsHide:true,env:{...process.env,PGPASSWORD:db.password}})
const list=execFileSync(bin('pg_restore'),['--list',file+'.tmp'],{windowsHide:true,encoding:'utf8'})
for(const table of ['seeds','entries','users','changes','years']){
  if(!list.includes('TABLE DATA loto '+table+' '))throw Error('Revisá la copia. Falta '+table)
}
renameSync(file+'.tmp',file)
console.log('Archivo de respaldo local con índice verificado · '+file)
