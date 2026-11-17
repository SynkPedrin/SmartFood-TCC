"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  UtensilsCrossed,
  ClipboardList,
  Home,
  ChefHat,
  Palette,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { MascoteIA } from "./MascoteIA";
import { VideoGradiente } from "./marca/VideoGradiente";
import { useAuth } from "@/lib/auth/AuthContext";
import { useBrand } from "@/lib/brand/BrandContext";
import { MODO_SITE } from "@/lib/site";

const nav = [
  { href: "/admin", icon: LayoutDashboard, label: "Visão geral" },
  { href: "/admin/pedidos", icon: ClipboardList, label: "Pedidos" },
  { href: "/admin/mesas", icon: UtensilsCrossed, label: "Salão e mesas" },
  { href: "/admin/cardapio", icon: BookOpen, label: "Cardápio" },
  { href: "/admin/ia", icon: null, label: "Assistente IA" },
  { href: "/admin/personalizacao", icon: Palette, label: "Identidade da casa" },
];

/**
 * Navegação da gestão: barra lateral escura no desktop; abaixo de 900px vira
 * uma barra superior com gaveta.
 */
export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { usuario, sair } = useAuth();
  const { brand } = useBrand();
  const [aberto, setAberto] = useState(false);

  // Fecha a gaveta com Esc (e ao clicar em qualquer link, abaixo).
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]);

  const nome = usuario?.first_name || usuario?.username || "";

  return (
    <>
      <div className="g-topbar">
        <Link href="/admin" className="g-topbar-marca">
          <BrandLogo size={28} onDark />
          <strong>{brand.name}</strong>
        </Link>
        <button
          className="g-topbar-botao"
          aria-label={aberto ? "Fechar navegação" : "Abrir navegação"}
          aria-expanded={aberto}
          onClick={() => setAberto(!aberto)}
        >
          {aberto ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {aberto && <div className="g-overlay" onClick={() => setAberto(false)} aria-hidden />}

      <aside
        className={`g-side ${aberto ? "aberto" : ""}`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setAberto(false);
        }}
      >
        <Link href="/admin" className="g-marca">
          <BrandLogo size={34} onDark />
          <span>
            <strong>{brand.name}</strong>
            <small>Gestão do restaurante</small>
          </span>
        </Link>

        <nav className="g-nav" aria-label="Gestão">
          <span className="g-nav-secao">Operação</span>
          {nav.map((n) => {
            const ativo = n.href === "/admin" ? pathname === n.href : pathname.startsWith(n.href);
            return (
              <Link
                href={n.href}
                key={n.href}
                aria-current={ativo ? "page" : undefined}
                className={`g-nav-link ${ativo ? "ativo" : ""}`}
              >
                {n.icon ? <n.icon size={18} strokeWidth={1.7} /> : <MascoteIA tamanho={20} parado />}
                <span>{n.label}</span>
                {n.href === "/admin/ia" && <em className="g-nav-tag">IA</em>}
              </Link>
            );
          })}
        </nav>

        <div className="g-side-rodape">
          {!pathname.startsWith("/admin/ia") && (
            <Link href="/admin/ia" className="g-ia-card">
              <span className="g-ia-thumb">
                <VideoGradiente />
                <MascoteIA tamanho={30} parado />
              </span>
              <span className="g-ia-texto">
                <strong>Pergunte à IA</strong>
                <small>Vendas, fila e cardápio com os dados da casa</small>
              </span>
              <ArrowUpRight size={15} className="g-ia-seta" />
            </Link>
          )}

          <Link href="/cozinha" className="g-nav-link">
            <ChefHat size={18} strokeWidth={1.7} />
            <span>Abrir cozinha</span>
          </Link>
          <Link href="/" className="g-nav-link">
            <Home size={18} strokeWidth={1.7} />
            <span>{MODO_SITE === "equipe" ? "Área da equipe" : "Página inicial"}</span>
          </Link>

          {usuario && (
            <div className="g-usuario">
              <span className="g-avatar" aria-hidden>
                {nome.slice(0, 1).toUpperCase()}
              </span>
              <span className="g-usuario-nome">
                <strong>{nome}</strong>
                <small>{usuario.is_staff ? "Gestor" : "Equipe"}</small>
              </span>
              <button
                className="g-sair"
                title="Sair"
                aria-label="Sair da conta"
                onClick={async () => {
                  await sair();
                  router.replace("/entrar");
                }}
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
