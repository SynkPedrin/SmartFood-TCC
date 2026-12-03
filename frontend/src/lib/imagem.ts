/**
 * Resolve a URL da foto de um produto. A API devolve caminhos relativos
 * (/media/produtos/x.webp) servidos pelo backend; aqui viramos URL absoluta.
 * Sem foto, o cardápio cai no placeholder local.
 */
/** Origem do backend (sem o /api/v1): base para fotos e links para a documentação. */
export const API_ORIGEM = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1')
  .replace(/\/api\/v1\/?$/, '')

export const IMAGEM_FALLBACK = '/images/menu/default-food.svg'

export function imagemUrl(imagem: string | null | undefined): string {
  if (!imagem) return IMAGEM_FALLBACK
  if (imagem.startsWith('/images/')) return imagem
  if (/^https?:\/\//.test(imagem)) return imagem
  return `${API_ORIGEM}${imagem}`
}

/**
 * Versão leve (560 px, ~37 KB) das fotos oficiais do cardápio, para cards e
 * listas: a original tem 1254 px e ~200 KB, e o totem mostra 24 de uma vez.
 * Fotos enviadas pelo gestor (API) seguem como estão.
 */
export function miniaturaUrl(imagem: string | null | undefined): string {
  const url = imagemUrl(imagem)
  const m = url.match(/^\/images\/menu\/([a-z0-9-]+\/[a-z0-9-]+\.webp)$/)
  return m ? `/images/menu/mini/${m[1]}` : url
}

/** onError dos <img> do cardápio: se a foto falhar (ex.: media fora do ar), cai no placeholder. */
export function onImagemErro(e: React.SyntheticEvent<HTMLImageElement>) {
  const el = e.currentTarget
  if (!el.src.endsWith(IMAGEM_FALLBACK)) el.src = IMAGEM_FALLBACK
}
