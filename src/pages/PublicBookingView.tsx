import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Phone,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { useShopData } from '../contexts/ShopDataContext';
import {
  computeAvailableSlots,
  formatCurrencyBRL,
  formatDateBR,
  getTodayDateStr,
} from '../lib/scheduling';

interface PublicBookingViewProps {
  onBackToStaff?: () => void;
}

export function PublicBookingView({ onBackToStaff }: PublicBookingViewProps) {
  const {
    loadingPublic,
    publicSettings,
    barbers,
    services,
    resources,
    publicSlots,
    createBooking,
  } = useShopData();

  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const activeBarbers = useMemo(() => barbers.filter((b) => b.active), [barbers]);

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedBarberId, setSelectedBarberId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateStr());
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [notes, setNotes] = useState('');
  const [lgpdConsent, setLgpdConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedResult, setConfirmedResult] = useState<{
    appointmentId: string;
    confirmUrl: string;
    waUrl: string;
    whatsappStatus: string;
    serviceName: string;
    barberName: string;
    date: string;
    time: string;
  } | null>(null);

  const selectedService =
    activeServices.find((s) => s.id === selectedServiceId) || activeServices[0];

  const eligibleBarbers = useMemo(() => {
    if (!selectedService || selectedService.barberIds.length === 0) return activeBarbers;
    return activeBarbers.filter((b) => selectedService.barberIds.includes(b.id));
  }, [activeBarbers, selectedService]);

  const selectedBarber =
    eligibleBarbers.find((b) => b.id === selectedBarberId) || eligibleBarbers[0];

  const slots = useMemo(() => {
    if (!selectedService || !selectedBarber) return [];
    return computeAvailableSlots({
      date: selectedDate,
      barber: selectedBarber,
      service: selectedService,
      settings: publicSettings,
      occupiedSlots: publicSlots,
      resources,
    });
  }, [selectedDate, selectedBarber, selectedService, publicSettings, publicSlots, resources]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedService || !selectedBarber) {
      setErrorMsg('Escolha um serviço e um barbeiro disponíveis.');
      return;
    }
    if (!selectedTime) {
      setErrorMsg('Selecione um horário disponível.');
      return;
    }
    if (!clientName.trim() || clientWhatsapp.replace(/\D/g, '').length < 10) {
      setErrorMsg('Informe seu nome completo e WhatsApp com DDD.');
      return;
    }
    if (!lgpdConsent) {
      setErrorMsg('Marque a autorização de uso de dados (LGPD) para concluir.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createBooking({
        clientName,
        clientWhatsapp,
        barberId: selectedBarber.id,
        serviceId: selectedService.id,
        date: selectedDate,
        startTime: selectedTime,
        notes,
        source: 'public_link',
        lgpdConsent: true,
      });

      setConfirmedResult({
        appointmentId: res.appointmentId,
        confirmUrl: res.confirmUrl,
        waUrl: res.waUrl,
        whatsappStatus: res.whatsappStatus,
        serviceName: selectedService.name,
        barberName: selectedBarber.name,
        date: selectedDate,
        time: selectedTime,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir seu agendamento. Tente outro horário.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-zinc-100">
      {/* Hero Banner */}
      <div className="relative h-64 sm:h-72 border-b border-zinc-800/80 overflow-hidden">
        <img
          src="/src/assets/images/hero_barbershop_luxury_1797467832077.jpg"
          alt={publicSettings.shopName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/70 to-[#0B0B0D]/40" />

        <div className="relative z-10 max-w-5xl mx-auto h-full px-4 sm:px-6 py-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src={publicSettings.logoUrl || '/src/assets/images/barbershop_logo_mark_1797467832132.jpg'}
                alt={publicSettings.shopName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg border border-[#D4AF37]/50 object-cover"
              />
              <span className="text-base font-bold font-display text-white">
                {publicSettings.shopName}
              </span>
            </div>

            {onBackToStaff && (
              <button
                type="button"
                onClick={onBackToStaff}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141418]/90 border border-zinc-700 text-xs text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Área da Equipe
              </button>
            )}
          </div>

          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-white text-balance">
              {publicSettings.shopName} — Cortes e Cuidados
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                {publicSettings.address}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                {publicSettings.phone}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                Seg–Sex {publicSettings.openingHours?.mon?.start || '08:00'} às{' '}
                {publicSettings.openingHours?.mon?.end || '18:00'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Booking Container */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {loadingPublic ? (
          <div className="p-12 text-center text-sm text-zinc-400">
            Carregando agenda da barbearia...
          </div>
        ) : activeServices.length === 0 || activeBarbers.length === 0 ? (
          <div className="bg-[#141418] border border-zinc-800 rounded-xl p-10 text-center space-y-3">
            <Scissors className="w-8 h-8 text-[#D4AF37] mx-auto" />
            <h2 className="text-lg font-semibold font-display">
              Agenda online em preparação
            </h2>
            <p className="text-sm text-zinc-400 max-w-md mx-auto">
              A barbearia ainda está finalizando o cadastro de serviços e barbeiros disponíveis para agendamento online.
            </p>
          </div>
        ) : confirmedResult ? (
          <div className="max-w-xl mx-auto bg-[#141418] border border-[#D4AF37]/40 rounded-xl p-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
              <div className="space-y-1">
                <h2 className="text-xl font-bold font-display text-white">
                  Agendamento Confirmado
                </h2>
                <p className="text-sm text-zinc-400">
                  Seu horário já está reservado na agenda da barbearia.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0B0B0D] border border-zinc-800 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-400">Serviço</span>
                <span className="font-medium text-zinc-100">{confirmedResult.serviceName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Profissional</span>
                <span className="font-medium text-zinc-100">{confirmedResult.barberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Data e horário</span>
                <span className="font-mono font-semibold text-[#E5C158]">
                  {formatDateBR(confirmedResult.date)} às {confirmedResult.time}
                </span>
              </div>
            </div>

            {confirmedResult.whatsappStatus === 'sent' && (
              <div className="px-4 py-3 rounded-lg bg-emerald-950/30 border border-emerald-800/50 text-xs text-emerald-200 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Comprovante enviado automaticamente para o seu WhatsApp.</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              {confirmedResult.whatsappStatus !== 'sent' && (
                <a
                  href={confirmedResult.waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  Abrir comprovante no WhatsApp
                </a>
              )}
              <a
                href={confirmedResult.confirmUrl}
                className="flex-1 inline-flex items-center justify-center px-4 py-3 rounded-lg border border-zinc-700 text-sm text-zinc-200 hover:border-[#D4AF37]"
              >
                Gerenciar / Cancelar
              </a>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfirmedResult(null);
                setSelectedTime('');
              }}
              className="w-full text-center text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Fazer outro agendamento
            </button>
          </div>
        ) : (
          <form onSubmit={handleConfirmBooking} className="grid lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Service, Barber, Date & Time */}
            <div className="lg:col-span-2 space-y-6">
              {/* 1. Service */}
              <section className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold font-display text-zinc-100">
                  1. Escolha o serviço
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {activeServices.map((srv) => {
                    const isSelected = selectedService?.id === srv.id;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => {
                          setSelectedServiceId(srv.id);
                          setSelectedTime('');
                        }}
                        className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#D4AF37]/12 border-[#D4AF37] text-white'
                            : 'bg-[#0B0B0D] border-zinc-800 text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-sm">{srv.name}</span>
                          <span className="font-mono text-sm font-semibold text-[#E5C158] shrink-0">
                            {formatCurrencyBRL(srv.price)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-1 line-clamp-2">
                          {srv.description || srv.category}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-500 mt-2">
                          Duração: {srv.durationMinutes} min
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Barber */}
              <section className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold font-display text-zinc-100">
                  {eligibleBarbers.length === 1
                    ? '2. Profissional responsável'
                    : '2. Escolha o barbeiro'}
                </h2>
                {eligibleBarbers.length === 1 && selectedBarber ? (
                  <div className="p-4 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/10 flex items-center gap-4">
                    <img
                      src={
                        selectedBarber.photoUrl ||
                        '/src/assets/images/barber_portrait_1_1797467832298.jpg'
                      }
                      alt={selectedBarber.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-full object-cover border border-[#D4AF37]/70 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {selectedBarber.name}
                      </p>
                      <p className="text-xs text-zinc-300 truncate mt-0.5">
                        {selectedBarber.specialties.join(' · ')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-3 gap-3">
                    {eligibleBarbers.map((barber) => {
                      const isSelected = selectedBarber?.id === barber.id;
                      return (
                        <button
                          key={barber.id}
                          type="button"
                          onClick={() => {
                            setSelectedBarberId(barber.id);
                            setSelectedTime('');
                          }}
                          className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#D4AF37]/12 border-[#D4AF37]'
                              : 'bg-[#0B0B0D] border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <img
                            src={
                              barber.photoUrl ||
                              '/src/assets/images/barber_portrait_1_1797467832298.jpg'
                            }
                            alt={barber.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-full object-cover border border-zinc-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-100 truncate">
                              {barber.name}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {barber.specialties.slice(0, 2).join(' · ')}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 3. Date & Time */}
              <section className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-semibold font-display text-zinc-100 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#D4AF37]" />
                    3. Data e horário disponível
                  </h2>
                  <input
                    type="date"
                    min={getTodayDateStr()}
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedTime('');
                    }}
                    className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {selectedBarber?.daysOff.includes(selectedDate) ? (
                  <p className="text-sm text-amber-400 py-4">
                    Este profissional está de folga na data selecionada. Escolha outra data ou outro barbeiro.
                  </p>
                ) : slots.filter((s) => s.available).length === 0 ? (
                  <p className="text-sm text-zinc-400 py-4">
                    Não há horários disponíveis para esta combinação nesta data. Tente outro dia ou profissional.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                    {slots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedTime(slot.time)}
                        className={`py-2.5 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                          selectedTime === slot.time
                            ? 'bg-[#D4AF37] text-[#0B0B0D] border-[#D4AF37] font-bold'
                            : slot.available
                              ? 'bg-[#0B0B0D] text-zinc-200 border-zinc-800 hover:border-[#D4AF37]/60 cursor-pointer'
                              : 'bg-zinc-900/30 text-zinc-600 border-zinc-900 line-through cursor-not-allowed'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Customer Info & Summary */}
            <div className="space-y-6">
              <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-5 sticky top-6">
                <h2 className="text-base font-semibold font-display text-zinc-100">
                  4. Seus dados e confirmação
                </h2>

                {errorMsg && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-xs text-red-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="p-3.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Serviço</span>
                    <span className="font-medium text-zinc-100">{selectedService?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Barbeiro</span>
                    <span className="font-medium text-zinc-100">{selectedBarber?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Data / Hora</span>
                    <span className="font-mono text-[#E5C158]">
                      {formatDateBR(selectedDate)} {selectedTime ? `· ${selectedTime}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-zinc-800/80">
                    <span className="text-zinc-400">Valor</span>
                    <span className="font-mono font-bold text-zinc-100">
                      {formatCurrencyBRL(selectedService?.price || 0)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Nome completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      WhatsApp (com DDD) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={clientWhatsapp}
                      onChange={(e) => setClientWhatsapp(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Observação (opcional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex: Degradê na zero"
                      className="w-full px-3 py-2.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lgpdConsent}
                    onChange={(e) => setLgpdConsent(e.target.checked)}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>
                    {publicSettings.lgpdNotice ||
                      'Concordo com o uso do meu nome e WhatsApp para confirmação e lembretes deste agendamento (LGPD).'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting || !selectedTime}
                  className="w-full py-3 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-bold hover:bg-[#E5C158] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'Confirmando horário...' : 'Confirmar Agendamento'}
                </button>

                <div className="pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-500 space-y-1">
                  <p className="flex items-center gap-1.5 text-zinc-400">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Política de cancelamento
                  </p>
                  <p>{publicSettings.cancellationPolicy}</p>
                  <p className="flex items-center gap-1.5 pt-1 text-zinc-500">
                    <Clock className="w-3 h-3" />
                    Validação de horário em tempo real
                  </p>
                </div>
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
