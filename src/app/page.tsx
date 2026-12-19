import Access from './access'

export const dynamic='force-dynamic'
export default function Page(){
  return <Access cloud={process.env.AUTH_MODE==='supabase'}/>
}
