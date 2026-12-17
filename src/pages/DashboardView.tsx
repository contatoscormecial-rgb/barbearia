import { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  Clock,
  DollarSign,
  Scissors,
  Sparkles,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { PaymentModal } from '../components/AppointmentModal';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import {
  addDaysToDateStr,
  computeAvailableSlots,
  formatCurrencyBRL,
  formatDateBR,
  getTodayDateStr,
} from '../lib/scheduling';
import { seedInitialBarbershopData } from '../lib/seedData';
import { type Appointment, STATUS_LABELS } from '../types/domain';

interface DashboardViewProps {
  onOpenAgenda: () => void;
  onReschedule: (appt: Appointment) => void;
}

export function DashboardView({ onOpenAgenda, onReschedule }: DashboardViewProps) {
  const { user, isAdmin } = useAuth();
  const {
    barbers,
    barberPrivateMap,
    services,
    resources,
    publicSettings,
    publicSlots,
    appointments,
    transactions,
    updateAppointmentStatus,
    completeAndPayAppointment,
  } = useShopData();

  const [revenuePeriod, setRevenuePeriod] = useState<'day' | 'week' | 'month'>('day');
  const [seeding, setSeeding] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<Appointment | null>(null);

  const today = getTodayDateStr();
  const weekAgo = addDaysToDateStr(today, -6);
  const monthPrefix = today.slice(0, 7);

  const todayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === today)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [appointments, today],
  );

  const activeTodayCount = todayAppointments.filter(
    (a) => a.status !== 'cancelled',
  ).length;

  const totalCompletedClients = useMemo(
    () => appointments.filter((a) => a.status === 'completed').length,
    [appointments],
  );

  const slotSummary = useMemo(() => {
    const activeBarbers = barbers.filter((b) => b.active);
    const baseService = services.find((s) => s.active) || {
      id: 'base',
      name: 'Base',
      category: 'Base',
      price: 50,
      durationMinutes: publicSettings.slotIntervalMinutes || 30,
      barberIds: [],
      resourceIds: [],
      active: true,
    };

    let available = 0;
    let occupied = 0;
    for (const b of activeBarbers) {
      const list = computeAvailableSlots({
        date: today,
        barber: b,
        service: baseService,
        settings: publicSettings,
        occupiedSlots: publicSlots,
        resources,
      });
      for (const s of list) {
        if (s.available) available++;
        else if (s.reason === 'Barbeiro ocupado' || s.reason === 'Sala/equipamento em uso') {
          occupied++;
        }
      }
    }
    return { available, occupied };
  }, [barbers, services, publicSettings, publicSlots, resources, today]);

  const revenueStats = useMemo(() => {
    const incomeTxs = transactions.filter((t) => t.type === 'income');
    const daily = incomeTxs
      .filter((t) => t.date === today)
      .reduce((acc, t) => acc + t.amount, 0);
    const weekly = incomeTxs
      .filter((t) => t.date >= weekAgo && t.date <= today)
      .reduce((acc, t) => acc + t.amount, 0);
    const monthly = incomeTxs
      .filter((t) => t.date.startsWith(monthPrefix))
      .reduce((acc, t) => acc + t.amount, 0);

    return { daily, weekly, monthly };
  }, [transactions, today, weekAgo, monthPrefix]);

  const displayedRevenue =
    revenuePeriod === 'day'
      ? revenueStats.daily
      : revenuePeriod === 'week'
        ? revenueStats.weekly
        : revenueStats.monthly;

  const topServices = useMemo(() => {
    const counts = new Map<string, { name: string; count: number; revenue: number }>();
    for (const a of appointments) {
      if (a.status === 'cancelled') continue;
      const cur = counts.get(a.serviceName) || {
        name: a.serviceName,
        count: 0,
        revenue: 0,
      };
      cur.count += 1;
      cur.revenue += a.servicePrice;
      counts.set(a.serviceName, cur);
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [appointments]);

  const maxServiceCount = Math.max(1, ...topServices.map((s) => s.count));

  const upcomingAppointments = useMemo(() => {
    return appointments
      .filter(
        (a) =>
          a.date >= today &&
          (a.status === 'pending' || a.status === 'confirmed' || a.status === 'in_progress'),
      )
      .sort((a, b) => `${a.date}_${a.startTime}`.localeCompare(`${b.date}_${b.startTime}`))
      .slice(0, 8);
  }, [appointments, today]);

  const barberPerformance = useMemo(() => {
    return barbers.map((b) => {
      const bAppts = appointments.filter((a) => a.barberId === b.id && a.status !== 'cancelled');
      const completed = bAppts.filter((a) => a.status === 'completed');
      const bRevenue = transactions
        .filter((t) => t.type === 'income' && t.barberId === b.id)
        .reduce((acc, t) => acc + t.amount, 0);
      const rate = barberPrivateMap[b.id]?.commissionRate ?? 40;
      const bCommission = transactions
        .filter((t) => t.type === 'income' && t.barberId === b.id)
        .reduce((acc, t) => acc + (t.commissionAmount ?? (t.amount * rate) / 100), 0);

      return {
        id: b.id,
        name: b.name,
        photoUrl: b.photoUrl,
        total: bAppts.length,
        completed: completed.length,
        revenue: bRevenue,
        commission: bCommission,
      };
    });
  }, [barbers, appointments, transactions, barberPrivateMap]);

  const handleSeed = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedInitialBarbershopData(user.uid);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {isAdmin && barbers.length === 0 && services.length === 0 && (
        <div className="p-6 rounded-xl bg-[#141418] border border-[#D4AF37]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold font-display text-zinc-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              Configure a Barbearia Uchoa em 1 clique
            </h2>
            <p className="text-sm text-zinc-400">
              Carregue o perfil de Felipe Uchoa, serviços personalizados (Corte, Degradê, Barba, Combo, Sobrancelha, Pigmentação, Hidratação), cadeiras e horários de segunda a sexta (08h às 18h).
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {seeding ? 'Inicializando...' : 'Carregar Catálogo Inicial'}
          </button>
        </div>
      )}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Agendamentos Hoje</span>
            <CalendarCheck className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-zinc-100">
            {activeTodayCount}
          </div>
          <p className="text-xs text-zinc-500">
            {todayAppointments.filter((a) => a.status === 'confirmed').length} confirmados ·{' '}
            {todayAppointments.filter((a) => a.status === 'pending').length} pendentes
          </p>
        </div>

        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Clientes Atendidos</span>
            <Users className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-zinc-100">
            {totalCompletedClients}
          </div>
          <p className="text-xs text-zinc-500">
            {appointments.filter((a) => a.status === 'no_show').length} faltas registradas
          </p>
        </div>

        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Horários Hoje</span>
            <Clock className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-zinc-100">
              {slotSummary.available}
            </span>
            <span className="text-xs text-zinc-400">livres</span>
            <span className="text-zinc-600">/</span>
            <span className="text-lg font-semibold font-mono tabular-nums text-amber-400">
              {slotSummary.occupied}
            </span>
            <span className="text-xs text-zinc-400">ocupados</span>
          </div>
          <p className="text-xs text-zinc-500">
            Cálculo em tempo real por barbeiro e sala
          </p>
        </div>

        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span>Faturamento</span>
            <div className="flex items-center gap-1 bg-[#0B0B0D] p-0.5 rounded-md border border-zinc-800">
              {(
                [
                  { id: 'day', label: 'Dia' },
                  { id: 'week', label: 'Sem' },
                  { id: 'month', label: 'Mês' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRevenuePeriod(tab.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    revenuePeriod === tab.id
                      ? 'bg-[#D4AF37] text-[#0B0B0D]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#E5C158]">
            {formatCurrencyBRL(displayedRevenue)}
          </div>
          <p className="text-xs text-zinc-500 font-mono tabular-nums">
            Mês: {formatCurrencyBRL(revenueStats.monthly)}
          </p>
        </div>
      </section>

      {/* Main Content Split */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Upcoming Appointments (2 cols) */}
        <div className="xl:col-span-2 bg-[#141418] border border-zinc-800/90 rounded-xl flex flex-col">
          <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold font-display text-zinc-100">
                Próximos Atendimentos
              </h2>
              <p className="text-xs text-zinc-400">
                Controle rápido de presença, conclusão e pagamento
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAgenda}
              className="text-xs font-medium text-[#E5C158] hover:underline cursor-pointer"
            >
              Ver agenda completa
            </button>
          </div>

          <div className="divide-y divide-zinc-800/70">
            {upcomingAppointments.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500">
                Nenhum atendimento futuro pendente. Use "Novo Agendamento" ou compartilhe o link público.
              </div>
            ) : (
              upcomingAppointments.map((appt) => (
                <div
                  key={appt.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-900/40 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="text-right shrink-0 w-16">
                      <span className="block text-sm font-semibold font-mono tabular-nums text-[#E5C158]">
                        {appt.startTime}
                      </span>
                      <span className="block text-[11px] font-mono tabular-nums text-zinc-500">
                        {formatDateBR(appt.date).slice(0, 5)}
                      </span>
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-zinc-100 truncate">
                        {appt.clientName}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {appt.serviceName} · {appt.barberName} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatCurrencyBRL(appt.servicePrice)}
                        </span>
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Status: {STATUS_LABELS[appt.status]}
                        {appt.whatsappStatus ? ` · WhatsApp: ${appt.whatsappStatus}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {appt.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updateAppointmentStatus(appt, 'confirmed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs hover:bg-emerald-900/60 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Confirmar
                      </button>
                    )}
                    {(appt.status === 'confirmed' || appt.status === 'pending' || appt.status === 'in_progress') && (
                      <button
                        type="button"
                        onClick={() => setPaymentTarget(appt)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E5C158] text-xs hover:bg-[#D4AF37]/25 cursor-pointer"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        Concluir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onReschedule(appt)}
                      className="px-2.5 py-1.5 rounded-md border border-zinc-800 text-zinc-300 text-xs hover:bg-zinc-800 cursor-pointer"
                    >
                      Reagendar
                    </button>
                    <button
                      type="button"
                      title="Marcar falta (Não compareceu)"
                      onClick={() => updateAppointmentStatus(appt, 'no_show')}
                      className="p-1.5 rounded-md border border-zinc-800 text-amber-400 hover:bg-amber-950/40 cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Cancelar atendimento"
                      onClick={() => updateAppointmentStatus(appt, 'cancelled')}
                      className="p-1.5 rounded-md border border-zinc-800 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Top Services + Barber KPIs */}
        <div className="space-y-6">
          <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold font-display text-zinc-100">
                Serviços Mais Agendados
              </h2>
              <Scissors className="w-4 h-4 text-[#D4AF37]" />
            </div>

            {topServices.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Os gráficos serão preenchidos conforme os atendimentos forem registrados.
              </p>
            ) : (
              <div className="space-y-3.5">
                {topServices.map((srv) => (
                  <div key={srv.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-200 font-medium truncate pr-2">
                        {srv.name}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-400 shrink-0">
                        {srv.count}x · {formatCurrencyBRL(srv.revenue)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full bg-[#D4AF37] rounded-full"
                        style={{ width: `${Math.max(8, (srv.count / maxServiceCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold font-display text-zinc-100">
              Desempenho dos Barbeiros
            </h2>

            {barberPerformance.length === 0 ? (
              <p className="text-xs text-zinc-500">Nenhum barbeiro cadastrado.</p>
            ) : (
              <div className="space-y-3">
                {barberPerformance.map((bp) => (
                  <div
                    key={bp.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-zinc-800/60 last:border-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={bp.photoUrl || '/src/assets/images/barber_portrait_1_1797467832298.jpg'}
                        alt={bp.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-zinc-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-100 truncate">
                          {bp.name}
                        </p>
                        <p className="text-xs text-zinc-500 font-mono tabular-nums">
                          {bp.completed}/{bp.total} concluídos
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold font-mono tabular-nums text-[#E5C158]">
                        {formatCurrencyBRL(bp.revenue)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-zinc-500">
                        Com.: {formatCurrencyBRL(bp.commission)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <PaymentModal
        appointment={paymentTarget}
        onClose={() => setPaymentTarget(null)}
        onConfirmPayment={async (method, amount) => {
          if (paymentTarget) {
            await completeAndPayAppointment(paymentTarget, method, amount);
          }
        }}
      />
    </div>
  );
}
