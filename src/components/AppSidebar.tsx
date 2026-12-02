import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Search,
  Bookmark,
  TrendingUp,
  Sparkles,
  Heart,
  Settings,
  Radio,
  BookOpen,
  Radar,
  FolderKanban,
  Megaphone,
  PenLine,
  LayoutTemplate,
  ShoppingCart,
  Rocket,
  Database,
  Play,
  BookText,
  BrainCircuit,
  Camera,
  BarChart2,
  Youtube,
  ShoppingBag,
  Gauge,
  Network,
  Zap,
  Film,
  Facebook,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
} from "@/components/ui/sidebar";
import {
  getFavCount,
  getSavedCount,
  getScaledCount,
  initAdActionsCache,
  subscribeChange,
} from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { isAdmin } from "@/lib/auth/is-admin";
import logoHorizontal from "@/assets/brand/logo-horizontal.png";
import logoMark from "@/assets/brand/logo-mark.png";

export function AppSidebar() {
  const { t } = useTranslation();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const [favCount, setFavCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [scaledCount, setScaledCount] = useState(0);
  const [showDatabase, setShowDatabase] = useState(false);
  useEffect(() => {
    const sync = () => {
      setFavCount(getFavCount());
      setSavedCount(getSavedCount());
      setScaledCount(getScaledCount());
    };
    initAdActionsCache().finally(sync);
    return subscribeChange(sync);
  }, []);
  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data }) => isAdmin(supabase, data.user?.id))
      .then(setShowDatabase);
  }, []);
  type Item = { to: string; label: string; icon: typeof LayoutDashboard; badge?: number };
  // A Biblioteca de Ofertas (/minerar) também cobre as páginas de detalhe
  // (/biblioteca/:id) e a Coleta avançada.
  const isItemActive = (to: string) =>
    path === to ||
    (to === "/minerar" && (path.startsWith("/biblioteca/") || path === "/minerar-avancado"));
  const mineracao: Item[] = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { to: "/minerar", label: t("nav.mine"), icon: Search },
  ];
  // Radar de Vídeos e Radar TikTok ficam imediatamente um abaixo do outro,
  // de propósito — são os dois módulos de vídeo mais usados juntos. O
  // Radar "geral" (Facebook Ads agregado) vai ao final do grupo, por ser
  // um módulo de análise distinto dos radares de conteúdo por plataforma.
  const radares: Item[] = [
    { to: "/radar-videos", label: "Radar de Vídeos", icon: Film },
    { to: "/tiktok-radar", label: "Radar TikTok", icon: Play },
    { to: "/instagram-radar", label: "Radar Instagram", icon: Camera },
    { to: "/youtube-radar", label: "Radar YouTube", icon: Youtube },
    { to: "/google-radar", label: "Radar Google", icon: BarChart2 },
    { to: "/radar-produtos", label: "Radar Produtos", icon: ShoppingBag },
    { to: "/radar", label: "Radar", icon: Radar },
  ];
  const centralMineracao: Item[] = [
    { to: "/central-mineracao", label: t("nav.miningCenter"), icon: Radio },
  ];
  const facebookViral: Item[] = [
    { to: "/facebook-viral", label: "Facebook Viral", icon: Facebook },
  ];
  const inteligencia: Item[] = [
    { to: "/ofertas-salvas", label: t("nav.saved"), icon: Bookmark, badge: savedCount },
    { to: "/ofertas-escaladas", label: t("nav.scaled"), icon: TrendingUp, badge: scaledCount },
    { to: "/analise-ia", label: t("nav.ai"), icon: Sparkles },
    { to: "/favoritos", label: t("nav.favorites"), icon: Heart, badge: favCount },
  ];
  const esteira: Item[] = [
    { to: "/dinheiro-rapido", label: "Modo Dinheiro Rápido", icon: Zap },
    { to: "/projetos", label: "Projetos", icon: FolderKanban },
    { to: "/produtos/ebook", label: "Criar Ebook", icon: BookOpen },
    { to: "/storybook", label: "StoryBook IA", icon: BookText },
    { to: "/copy", label: "Copy de Vendas", icon: PenLine },
    { to: "/criativos", label: "Criativos & Anúncios", icon: Megaphone },
    { to: "/pagina-venda", label: "Página de Venda", icon: LayoutTemplate },
    { to: "/checkout", label: "Checkout & Oferta", icon: ShoppingCart },
    { to: "/escala", label: "Escala do Produto", icon: Rocket },
    { to: "/launch-analyzer", label: "Launch Analyzer", icon: Gauge },
    { to: "/motor-afiliados-seo", label: "Motor Afiliados SEO", icon: Network },
    { to: "/strategic-ai", label: "Strategic AI", icon: BrainCircuit },
  ];
  const conta: Item[] = [
    // Ferramenta interna de navegação direta nas tabelas — visível só
    // para quem tem role "admin" em user_roles (ver src/lib/auth/is-admin.ts).
    ...(showDatabase ? [{ to: "/database", label: "Database", icon: Database }] : []),
    { to: "/configuracoes", label: t("nav.settings"), icon: Settings },
  ];
  // Navegação unificada (arquitetura ScalaFlow 2.0): mineração, radares,
  // central de mineração e inteligência de ofertas eram 4 grupos
  // separados que, na prática, são a mesma coisa — "fazer e usar
  // inteligência de mercado". Consolidados num único cabeçalho. "Esteira
  // do Produto" passa a se chamar "Criação", o pilar de produção de
  // conteúdo da proposta de arquitetura. Os pilares "Comercial" (NEXORA)
  // e "Automação" (Central de Missões Athena) NÃO foram adicionados aqui
  // porque nenhum dos dois tem módulo real implementado ainda — um grupo
  // de menu sem nenhuma tela por trás seria um link morto em produção.
  const groups: { label: string; items: Item[] }[] = [
    {
      label: "Inteligência",
      items: [...mineracao, ...radares, ...centralMineracao, ...facebookViral, ...inteligencia],
    },
    { label: "Criação", items: esteira },
    { label: "Conta", items: conta },
  ];
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border/60">
        <Link
          to="/dashboard"
          className="flex items-center gap-2 px-3 py-4 transition-opacity duration-300 animate-fade-in group-data-[collapsible=icon]:px-1 group-data-[collapsible=icon]:py-3 group-data-[collapsible=icon]:justify-center"
          aria-label="EscalaFlow"
        >
          <img
            src={logoMark}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 logo-drop-glow group-data-[collapsible=icon]:block hidden"
          />
          <img
            src={logoHorizontal}
            alt="Flow"
            className="h-10 w-auto logo-drop-glow group-data-[collapsible=icon]:hidden"
          />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((g) => (
          <SidebarGroup key={g.label}>
            <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((it) => (
                  <SidebarMenuItem key={it.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={isItemActive(it.to)}
                      tooltip={it.label}
                      className="relative transition-all duration-200 hover:bg-primary/5 hover:text-foreground data-[active=true]:bg-primary/10 data-[active=true]:text-foreground data-[active=true]:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_30%,transparent),0_0_18px_-4px_color-mix(in_oklab,var(--primary)_50%,transparent)] data-[active=true]:before:absolute data-[active=true]:before:left-0 data-[active=true]:before:top-1.5 data-[active=true]:before:bottom-1.5 data-[active=true]:before:w-[3px] data-[active=true]:before:rounded-full data-[active=true]:before:bg-primary data-[active=true]:before:shadow-[0_0_8px_var(--primary)]"
                    >
                      <Link to={it.to} className="flex items-center gap-3">
                        <it.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${isItemActive(it.to) ? "text-primary" : "text-muted-foreground"}`}
                        />
                        <span className="flex-1 truncate">{it.label}</span>
                        {it.badge ? (
                          <span className="ml-auto rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary shadow-[0_0_12px_-2px_var(--primary)] group-data-[collapsible=icon]:hidden">
                            {it.badge}
                          </span>
                        ) : null}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
