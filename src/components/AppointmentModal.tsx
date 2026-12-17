import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, MessageSquare, X } from 'lucide-react';
import { useShopData } from '../contexts/ShopDataContext';
import {
  computeAvailableSlots,
  formatCurrencyBRL,
  getTodayDateStr,
} from '../lib/scheduling';
import type { Appointment, TransactionPaymentMethod } from '../types/domain';

interface AppointmentModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate?: string;
  defaultBarberId?: string;
  rescheduleTarget?: Appointment | null;
}

export function AppointmentModal({
  open,
  onClose,
  defaultDate,
  defaultBarberId,
  rescheduleTarget,
}: AppointmentModalProps) {
  const {
    barbers,
    services,
    resources,
    clients,
    publicSettings,
    publicSlots,
    createBooking,
    rescheduleAppointment,
  } = useShopData();

  const activeBarbers = useMemo(() => barbers.filter((b) => b.active), [barbers]);
  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);

  const [serviceId, setServiceId] = useState('');
  const [barberId, setBarberId] = useState('');
  const [date, setDate] = useState(defaultDate || getTodayDateStr());
  const [startTime, setStartTime] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [notes, setNotes] = useState('');
  const [lgpdConsent, setLgpdConsent] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    waUrl?: string;
    sentAuto: boolean;
    errorDetail?: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSuccessInfo(null);

    if (rescheduleTarget) {
      setServiceId(rescheduleTarget.serviceId);
      setBarberId(rescheduleTarget.barberId);
      setDate(rescheduleTarget.date);
      setStartTime(rescheduleTarget.startTime);
      setClientName(rescheduleTarget.clientName);
      setClientWhatsapp(rescheduleTarget.clientWhatsapp);
      setNotes(rescheduleTarget.notes || '');
      return;
    }

    setServiceId(activeServices[0]?.id || '');
    setBarberId(defaultBarberId || activeBarbers[0]?.id || '');
    setDate(defaultDate || getTodayDateStr());
    setStartTime('');
    setSelectedClientId('');
    setClientName('');
    setClientWhatsapp('');
    setNotes('');
    setLgpdConsent(true);
  }, [open, rescheduleTarget, defaultDate, defaultBarberId, activeServices, activeBarbers]);

  const selectedService = activeServices.find((s) => s.id === serviceId);
  const eligibleBarbers = useMemo(() => {
    if (!selectedService || selectedService.barberIds.length === 0) return activeBarbers;
    return activeBarbers.filter((b) => selectedService.barberIds.includes(b.id));
  }, [activeBarbers, selectedService]);

  const selectedBarber = activeBarbers.find((b) => b.id === barberId) || eligibleBarbers[0];

  useEffect(() => {
    if (selectedBarber && selectedBarber.id !== barberId) {
      setBarberId(selectedBarber.id);
    }
  }, [selectedBarber, barberId]);

  const slots = useMemo(() => {
    if (!selectedBarber || !selectedService) return [];
    return computeAvailableSlots({
      date,
      barber: selectedBarber,
      service: selectedService,
      settings: publicSettings,
      occupiedSlots: publicSlots,
      resources,
      excludeAppointmentId: rescheduleTarget?.id,
    });
  }, [date, selectedBarber, selectedService, publicSettings, publicSlots, resources, rescheduleTarget?.id]);

  const maintenanceIssues = useMemo(() => {
    if (!selectedService) return [];
    return resources.filter(
      (r) => selectedService.resourceIds.includes(r.id) && r.status === 'maintenance',
    );
  }, [selectedService, resources]);

  if (!open) return null;

  const handleSelectExistingClient = (cid: string) => {
    setSelectedClientId(cid);
    const found = clients.find((c) => c.id === cid);
    if (found) {
      setClientName(found.fullName);
      setClientWhatsapp(found.whatsapp);
    } else {
      setClientName('');
      setClientWhatsapp('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedService || !selectedBarber) {
      setErrorMsg('Cadastre ao menos um serviço e um barbeiro ativo antes de agendar.');
      return;
    }
    if (!startTime) {
      setErrorMsg('Selecione um horário disponível.');
      return;
    }
    if (!rescheduleTarget && (!clientName.trim() || !clientWhatsapp.trim())) {
      setErrorMsg('Informe o nome e WhatsApp do cliente.');
      return;
    }

    setSubmitting(true);
    try {
      if (rescheduleTarget) {
        const res = await rescheduleAppointment(
          rescheduleTarget,
          date,
          startTime,
          selectedBarber.id,
        );
        const sentAuto = res.whatsappStatus === 'sent';
        setSuccessInfo({
          waUrl: res.waUrl,
          sentAuto,
          errorDetail: res.errorDetail,
          message: sentAuto
            ? 'Agendamento reagendado e cliente notificado automaticamente pelo WhatsApp.'
            : 'Agendamento reagendado, mas o envio automático via Evolution API falhou.',
        });
      } else {
        const res = await createBooking({
          clientId: selectedClientId || undefined,
          clientName,
          clientWhatsapp,
          barberId: selectedBarber.id,
          serviceId: selectedService.id,
          date,
          startTime,
          notes,
          source: 'internal',
          lgpdConsent,
        });
        const sentAuto = res.whatsappStatus === 'sent';
        setSuccessInfo({
          waUrl: res.waUrl,
          sentAuto,
          errorDetail: res.whatsappError,
          message: sentAuto
            ? 'Agendamento confirmado e cliente notificado automaticamente pelo WhatsApp.'
            : 'Agendamento salvo, mas o envio automático via WhatsApp não foi concluído.',
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar agendamento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-[#141418] border border-zinc-800 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold font-display text-zinc-100">
            {rescheduleTarget ? 'Reagendar Atendimento' : 'Novo Agendamento'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {successInfo ? (
            <div className="space-y-4 py-4">
              <div
                className={`flex items-start gap-3 p-4 rounded-lg border ${
                  successInfo.sentAuto
                    ? 'bg-emerald-950/40 border-emerald-800/50 text-emerald-200'
                    : 'bg-amber-950/40 border-amber-800/50 text-amber-200'
                }`}
              >
                {successInfo.sentAuto ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-sm">
                  <p className="font-medium">{successInfo.message}</p>
                  <p className="text-xs opacity-85">
                    {successInfo.sentAuto
                      ? 'Horário bloqueado na agenda e confirmação enviada direto ao WhatsApp do cliente.'
                      : successInfo.errorDetail ||
                        'Conecte o WhatsApp na aba WhatsApp/Configurações para enviar automaticamente.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 justify-end">
                {!successInfo.sentAuto && successInfo.waUrl && (
                  <a
                    href={successInfo.waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-700/70 bg-emerald-950/40 text-emerald-200 text-sm font-medium hover:bg-emerald-900/50 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Enviar manualmente pelo WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] cursor-pointer"
                >
                  Concluir
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {!rescheduleTarget && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Cliente cadastrado (opcional)
                    </label>
                    <select
                      value={selectedClientId}
                      onChange={(e) => handleSelectExistingClient(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    >
                      <option value="">+ Novo cliente</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName} ({c.whatsapp})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Serviço *
                    </label>
                    <select
                      value={serviceId}
                      onChange={(e) => {
                        setServiceId(e.target.value);
                        setStartTime('');
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    >
                      {activeServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {formatCurrencyBRL(s.price)} ({s.durationMinutes} min)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {!rescheduleTarget && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Nome completo do cliente *
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Ex: João Pedro Silva"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      WhatsApp do cliente *
                    </label>
                    <input
                      type="tel"
                      required
                      value={clientWhatsapp}
                      onChange={(e) => setClientWhatsapp(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Barbeiro *
                  </label>
                  <select
                    value={barberId}
                    onChange={(e) => {
                      setBarberId(e.target.value);
                      setStartTime('');
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                  >
                    {eligibleBarbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setStartTime('');
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 font-mono focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              {maintenanceIssues.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-700/50 text-xs text-amber-200">
                  Recurso em manutenção vinculado a este serviço:{' '}
                  {maintenanceIssues.map((r) => r.name).join(', ')}. Libere o recurso em Salas e Equipamentos para agendar.
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-zinc-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Horários disponíveis ({selectedService?.durationMinutes || 30} min)
                  </label>
                  {selectedBarber?.daysOff.includes(date) && (
                    <span className="text-xs text-amber-400">Barbeiro de folga nesta data</span>
                  )}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-44 overflow-y-auto pr-1">
                  {slots.length === 0 ? (
                    <p className="col-span-full text-xs text-zinc-500 py-3">
                      Nenhum horário disponível para esta data/profissional.
                    </p>
                  ) : (
                    slots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        title={slot.reason || `Disponível até ${slot.endTime}`}
                        onClick={() => setStartTime(slot.time)}
                        className={`px-2 py-2 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                          startTime === slot.time
                            ? 'bg-[#D4AF37] text-[#0B0B0D] border-[#D4AF37] font-semibold'
                            : slot.available
                              ? 'bg-[#0B0B0D] text-zinc-200 border-zinc-800 hover:border-[#D4AF37]/60 cursor-pointer'
                              : 'bg-zinc-900/40 text-zinc-600 border-zinc-900 line-through cursor-not-allowed'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {!rescheduleTarget && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Observações
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Preferências de corte, navalha ou atendimento..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lgpdConsent}
                      onChange={(e) => setLgpdConsent(e.target.checked)}
                      className="mt-0.5 accent-[#D4AF37]"
                    />
                    <span>
                      Cliente autorizou o registro de nome e WhatsApp para confirmação e histórico de atendimentos (LGPD).
                    </span>
                  </label>
                </>
              )}

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-zinc-800 text-sm text-zinc-300 hover:bg-zinc-800/60 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? 'Salvando...'
                    : rescheduleTarget
                      ? 'Confirmar Reagendamento'
                      : 'Confirmar Agendamento'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

interface PaymentModalProps {
  appointment: Appointment | null;
  onClose: () => void;
  onConfirmPayment: (method: TransactionPaymentMethod, amount: number) => Promise<void>;
}

export function PaymentModal({
  appointment,
  onClose,
  onConfirmPayment,
}: PaymentModalProps) {
  const [method, setMethod] = useState<TransactionPaymentMethod>('pix');
  const [amount, setAmount] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (appointment) {
      setAmount(appointment.servicePrice);
      setMethod('pix');
    }
  }, [appointment]);

  if (!appointment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirmPayment(method, amount);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="w-full max-w-md bg-[#141418] border border-zinc-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold font-display">Concluir e Registrar Pagamento</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm space-y-1">
          <p className="font-medium text-zinc-100">{appointment.clientName}</p>
          <p className="text-xs text-zinc-400">
            {appointment.serviceName} · {appointment.barberName} · {appointment.startTime}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Forma de pagamento
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'pix', label: 'Pix' },
                  { id: 'card', label: 'Cartão' },
                  { id: 'cash', label: 'Dinheiro' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMethod(opt.id)}
                  className={`py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    method === opt.id
                      ? 'bg-[#D4AF37] text-[#0B0B0D] border-[#D4AF37]'
                      : 'bg-[#0B0B0D] text-zinc-300 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Valor recebido (R$)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono tabular-nums text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-zinc-800 text-sm text-zinc-300 hover:bg-zinc-800/60 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Registrando...' : 'Concluir Atendimento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
