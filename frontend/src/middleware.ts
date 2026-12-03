import { NextResponse, type NextRequest } from 'next/server'

/**
 * Separa os dois sites publicados a partir do mesmo código (ver lib/site.ts).
 * No modo `completo` (desenvolvimento) não interfere em nada.
 */
const MODO = process.env.NEXT_PUBLIC_SITE

/** Rotas da equipe: não existem no site das mesas. */
const DA_EQUIPE = /^\/(admin|cozinha|entrar|equipe|produtos|categorias|mesas)(\/|$)/

/**
 * Endereço oficial de cada site. O projeto da Vercel também responde por outros
 * domínios .vercel.app (o nome antigo do projeto, a URL de cada deploy), e a API
 * só aceita (CORS) os oficiais: aberto por outro endereço, o totem mostrava
 * "Não foi possível consultar as mesas". Esses acessos são redirecionados.
 */
const OFICIAL = (
  MODO === 'mesa'
    ? process.env.NEXT_PUBLIC_MESA_URL || 'https://smartfood-mesas.vercel.app'
    : MODO === 'equipe'
      ? process.env.NEXT_PUBLIC_EQUIPE_URL || 'https://smartfood-equipe.vercel.app'
      : ''
).replace(/\/$/, '')

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (OFICIAL) {
    const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim()
    const oficial = new URL(OFICIAL)
    if (host.endsWith('.vercel.app') && host !== oficial.host) {
      const destino = new URL(pathname + req.nextUrl.search, oficial)
      return NextResponse.redirect(destino, 308)
    }
  }

  if (MODO === 'mesa') {
    // A raiz é a landing page; o QR code de cada mesa aponta para /totem?mesa=N.
    if (DA_EQUIPE.test(pathname)) return NextResponse.redirect(new URL('/', req.url))
  }

  if (MODO === 'equipe') {
    if (pathname === '/') {
      const url = req.nextUrl.clone()
      url.pathname = '/equipe'
      return NextResponse.rewrite(url)
    }
    if (pathname.startsWith('/totem')) return NextResponse.redirect(new URL('/', req.url))
  }

  return NextResponse.next()
}

export const config = {
  // Páginas apenas: API interna, assets e arquivos com extensão passam direto.
  matcher: ['/((?!api|_next|images|favicon|.*\\..*).*)'],
}
