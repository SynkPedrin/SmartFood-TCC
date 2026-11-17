import type { Metadata, Viewport } from 'next'
import { Instrument_Serif, JetBrains_Mono, Manrope } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'

// Fontes baixadas no build e servidas pelo próprio site: a apresentação
// funciona mesmo sem internet e não há troca de fonte ao carregar.
const manrope = Manrope({ subsets: ['latin'], weight: ['200', '300', '400', '500', '600', '700', '800'], variable: '--font-manrope', display: 'swap' })
const instrument = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-instrument', display: 'swap' })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-jetbrains', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'SmartFood · Gestão para restaurantes', template: '%s · SmartFood' },
  description: 'Do pedido na mesa à entrega, em tempo real: cardápio digital, cozinha ao vivo, gestão e assistente de IA com os dados da casa.',
  icons: { icon: '/logo.png', apple: '/logo.png' },
}

const MOTION = `(function(){try{if(!matchMedia('(prefers-reduced-motion: reduce)').matches){var d=document.documentElement;d.classList.add('motion');setTimeout(function(){if(!d.classList.contains('motion-pronto'))d.classList.add('motion-fallback')},4000)}}catch(e){}})()`

export const viewport: Viewport = { themeColor: '#f3f1ec' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${manrope.variable} ${instrument.variable} ${jetbrains.variable}`} suppressHydrationWarning>
      <head>
        {/* Marca o documento antes da pintura para as animações de entrada não
            piscarem. Se o JS falhar, depois de 4 s tudo aparece no estado final. */}
        <script dangerouslySetInnerHTML={{ __html: MOTION }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
