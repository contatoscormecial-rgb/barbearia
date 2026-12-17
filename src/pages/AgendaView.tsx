import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Play,
  RefreshCw,
  UserX,
  XCircle,
} from 'lucide-react';
import { PaymentModal } from '../components/AppointmentModal';
import { useShopData } from '../contexts/ShopDataContext';
import {
  addDaysToDateStr,
  formatCurrencyBRL,
  formatDateBR,
  formatShortWeekday,
  getMonthGridDates,
  getTodayDateStr,
  getWeekDates,
} from '../lib/scheduling';
import {
  type Appointment,
  type AppointmentStatus,
  STATUS_LABELS,
} from '../types/domain';

type CalendarMode = 'day' | 'week' | 'month';

interface AgendaViewProps {
  onNewAppointment: (date?: string, barberId?: string) => void;
  onReschedule: (appt: Appointment) => void;
}

const STATUS_STYLE: Record<AppointmentStatus, string> = {
  pending: 'border-amber-600/40 bg-amber-950/25 text-amber-200',
  confirmed: 'border-emerald-600/40 bg-emerald-950/25 text-emerald-200',
  in_progress: 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F5E199]',
  completed: 'border-zinc-700 bg-zinc-900/70 text-zinc-300',
  cancelled: 'border-red-900/40 bg-red-950/20 text-red-400 opacity-65',
  no_show: 'border-rose-700/50 bg-rose-950/35 text-rose-300',
};

export function AgendaView({ onNewAppointment, onReschedule }: AgendaViewProps) {
  const {
    barbers,
    appointments,
    resources,
    updateAppointmentStatus,
    completeAndPayAppointment,
    sendAppointmentReminder,
  } = useShopData();

  const [viewMode, setViewMode] = useState<CalendarMode>('day');
  const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
  const [barberFilter, setBarberFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [paymentTarget, setPaymentTarget] = useState<Appointment | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackWaUrl, setFeedbackWaUrl] = useState<string | null>(null);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (barberFilter !== 'all' && a.barberId !== barberFilter) return false;
      if (statusFilter === 'active' && a.status === 'cancelled') return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && a.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [appointments, barberFilter, statusFilter]);

  const navigateDate = (direction: -1 | 1) => {
    if (viewMode === 'day') {
      setSelectedDate((d) => addDaysToDateStr(d, direction));
    } else if (viewMode === 'week') {
      setSelectedDate((d) => addDaysToDateStr(d, direction * 7));
    } else {
      const [y, m] = selectedDate.split('-').map(Number);
      const dt = new Date(y, m - 1 + direction, 1);
      setSelectedDate(
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`,
      );
    }
  };

  const dayAppointments = useMemo(
    () =>
      filteredAppointments
        .filter((a) => a.date === selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [filteredAppointments, selectedDate],
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const monthData = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return {
      label: new Date(y, (m || 1) - 1, 1).toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric',
      }),
      cells: getMonthGridDates(y, (m || 1) - 1),
    };
  }, [selectedDate]);

  const handleReminder = async (appt: Appointment) => {
    const res = await sendAppointmentReminder(appt);
    if (res.deliveryStatus === 'sent') {
      setFeedbackWaUrl(null);
      setFeedbackMsg(`Lembrete enviado via WhatsApp API para ${appt.clientName}.`);
    } else {
      setFeedbackWaUrl(res.waUrl);
      setFeedbackMsg(`Lembrete pronto para ${appt.clientName}.`);
    }
  };

  const resourceNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of resources) map[r.id] = r.name;
    return map;
  }, [resources]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-[#0B0B0D] p-1 rounded-lg border border-zinc-800">
            {(
              [
                { id: 'day', label: 'Diário' },
                { id: 'week', label: 'Semanal' },
                { id: 'month', label: 'Mensal' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  viewMode === m.id
                    ? 'bg-[#D4AF37] text-[#0B0B0D] font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateDate(-1)}
              className="p-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-zinc-300 hover:border-zinc-700 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(getTodayDateStr())}
              className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/50 cursor-pointer"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => navigateDate(1)}
              className="p-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-zinc-300 hover:border-zinc-700 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs font-mono text-zinc-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={barberFilter}
            onChange={(e) => setBarberFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-200"
          >
            <option value="all">Todos os barbeiros</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-200"
          >
            <option value="active">Ativos (sem cancelados)</option>
            <option value="all">Todos os status</option>
            <option value="pending">Pendentes</option>
            <option value="confirmed">Confirmados</option>
            <option value="completed">Concluídos</option>
            <option value="no_show">Não compareceram</option>
            <option value="cancelled">Cancelados</option>
          </select>
        </div>
      </div>

      {feedbackMsg && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-950/40 border border-emerald-800/50 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span>{feedbackMsg}</span>
            {feedbackWaUrl && (
              <a
                href={feedbackWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                Abrir WhatsApp
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setFeedbackMsg(null);
              setFeedbackWaUrl(null);
            }}
            className="text-emerald-400 hover:text-white cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#D4AF37]" />
              <h2 className="text-sm font-semibold font-display text-zinc-100">
                Agenda de {formatDateBR(selectedDate)} ({formatShortWeekday(selectedDate)})
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onNewAppointment(
                  selectedDate,
                  barberFilter !== 'all' ? barberFilter : undefined,
                )
              }
              className="text-xs font-medium text-[#E5C158] hover:underline cursor-pointer"
            >
              + Agendar neste dia
            </button>
          </div>

          {dayAppointments.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm text-zinc-400">
                Nenhum agendamento encontrado para {formatDateBR(selectedDate)}.
              </p>
              <button
                type="button"
                onClick={() => onNewAppointment(selectedDate)}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer"
              >
                Criar agendamento
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {dayAppointments.map((appt) => {
                const resNames = (appt.resourceIds || [])
                  .map((rid) => resourceNameMap[rid])
                  .filter(Boolean);
                return (
                  <div
                    key={appt.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-zinc-900/30 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-center shrink-0 min-w-[84px]">
                        <span className="block text-sm font-bold font-mono tabular-nums text-[#E5C158]">
                          {appt.startTime}
                        </span>
                        <span className="block text-[11px] font-mono tabular-nums text-zinc-500">
                          até {appt.endTime}
                        </span>
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-zinc-100">
                            {appt.clientName}
                          </h3>
                          <span className="text-xs text-zinc-500 font-mono">
                            {appt.clientWhatsapp}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium border ${STATUS_STYLE[appt.status]}`}
                          >
                            {STATUS_LABELS[appt.status]}
                          </span>
                        </div>

                        <p className="text-xs text-zinc-300">
                          {appt.serviceName} ({appt.durationMinutes} min ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatCurrencyBRL(appt.servicePrice)}
                          </span>
                          ) — Barbeiro: <strong>{appt.barberName}</strong>
                        </p>

                        <p className="text-[11px] text-zinc-500">
                          {resNames.length > 0 ? `Recursos: ${resNames.join(', ')} · ` : ''}
                          Pagamento:{' '}
                          {appt.paymentStatus === 'paid'
                            ? `Pago (${appt.paymentMethod})`
                            : 'Em aberto'}
                          {appt.notes ? ` · Obs: ${appt.notes}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {appt.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updateAppointmentStatus(appt, 'confirmed')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs hover:bg-emerald-900/60 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Confirmar
                        </button>
                      )}
                      {appt.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => updateAppointmentStatus(appt, 'in_progress')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E5C158] text-xs hover:bg-[#D4AF37]/25 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Iniciar
                        </button>
                      )}
                      {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => setPaymentTarget(appt)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          Concluir + Pagar
                        </button>
                      )}
                      {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReminder(appt)}
                            title="Enviar lembrete no WhatsApp"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-zinc-300 text-xs hover:border-emerald-600/50 hover:text-emerald-300 cursor-pointer"
                          >
                            <Bell className="w-3.5 h-3.5" />
                            Lembrete
                          </button>
                          <button
                            type="button"
                            onClick={() => onReschedule(appt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-zinc-300 text-xs hover:bg-zinc-800 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Reagendar
                          </button>
                          <button
                            type="button"
                            onClick={() => updateAppointmentStatus(appt, 'no_show')}
                            title="Cliente não compareceu"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-amber-400 text-xs hover:bg-amber-950/40 cursor-pointer"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            Faltou
                          </button>
                          <button
                            type="button"
                            onClick={() => updateAppointmentStatus(appt, 'cancelled')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-red-400 text-xs hover:bg-red-950/40 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((d) => {
            const list = filteredAppointments
              .filter((a) => a.date === d)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isToday = d === getTodayDateStr();
            return (
              <div
                key={d}
                className={`bg-[#141418] border rounded-xl flex flex-col min-h-[280px] ${
                  isToday ? 'border-[#D4AF37]/60' : 'border-zinc-800/90'
                }`}
              >
                <div className="px-3 py-2.5 border-b border-zinc-800/80 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] uppercase text-zinc-400 block">
                      {formatShortWeekday(d)}
                    </span>
                    <span className="text-xs font-mono font-semibold text-zinc-100">
                      {formatDateBR(d).slice(0, 5)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNewAppointment(d)}
                    className="text-xs text-[#E5C158] hover:underline cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <div className="p-2 space-y-2 flex-1 overflow-y-auto">
                  {list.length === 0 ? (
                    <p className="text-[11px] text-zinc-600 text-center pt-6">Livre</p>
                  ) : (
                    list.map((appt) => (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d);
                          setViewMode('day');
                        }}
                        className={`w-full text-left p-2 rounded-lg border text-[11px] space-y-0.5 cursor-pointer hover:brightness-110 ${STATUS_STYLE[appt.status]}`}
                      >
                        <div className="font-mono font-semibold flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          {appt.startTime}
                        </div>
                        <p className="font-medium truncate">{appt.clientName}</p>
                        <p className="opacity-80 truncate">
                          {appt.serviceName} · {appt.barberName.split(' ')[0]}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold font-display capitalize text-zinc-100">
              {monthData.label}
            </h2>
            <span className="text-xs text-zinc-400">Clique em um dia para abrir a agenda</span>
          </div>

          <div className="grid grid-cols-7 border-b border-zinc-800/80 text-center text-[11px] font-medium text-zinc-400 py-2">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {monthData.cells.map((cell) => {
              const dayList = filteredAppointments.filter((a) => a.date === cell.date);
              const isSelected = cell.date === selectedDate;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.date);
                    setViewMode('day');
                  }}
                  className={`min-h-[88px] p-2 border-b border-r border-zinc-800/60 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    cell.inMonth ? 'bg-[#141418] hover:bg-zinc-900/60' : 'bg-[#0E0E11] opacity-45'
                  } ${isSelected ? 'ring-1 ring-inset ring-[#D4AF37]' : ''}`}
                >
                  <span className="text-xs font-mono tabular-nums text-zinc-300">
                    {cell.date.slice(8)}
                  </span>
                  {dayList.length > 0 && (
                    <div className="space-y-1">
                      <span className="block text-[11px] font-mono tabular-nums text-[#E5C158]">
                        {dayList.length} agend.
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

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
