'use client'

import { AcessoEquipe } from '@/components/acesso/AcessoEquipe'

/**
 * Raiz do site da equipe: a mesma entrada do login, onde a pessoa escolhe o
 * posto. Cozinha abre direto (sem login); gestão pede usuário e senha.
 */
export default function AreaDaEquipe() {
  return <AcessoEquipe />
}
