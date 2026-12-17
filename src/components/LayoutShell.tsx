import React, { useState } from 'react';
import {
  Calendar,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  MessageSquare,
  Scissors,
  Settings,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { PublicSettings } from '../types/domain';

export type NavTabId =
  | 'dashboard'
  | 'agenda'
  | 'whatsapp'
  | 'clients'
  | 'barbers'
  | 'services'
  | 'resources'
  | 'finance'
  | 'public_link'
  | 'settings';

interface NavItem {
  id: NavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Painel', icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { id: 'clients', label: 'Clientes', icon: Users },
  { id: 'barbers', label: 'Barbeiros', icon: UserCheck },
  { id: 'services', label: 'Serviços', icon: Scissors },
  { id: 'resources', label: 'Salas e Equip.', icon: Wrench },
  { id: 'finance', label: 'Financeiro', icon: CreditCard },
  { id: 'public_link', label: 'Link Público', icon: Link2 },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

interface LayoutShellProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onNewAppointment: () => void;
  onOpenPublicBooking: () => void;
  settings: PublicSettings;
  children: React.ReactNode;
}

export function LayoutShell({
  activeTab,
  onSelectTab,
  onNewAppointment,
  onOpenPublicBooking,
  settings,
  children,
}: LayoutShellProps) {
  const { profile, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const handleNavClick = (id: NavTabId) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#111114] border-r border-zinc-800/80">
      <div className="px-5 py-5 border-b border-zinc-800/80 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#D4AF37]/40 bg-[#18181D] shrink-0 flex items-center justify-center">
          <img
            src={settings.logoUrl || '/src/assets/images/barbershop_logo_mark_1797467832132.jpg'}
            alt={settings.shopName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <Sparkles className="w-4 h-4 text-[#D4AF37] hidden" />
        </div>
        <div className="min-w-0">
          <span className="block text-sm font-bold text-zinc-100 font-display truncate">
            {settings.shopName}
          </span>
          <span className="block text-xs text-[#E5C158]/80 truncate">
            Felipe Uchoa · Seg–Sex
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#D4AF37]/15 text-[#E5C158] border border-[#D4AF37]/30'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D4AF37]' : 'text-zinc-500'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-zinc-800/80 space-y-2">
        <button
          type="button"
          onClick={onOpenPublicBooking}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-zinc-300 bg-[#18181D] border border-zinc-800 hover:border-[#D4AF37]/50 hover:text-[#E5C158] transition-colors cursor-pointer"
        >
          <span className="truncate">Abrir página do cliente</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </button>

        <div className="flex items-center justify-between gap-2 px-2 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-200 truncate">
              {profile?.displayName || 'Equipe'}
            </p>
            <p className="text-[11px] text-zinc-500 truncate">
              {isAdmin ? 'Administrador' : 'Barbeiro'} · {profile?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sair"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
              className="absolute top-4 right-3 p-1.5 rounded-lg text-zinc-400 hover:text-white bg-zinc-900/80"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-[#0B0B0D]/90 backdrop-blur-md border-b border-zinc-800/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-2 rounded-lg text-zinc-300 hover:bg-zinc-800/70"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-zinc-500 hidden sm:inline whitespace-nowrap">
                {settings.shopName}
              </span>
              <span className="text-zinc-600 hidden sm:inline">/</span>
              <h1 className="font-semibold text-zinc-100 font-display truncate">
                {activeItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNewAppointment}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs sm:text-sm font-semibold hover:bg-[#E5C158] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Novo Agendamento
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
