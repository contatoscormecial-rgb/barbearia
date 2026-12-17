import React, { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare, Save, Sparkles, Store } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { WhatsappConnectionCard } from '../components/WhatsappConnectionCard';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { applyBarbeariaUchoaPreset } from '../lib/seedData';
import {
  DAY_LABELS,
  type DayKey,
  type IntegrationSettings,
  type PublicSettings,
} from '../types/domain';

export function SettingsView() {
  const { isAdmin } = useAuth();
  const { publicSettings, integrationSettings, barbers, services } = useShopData();

  const [shopForm, setShopForm] = useState<PublicSettings>(publicSettings);
  const [waForm, setWaForm] = useState<IntegrationSettings>(integrationSettings);
  const [savingShop, setSavingShop] = useState(false);
  const [savingWa, setSavingWa] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setShopForm(publicSettings);
  }, [publicSettings]);

  useEffect(() => {
    setWaForm({ ...integrationSettings, providerMode: 'evolution' });
  }, [integrationSettings]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingShop(true);
    try {
      await setDoc(doc(db, 'settings', 'public'), {
        shopName: shopForm.shopName.trim().slice(0, 120),
        logoUrl: (shopForm.logoUrl || '').trim().slice(0, 500),
        address: shopForm.address.trim().slice(0, 240),
        phone: shopForm.phone.trim().slice(0, 40),
        whatsappNumber: (shopForm.whatsappNumber || '').trim().slice(0, 40),
        instagram: (shopForm.instagram || '').trim().slice(0, 80),
        cancellationPolicy: shopForm.cancellationPolicy.trim().slice(0, 1000),
        minCancelHours: Number(shopForm.minCancelHours) || 2,
        slotIntervalMinutes: Number(shopForm.slotIntervalMinutes) || 30,
        lgpdNotice: (shopForm.lgpdNotice || '').trim().slice(0, 1000),
        openingHours: shopForm.openingHours,
        seeded: Boolean(shopForm.seeded),
        updatedAt: serverTimestamp(),
      });
      setSavedNotice('Configurações da barbearia salvas.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/public');
    } finally {
      setSavingShop(false);
    }
  };

  const handleSaveWa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingWa(true);
    try {
      await setDoc(doc(db, 'settings', 'integrations'), {
        autoConfirmEnabled: waForm.autoConfirmEnabled,
        reminderEnabled: waForm.reminderEnabled,
        reminderHoursBefore: Number(waForm.reminderHoursBefore) || 2,
        notifyChangesEnabled: waForm.notifyChangesEnabled,
        providerMode: 'evolution',
        evolutionInstance: (waForm.evolutionInstance || '').trim().slice(0, 80),
        confirmationTemplate: waForm.confirmationTemplate.trim().slice(0, 1500),
        reminderTemplate: waForm.reminderTemplate.trim().slice(0, 1500),
        rescheduleTemplate: waForm.rescheduleTemplate.trim().slice(0, 1500),
        cancellationTemplate: waForm.cancellationTemplate.trim().slice(0, 1500),
        updatedAt: serverTimestamp(),
      });
      setSavedNotice('Configurações de WhatsApp e mensagens salvas.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/integrations');
    } finally {
      setSavingWa(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isAdmin && (
        <div className="p-4 rounded-lg bg-amber-950/40 border border-amber-800/50 text-xs text-amber-200">
          Modo visualização: apenas administradores podem alterar configurações da barbearia.
        </div>
      )}

      {savedNotice && (
        <div className="px-4 py-3 rounded-lg bg-emerald-950/40 border border-emerald-800/50 text-xs text-emerald-200 flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {savedNotice}
          </span>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="text-emerald-400 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Barbershop Profile & Schedule */}
      <form
        onSubmit={handleSaveShop}
        className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[#D4AF37]" />
            <h2 className="text-base font-semibold font-display">
              Dados da Barbearia e Horário de Funcionamento
            </h2>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={async () => {
                setSavingShop(true);
                try {
                  await applyBarbeariaUchoaPreset(
                    barbers.map((b) => b.id),
                    services.map((s) => s.id),
                  );
                  setSavedNotice(
                    'Padrão Barbearia Uchoa (Felipe Uchoa · Seg a Sex, 08:00 às 18:00) aplicado.',
                  );
                } finally {
                  setSavingShop(false);
                }
              }}
              disabled={savingShop}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B1B21] border border-[#D4AF37]/40 text-xs font-medium text-[#E5C158] hover:border-[#D4AF37] cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Aplicar padrão Barbearia Uchoa (Felipe Uchoa · Seg–Sex 08h–18h)
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Nome da barbearia</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={shopForm.shopName}
              onChange={(e) => setShopForm({ ...shopForm, shopName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">URL do logotipo</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={shopForm.logoUrl || ''}
              onChange={(e) => setShopForm({ ...shopForm, logoUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Endereço completo</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={shopForm.address}
              onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Telefone / WhatsApp</label>
            <input
              type="text"
              required
              disabled={!isAdmin}
              value={shopForm.phone}
              onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Intervalo da grade (min)
            </label>
            <select
              disabled={!isAdmin}
              value={shopForm.slotIntervalMinutes}
              onChange={(e) =>
                setShopForm({ ...shopForm, slotIntervalMinutes: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
            >
              <option value={15}>15 minutos</option>
              <option value={20}>20 minutos</option>
              <option value={30}>30 minutos</option>
              <option value={45}>45 minutos</option>
              <option value={60}>60 minutos</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Antecedência p/ cancelamento (h)
            </label>
            <input
              type="number"
              min="0"
              max="72"
              disabled={!isAdmin}
              value={shopForm.minCancelHours}
              onChange={(e) =>
                setShopForm({ ...shopForm, minCancelHours: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Instagram</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={shopForm.instagram || ''}
              onChange={(e) => setShopForm({ ...shopForm, instagram: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Política de cancelamento
            </label>
            <textarea
              rows={2}
              disabled={!isAdmin}
              value={shopForm.cancellationPolicy}
              onChange={(e) =>
                setShopForm({ ...shopForm, cancellationPolicy: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Aviso de Privacidade (LGPD)
            </label>
            <textarea
              rows={2}
              disabled={!isAdmin}
              value={shopForm.lgpdNotice || ''}
              onChange={(e) => setShopForm({ ...shopForm, lgpdNotice: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-zinc-300">
            Horário de Funcionamento
          </label>
          <div className="grid sm:grid-cols-2 gap-2">
            {(Object.keys(DAY_LABELS) as DayKey[]).map((dayKey) => {
              const sched = shopForm.openingHours[dayKey];
              return (
                <div
                  key={dayKey}
                  className="grid grid-cols-12 items-center gap-2 text-xs bg-[#0B0B0D] p-2.5 rounded-lg border border-zinc-800"
                >
                  <label className="col-span-5 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={sched.enabled}
                      onChange={(e) =>
                        setShopForm({
                          ...shopForm,
                          openingHours: {
                            ...shopForm.openingHours,
                            [dayKey]: { ...sched, enabled: e.target.checked },
                          },
                        })
                      }
                      className="accent-[#D4AF37]"
                    />
                    <span className="truncate">{DAY_LABELS[dayKey]}</span>
                  </label>
                  <input
                    type="time"
                    disabled={!isAdmin || !sched.enabled}
                    value={sched.start}
                    onChange={(e) =>
                      setShopForm({
                        ...shopForm,
                        openingHours: {
                          ...shopForm.openingHours,
                          [dayKey]: { ...sched, start: e.target.value },
                        },
                      })
                    }
                    className="col-span-3 px-1.5 py-1 rounded bg-[#141418] border border-zinc-800 font-mono"
                  />
                  <input
                    type="time"
                    disabled={!isAdmin || !sched.enabled}
                    value={sched.end}
                    onChange={(e) =>
                      setShopForm({
                        ...shopForm,
                        openingHours: {
                          ...shopForm.openingHours,
                          [dayKey]: { ...sched, end: e.target.value },
                        },
                      })
                    }
                    className="col-span-4 px-1.5 py-1 rounded bg-[#141418] border border-zinc-800 font-mono"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingShop}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingShop ? 'Salvando...' : 'Salvar Dados da Barbearia'}
            </button>
          </div>
        )}
      </form>

      {/* WhatsApp Integration & Templates */}
      <form
        onSubmit={handleSaveWa}
        className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-zinc-800/80">
          <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
          <h2 className="text-base font-semibold font-display">
            Integração WhatsApp e Mensagens Automáticas
          </h2>
        </div>

        <p className="text-xs text-zinc-400">
          Variáveis disponíveis nos textos: <span className="font-mono text-[#E5C158]">{'{cliente}'}</span>,{' '}
          <span className="font-mono text-[#E5C158]">{'{barbeiro}'}</span>,{' '}
          <span className="font-mono text-[#E5C158]">{'{servico}'}</span>,{' '}
          <span className="font-mono text-[#E5C158]">{'{data}'}</span>,{' '}
          <span className="font-mono text-[#E5C158]">{'{horario}'}</span>,{' '}
          <span className="font-mono text-[#E5C158]">{'{barbearia}'}</span>,{' '}
          <span className="font-mono text-[#E5C158]">{'{link_confirmacao}'}</span>.
        </p>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Provedor WhatsApp</label>
            <div className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100 flex items-center justify-between">
              <span>Evolution API (via servidor)</span>
              <span className="text-[11px] font-mono text-[#E5C158]">Exclusivo</span>
            </div>
            <p className="text-[11px] text-zinc-500 mt-1">
              Credenciais de API permanecem protegidas nas variáveis de ambiente do servidor.
            </p>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Antecedência do lembrete (horas)
            </label>
            <input
              type="number"
              min="1"
              max="72"
              disabled={!isAdmin}
              value={waForm.reminderHoursBefore}
              onChange={(e) =>
                setWaForm({ ...waForm, reminderHoursBefore: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
            />
          </div>
        </div>

        <WhatsappConnectionCard
          instanceName={waForm.evolutionInstance}
          onInstanceNameChange={(name) =>
            setWaForm((prev) => ({ ...prev, evolutionInstance: name }))
          }
        />

        <div className="flex flex-wrap gap-5 text-xs text-zinc-200">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={waForm.autoConfirmEnabled}
              onChange={(e) =>
                setWaForm({ ...waForm, autoConfirmEnabled: e.target.checked })
              }
              className="accent-[#D4AF37]"
            />
            Enviar confirmação após agendamento
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={waForm.reminderEnabled}
              onChange={(e) =>
                setWaForm({ ...waForm, reminderEnabled: e.target.checked })
              }
              className="accent-[#D4AF37]"
            />
            Habilitar lembrete antes do atendimento
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={waForm.notifyChangesEnabled}
              onChange={(e) =>
                setWaForm({ ...waForm, notifyChangesEnabled: e.target.checked })
              }
              className="accent-[#D4AF37]"
            />
            Notificar reagendamentos e cancelamentos
          </label>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Modelo: Confirmação de Agendamento
            </label>
            <textarea
              rows={4}
              disabled={!isAdmin}
              value={waForm.confirmationTemplate}
              onChange={(e) =>
                setWaForm({ ...waForm, confirmationTemplate: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Modelo: Lembrete antes do horário
            </label>
            <textarea
              rows={4}
              disabled={!isAdmin}
              value={waForm.reminderTemplate}
              onChange={(e) =>
                setWaForm({ ...waForm, reminderTemplate: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Modelo: Reagendamento
            </label>
            <textarea
              rows={3}
              disabled={!isAdmin}
              value={waForm.rescheduleTemplate}
              onChange={(e) =>
                setWaForm({ ...waForm, rescheduleTemplate: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Modelo: Cancelamento
            </label>
            <textarea
              rows={3}
              disabled={!isAdmin}
              value={waForm.cancellationTemplate}
              onChange={(e) =>
                setWaForm({ ...waForm, cancellationTemplate: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingWa}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingWa ? 'Salvando...' : 'Salvar Automação WhatsApp'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
