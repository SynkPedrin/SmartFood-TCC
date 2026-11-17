import { Landing } from '@/components/landing/Landing'

/**
 * Raiz do site completo: a landing page. Nos sites publicados a raiz é
 * reescrita pelo middleware (mesas → cardápio; equipe → acesso da equipe).
 */
export default function Home() {
  return <Landing />
}
