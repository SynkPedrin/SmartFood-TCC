import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Cozinha' }

/** A cozinha é uma tela cheia, escura, para monitor fixo: sem moldura do sistema. */
export default function CozinhaLayout({ children }: { children: React.ReactNode }) {
  return children
}
