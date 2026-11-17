import { AdminSidebar } from '@/components/AdminSidebar'
import { ExigeLogin } from '@/components/ExigeLogin'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ExigeLogin>
      <div className="g-shell">
        <AdminSidebar />
        <main className="g-main">
          <div className="g-conteudo">{children}</div>
        </main>
      </div>
    </ExigeLogin>
  )
}
