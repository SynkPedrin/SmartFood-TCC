'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { BrandProvider } from '@/lib/brand/BrandContext'
import { AuthProvider } from '@/lib/auth/AuthContext'
import { SalaoAoVivo } from '@/lib/salao/SalaoAoVivo'
import { Ambiente } from '@/components/experiencia/Ambiente'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <SalaoAoVivo />
      {/* Respeita "reduzir movimento" do sistema: quem pediu menos animação
          recebe o estado final direto, sem transição. */}
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <BrandProvider>
          <Ambiente />
          {children}
          <Toaster
          position="top-right"
          toastOptions={{
              className: 'sf-toast',
              style: {
                background: '#0d0d10',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: 500,
                padding: '10px 14px',
                boxShadow: '0 24px 48px -18px rgba(13,13,16,0.55)',
              },
              success: { iconTheme: { primary: '#00e0b8', secondary: '#0d0d10' } },
              error: { iconTheme: { primary: '#ff6b6b', secondary: '#0d0d10' } },
            }}
          />
          </BrandProvider>
        </AuthProvider>
      </MotionConfig>
    </QueryClientProvider>
  )
}
