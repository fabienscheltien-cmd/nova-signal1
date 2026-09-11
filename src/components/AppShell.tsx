import { Link, useNavigate } from "@tanstack/react-router";
import {
  Building2,
  LayoutDashboard,
  LogOut,
  Mail,
  Newspaper,
  Target,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

import logoAsset from "@/assets/nova-serenity-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useRequireAuth } from "@/lib/useAuth";

const NAV = [
  { to: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/entreprises", label: "Entreprises", icon: Building2 },
  { to: "/pipeline", label: "Pipeline", icon: Target },
  { to: "/actualites", label: "Actualités", icon: Newspaper },
  { to: "/emails", label: "Emails IA", icon: Mail },
] as const;

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { session, loading } = useRequireAuth();
  const navigate = useNavigate();

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-5 py-7 lg:flex">
        <div className="flex items-center gap-3 px-2">
          <img src={logoAsset.url} alt="Nova" className="h-10 w-16 object-contain object-left" />
          <div className="border-l border-sidebar-border pl-3">
            <p className="font-display text-base font-semibold text-sidebar-accent-foreground">Signal</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-sidebar-foreground/60">CRM augmenté</p>
          </div>
        </div>

        <nav className="mt-9 flex flex-1 flex-col gap-1.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/" }}
              className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-primary"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </nav>

        <Button
          variant="ghost"
          onClick={async () => {
            await supabase.auth.signOut();
            void navigate({ to: "/auth" });
          }}
          className="justify-start text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="size-4" />
          Se déconnecter
        </Button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card/70 px-6 py-7 backdrop-blur-xl lg:px-10">
          <div>
            <h1 className="font-display text-3xl font-semibold text-foreground">{title}</h1>
            {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          {actions}
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-border px-4 py-2 lg:hidden">
          {NAV.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/" }}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs text-muted-foreground data-[status=active]:bg-accent data-[status=active]:text-primary"
            >
              {label}
            </Link>
          ))}
        </nav>

        <main className="flex-1 px-6 py-7 lg:px-10 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
