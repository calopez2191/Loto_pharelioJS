import type {Metadata} from 'next'
import type {ReactNode} from 'react'
import '../ui/estilo.css'
import '../ui/estados.css'
import './v2.css'

export const metadata:Metadata={
  title:'Loto Pharelio V2 · Contabilidad para empresas',
  icons:{icon:'/logo.svg#llama'}, robots:{index:false,follow:false}
}
export default function RootLayout({children}:{children:ReactNode}){
  return <html lang="es-SV"><body>{children}</body></html>
}
