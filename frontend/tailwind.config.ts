import type { Config } from 'tailwindcss'

// Os tokens de verdade vivem em src/styles/base.css (variáveis CSS).
// Aqui só os expomos como utilitários, para o Tailwind falar a mesma língua.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'var(--ink)',
        bone: 'var(--bone)',
        paper: 'var(--paper)',
        violet: 'var(--violet)',
        mint: 'var(--mint)',
        primary: 'var(--primary)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        serif: ['var(--font-serif)'],
        mono: ['var(--font-mono)'],
      },
      backgroundImage: {
        'brand-gradient': 'var(--grad)',
      },
    },
  },
  plugins: [],
}

export default config
