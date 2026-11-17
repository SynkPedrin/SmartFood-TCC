/**
 * O mesmo código publica dois sites, escolhidos por NEXT_PUBLIC_SITE no build:
 *
 * - `mesa`: o site público. A raiz é a landing page e o QR code de cada mesa
 *   abre /totem?mesa=N; cozinha, gestão e login abrem no site da equipe.
 * - `equipe`: o endereço do restaurante. A raiz mostra dois acessos (Cozinha,
 *   sem login, e Gestor, com senha); o cardápio do cliente não abre aqui.
 * - sem valor (`completo`): tudo junto, como no desenvolvimento local.
 */
export type ModoSite = 'mesa' | 'equipe' | 'completo'

export const MODO_SITE: ModoSite =
  process.env.NEXT_PUBLIC_SITE === 'mesa' || process.env.NEXT_PUBLIC_SITE === 'equipe'
    ? process.env.NEXT_PUBLIC_SITE
    : 'completo'

/** Endereço público do site das mesas, usado no QR code gerado pela gestão. */
export function urlDasMesas(): string {
  const configurado = process.env.NEXT_PUBLIC_MESA_URL?.replace(/\/$/, '')
  if (configurado) return configurado
  return typeof window === 'undefined' ? '' : window.location.origin
}

/**
 * Endereço de uma rota da equipe (/entrar, /cozinha...). No site das mesas essas
 * rotas não existem, então os links da landing abrem o site da equipe.
 */
export function daEquipe(rota: string): string {
  if (MODO_SITE !== 'mesa') return rota
  const base = (process.env.NEXT_PUBLIC_EQUIPE_URL || 'https://smartfood-equipe.vercel.app').replace(/\/$/, '')
  return `${base}${rota}`
}
