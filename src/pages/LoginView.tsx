import { Calendar, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';

interface LoginViewProps {
  onOpenPublicBooking: () => void;
}

export function LoginView({ onOpenPublicBooking }: LoginViewProps) {
  const { signInWithGoogle, loadingAuth, authError, user, logout } = useAuth();
  const { publicSettings } = useShopData();

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-zinc-100 grid lg:grid-cols-2">
      {/* Editorial Hero Column */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden border-r border-zinc-800/80">
        <img
          src="/src/assets/images/hero_barbershop_luxury_1797467832077.jpg"
          alt={publicSettings.shopName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/70 to-[#0B0B0D]/40" />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src={publicSettings.logoUrl || '/src/assets/images/barbershop_logo_mark_1797467832132.jpg'}
            alt={publicSettings.shopName}
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-lg border border-[#D4AF37]/50 object-cover"
          />
          <div>
            <span className="block text-xl font-bold font-display tracking-tight text-white leading-none">
              {publicSettings.shopName}
            </span>
            <span className="block text-xs text-[#E5C158] font-medium mt-1">
              Cortes Personalizados · Seg a Sex, 08h às 18h
            </span>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <h1 className="text-4xl font-bold font-display text-white leading-tight text-balance">
            {publicSettings.shopName} — Cortes personalizados e agenda online.
          </h1>
          <p className="text-base text-zinc-300 leading-relaxed">
            Gestão inteligente para cortes personalizados e cuidados masculinos de segunda a sexta, das 08h às 18h, com confirmação automática pelo WhatsApp e controle completo da barbearia.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-2 text-sm text-zinc-200">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Link público e QR Code</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Confirmação via WhatsApp</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Agenda exclusiva Felipe Uchoa</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Conformidade com a LGPD</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-zinc-500">
          {publicSettings.shopName} · Felipe Uchoa
        </div>
      </div>

      {/* Access Card Column */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden flex items-center gap-3">
            <img
              src={publicSettings.logoUrl || '/src/assets/images/barbershop_logo_mark_1797467832132.jpg'}
              alt={publicSettings.shopName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg border border-[#D4AF37]/50 object-cover"
            />
            <div>
              <span className="block text-lg font-bold font-display leading-none">
                {publicSettings.shopName}
              </span>
              <span className="block text-xs text-[#E5C158] mt-0.5">
                Felipe Uchoa · Seg–Sex 08h–18h
              </span>
            </div>
          </div>

          <div className="bg-[#141418] border border-zinc-800 rounded-xl p-8 space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs text-[#E5C158] font-medium">
                <Lock className="w-3.5 h-3.5" />
                <span>Acesso da Equipe</span>
              </div>
              <h2 className="text-2xl font-bold font-display text-zinc-100">
                Entrar no painel
              </h2>
              <p className="text-sm text-zinc-400">
                Acesse com sua conta Google autorizada para gerenciar agendamentos, clientes e financeiro.
              </p>
            </div>

            {authError && (
              <div className="p-3.5 rounded-lg bg-red-950/50 border border-red-800/60 text-xs text-red-200 space-y-2">
                <p>{authError}</p>
                {user && (
                  <button
                    type="button"
                    onClick={logout}
                    className="text-[#E5C158] underline cursor-pointer"
                  >
                    Tentar com outra conta Google
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={loadingAuth}
              onClick={signInWithGoogle}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#D4AF37] text-[#0B0B0D] font-semibold text-sm hover:bg-[#E5C158] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loadingAuth ? 'Conectando...' : 'Entrar com Google'}</span>
            </button>

            <div className="pt-4 border-t border-zinc-800 space-y-3">
              <p className="text-xs text-zinc-400">
                É cliente e deseja marcar um horário agora?
              </p>
              <button
                type="button"
                onClick={onOpenPublicBooking}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B1B21] border border-zinc-700 text-zinc-100 text-sm font-medium hover:border-[#D4AF37]/60 hover:text-[#E5C158] transition-colors cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-[#D4AF37]" />
                <span>Abrir Link Público de Agendamento</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
