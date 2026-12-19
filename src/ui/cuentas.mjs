// El buscador recibe solo las cuentas permitidas para cada operación.
const normal=s=>s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')
const label=a=>a.code?a.code+' · '+a.name:a.name

export function accountMatches(items,query){
  const q=normal(query)
  if(!q)return items
  const words=q.split(/[ ·]+/).filter(Boolean)
  const exact=[],named=[],prefix=[],other=[]
  for(const item of items){
    const code=normal(item.code),name=normal(item.name)
    if(code===q||normal(label(item))===q)exact.push(item)
    else if(name===q)named.push(item)
    else if(code.startsWith(q)||name.startsWith(q))prefix.push(item)
    else if(words.length&&words.every(word=>code.includes(word)||name.includes(word)))other.push(item)
  }
  return [...exact,...named,...prefix,...other]
}

export function exactAccount(items,query){
  const q=normal(query)
  if(!q)return
  const found=items.find(a=>normal(a.code)===q||normal(label(a))===q)
  if(found)return found
  const named=items.filter(a=>normal(a.name)===q)
  if(named.length===1)return named[0]
}

let sequence=0
let dismiss=null
export function closePicker(){dismiss?.()}

// La lista se coloca fuera de la tabla para evitar el recorte al desplazarse.
// En captura, un texto incompleto borra el código enviado inmediatamente.
export function bindAccount(input,items,initial,{draft,commit,restore=false}={}){
  let selected=items.find(a=>a.code===initial),list,results=[],cursor=-1,moved=false
  const id='account-list-'+(++sequence)
  input.classList.add('accountInput')
  input.setAttribute('role','combobox')
  input.setAttribute('aria-autocomplete','list')
  input.setAttribute('aria-expanded','false')
  input.autocomplete='off'
  input.spellcheck=false
  input.placeholder='Código o nombre'
  function display(){
    input.value=selected?label(selected):''
    input.title=input.value
    input.setCustomValidity('')
    input.removeAttribute('aria-invalid')
  }
  display()
  function position(){
    if(!input.isConnected)return hide()
    const box=input.getBoundingClientRect()
    const width=Math.min(innerWidth-20,Math.max(390,box.width))
    const below=innerHeight-box.bottom-12,above=box.top-12
    const up=below<210&&above>below
    Object.assign(list.style,{width:width+'px',left:Math.max(10,Math.min(box.left,innerWidth-width-10))+'px',
      top:up?'auto':(box.bottom+4)+'px',bottom:up?(innerHeight-box.top+4)+'px':'auto',
      maxHeight:Math.max(60,Math.min(285,up?above:below))+'px'})
  }
  function hide(){
    if(!list)return
    list.remove()
    list=null;cursor=-1;dismiss=null
    input.setAttribute('aria-expanded','false')
    input.removeAttribute('aria-controls')
    input.removeAttribute('aria-activedescendant')
    window.removeEventListener('resize',position)
    document.removeEventListener('scroll',position,true)
  }
  function choose(a){
    const changed=a?.code!==selected?.code
    selected=a
    hide()
    display()
    draft?.(a)
    if(changed)commit?.(a)
  }
  function highlight(index){
    list.children[cursor]?.setAttribute('aria-selected','false')
    cursor=index
    const option=list.children[cursor]
    if(!option){input.removeAttribute('aria-activedescendant');return}
    option.setAttribute('aria-selected','true')
    input.setAttribute('aria-activedescendant',option.id)
    if(option.offsetTop<list.scrollTop)list.scrollTop=option.offsetTop
    if(option.offsetTop+option.offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop=option.offsetTop+option.offsetHeight-list.clientHeight
  }
  function show(query){
    if(!list){
      closePicker()
      dismiss=hide
      list=document.createElement('div')
      list.className='accountMatches';list.id=id
      list.setAttribute('role','listbox')
      list.setAttribute('aria-label',input.getAttribute('aria-label')||'Cuentas')
      input.setAttribute('aria-expanded','true')
      input.setAttribute('aria-controls',id)
      list.addEventListener('mousedown',e=>e.preventDefault())
      list.addEventListener('click',e=>{
        const row=e.target.closest('[role=option]')
        if(row)choose(results[+row.dataset.index])
      })
      const host=input.closest('dialog')||document.body
      host.append(list)
      window.addEventListener('resize',position)
      document.addEventListener('scroll',position,true)
    }
    moved=false
    results=accountMatches(items,query)
    const rows=document.createDocumentFragment()
    results.forEach((a,i)=>{
      const row=document.createElement('div')
      row.setAttribute('role','option');row.setAttribute('aria-selected','false')
      row.dataset.index=i;row.id=id+'-'+i
      const code=document.createElement('b'),name=document.createElement('span')
      code.textContent=a.code||'—';name.textContent=a.name
      row.append(code,name);rows.append(row)
    })
    if(!results.length){
      const empty=document.createElement('p')
      empty.setAttribute('role','status');empty.textContent='Sin coincidencias'
      rows.append(empty)
    }
    list.replaceChildren(rows)
    list.scrollTop=0;position()
    highlight(query.trim()&&results.length?0:input.value?results.indexOf(selected):-1)
  }
  const current=()=>selected&&input.value===label(selected)?'':input.value
  input.addEventListener('focus',()=>{input.select();show(current())})
  input.addEventListener('click',()=>{if(!list){input.select();show(current())}})
  input.addEventListener('input',()=>{
    const a=exactAccount(items,input.value)
    if(!restore){
      input.setCustomValidity(a?'':'Seleccioná una cuenta de la lista.')
      if(a)input.removeAttribute('aria-invalid')
      else input.setAttribute('aria-invalid','true')
    }
    input.title=''
    draft?.(a)
    show(input.value)
  })
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return
    if(e.key==='Escape'&&list){
      e.preventDefault();e.stopPropagation()
      choose(selected)
    }else if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      if(!list)show(current())
      moved=true
      if(results.length)highlight(e.key==='ArrowDown'?Math.min(cursor+1,results.length-1):cursor<0?results.length-1:Math.max(0,cursor-1))
    }else if(e.key==='Tab'&&list&&moved&&cursor>=0){
      choose(results[cursor])
    }else if(e.key==='Enter'){
      e.preventDefault()
      if(!list)show(current())
      else if(cursor>=0)choose(results[cursor])
    }
  })
  input.addEventListener('blur',()=>{
    hide()
    if(!input.isConnected)return
    const a=exactAccount(items,input.value)
    if(a&&a!==selected)choose(a)
    else if(a||restore)display()
    else if(!input.value)input.setCustomValidity('')
  })
}

// Conserva las opciones y los eventos de cada formulario. Solo el selector
// original entrega su código a FormData, nunca el texto de la búsqueda.
export function searchableSelect(select,label){
  if(!select)return
  const items=[...select.options].filter(o=>o.value||!select.required).map(o=>({
    code:o.value,name:o.textContent.replace(o.value+' · ','')
  }))
  const input=document.createElement('input')
  input.setAttribute('aria-label',label)
  const restore=!select.form
  input.required=!restore
  select.before(input)
  select.hidden=true;select.required=false
  const write=a=>{select.value=a?.code??''}
  bindAccount(input,items,select.value,{
    restore,draft:restore?null:write,
    commit:a=>{write(a);select.dispatchEvent(new Event('change',{bubbles:true}))}
  })
}
