import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Send,
  Settings,
} from 'lucide-react';
import { WhatsappConnectionCard } from '../components/WhatsappConnectionCard';
import { useShopData } from '../contexts/ShopDataContext';
import { formatDateBR, getTodayDateStr } from '../lib/scheduling';
import { dispatchWhatsappNotification } from '../lib/whatsapp';

interface WhatsappViewProps {
  onOpenSettings: () => void;
}

export function WhatsappView({ onOpenSettings }: WhatsappViewProps) {
  const {
    appointments,
    whatsappLogs,
    integrationSettings,
    sendAppointmentReminder,
  } = useShopData();

  const [apiStatus, setApiStatus] = useState<{
    configured: boolean;
    provider: string;
  }>({ configured: false, provider: 'evolution' });

  const [manualPhone, setManualPhone] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualMsg, setManualMsg] = useState('');
  const [sendingManual, setSendingManual] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackWaUrl, setFeedbackWaUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/whatsapp/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean; provider?: string }) => {
        setApiStatus({
          configured: Boolean(data.configured),
          provider: data.provider || 'evolution',
        });
      })
      .catch(() => {});
  }, []);

  const today = getTodayDateStr();
  const pendingReminders = useMemo(
    () =>
      appointments
        .filter(
          (a) =>
            a.date >= today &&
            (a.status === 'pending' || a.status === 'confirmed') &&
            !a.reminderSent,
        )
        .sort((a, b) => `${a.date}_${a.startTime}`.localeCompare(`${b.date}_${b.startTime}`))
        .slice(0, 10),
    [appointments, today],
  );

  const handleManualSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPhone.trim() || !manualMsg.trim()) return;
    setSendingManual(true);
    try {
      const res = await dispatchWhatsappNotification({
        clientName: manualName.trim() || 'Cliente',
        recipientPhone: manualPhone,
        messageType: 'manual',
        messageBody: manualMsg,
        providerMode: integrationSettings.providerMode,
        instanceName: integrationSettings.evolutionInstance,
      });
      if (res.deliveryStatus === 'sent') {
        setFeedbackWaUrl(null);
        setFeedback('Mensagem enviada com sucesso pela API do WhatsApp.');
      } else {
        setFeedbackWaUrl(res.waUrl);
        setFeedback('Mensagem registrada. Clique no botão ao lado para abrir no WhatsApp:');
      }
      setManualMsg('');
    } finally {
      setSendingManual(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-base font-semibold font-display text-zinc-100">
              Automação WhatsApp
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            {apiStatus.configured
              ? 'Evolution API ativa no servidor. Confirmações, lembretes e alterações são disparados automaticamente.'
              : 'Evolution API configurada como provedor único. Adicione os segredos WHATSAPP_API_URL e WHATSAPP_API_TOKEN no servidor e conecte o QR Code abaixo.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:border-[#D4AF37] cursor-pointer shrink-0"
        >
          <Settings className="w-3.5 h-3.5" />
          Personalizar mensagens
        </button>
      </div>

      <WhatsappConnectionCard instanceName={integrationSettings.evolutionInstance} />

      {feedback && (
        <div className="px-4 py-3 rounded-lg bg-emerald-950/40 border border-emerald-800/50 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span>{feedback}</span>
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
              setFeedback(null);
              setFeedbackWaUrl(null);
            }}
            className="text-emerald-400 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Reminders Queue */}
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="text-sm font-semibold font-display">
                Lembretes Antes do Atendimento
              </h3>
            </div>
            <span className="text-xs font-mono text-zinc-400">
              {pendingReminders.length} pendentes
            </span>
          </div>

          <div className="divide-y divide-zinc-800/70">
            {pendingReminders.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">
                Todos os próximos atendimentos já receberam lembrete.
              </p>
            ) : (
              pendingReminders.map((appt) => (
                <div
                  key={appt.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-100 truncate">
                      {appt.clientName}
                    </p>
                    <p className="text-xs text-zinc-400 font-mono truncate">
                      {formatDateBR(appt.date)} {appt.startTime} · {appt.serviceName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await sendAppointmentReminder(appt);
                      if (res.deliveryStatus === 'sent') {
                        setFeedbackWaUrl(null);
                        setFeedback(`Lembrete enviado via WhatsApp API para ${appt.clientName}.`);
                      } else {
                        setFeedbackWaUrl(res.waUrl);
                        setFeedback(`Lembrete pronto para ${appt.clientName}:`);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Enviar Lembrete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Manual Dispatch */}
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4">
          <h3 className="text-sm font-semibold font-display">
            Envio Rápido para Cliente
          </h3>
          <form onSubmit={handleManualSend} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nome do cliente"
                className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
              />
              <input
                type="tel"
                required
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                placeholder="WhatsApp (11) 99999-9999"
                className="px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <textarea
              rows={3}
              required
              value={manualMsg}
              onChange={(e) => setManualMsg(e.target.value)}
              placeholder="Digite a mensagem personalizada..."
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              disabled={sendingManual}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingManual ? 'Enviando...' : 'Disparar WhatsApp'}
            </button>
          </form>
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-800/80">
          <h3 className="text-sm font-semibold font-display">
            Histórico de Notificações WhatsApp
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="py-3 px-4 font-medium">Cliente</th>
                <th className="py-3 px-4 font-medium">WhatsApp</th>
                <th className="py-3 px-4 font-medium">Tipo</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Mensagem</th>
                <th className="py-3 px-4 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {whatsappLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500">
                    Nenhuma notificação registrada ainda.
                  </td>
                </tr>
              ) : (
                whatsappLogs.map((log) => {
                  const digits = log.recipientPhone.replace(/\D/g, '');
                  const phone = digits.length <= 11 ? `55${digits}` : digits;
                  const waHref = `https://wa.me/${phone}?text=${encodeURIComponent(log.messageBody)}`;
                  return (
                    <tr key={log.id} className="hover:bg-zinc-900/40">
                      <td className="py-3 px-4 font-medium text-zinc-100 whitespace-nowrap">
                        {log.clientName}
                      </td>
                      <td className="py-3 px-4 font-mono text-zinc-400 whitespace-nowrap">
                        {log.recipientPhone}
                      </td>
                      <td className="py-3 px-4 text-zinc-300 whitespace-nowrap capitalize">
                        {log.messageType}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {log.deliveryStatus === 'sent' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Enviado
                          </span>
                        ) : log.deliveryStatus === 'failed' ? (
                          <span
                            title={log.errorDetail || 'Falha no envio automático'}
                            className="inline-flex items-center gap-1 text-amber-400"
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            Falhou
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-zinc-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {log.deliveryStatus}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-zinc-400 max-w-md truncate">
                        {log.messageBody}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {log.deliveryStatus === 'sent' ? (
                          <span className="text-[11px] text-zinc-500">Enviado via API</span>
                        ) : (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#E5C158] hover:underline"
                          >
                            Reenviar manual
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
