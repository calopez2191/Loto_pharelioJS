import { NextResponse, type NextRequest } from 'next/server'

export function proxy(request:NextRequest){
  const nonce=Buffer.from(crypto.randomUUID()).toString('base64')
  const dev=process.env.NODE_ENV==='development'
  const policy=[
    "default-src 'self'", "base-uri 'none'", "frame-ancestors 'none'", "object-src 'none'",
    "script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'"+(dev?" 'unsafe-eval'":""),
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "form-action 'self'",
    "connect-src 'self'"+(dev?" ws:":"")
  ].join('; ')
  const headers=new Headers(request.headers)
  headers.set('Content-Security-Policy',policy)
  headers.set('x-nonce',nonce)
  const result=NextResponse.next({request:{headers}})
  result.headers.set('Content-Security-Policy',policy)
  return result
}
export const config={matcher:['/']}
