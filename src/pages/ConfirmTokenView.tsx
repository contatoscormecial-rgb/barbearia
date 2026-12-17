import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Scissors,
  XCircle,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useShopData } from '../contexts/ShopDataContext';
import { db } from '../lib/firebase';
import { formatDateBR } from '../lib/scheduling';
import type { AppointmentToken } from '../types/domain';

interface ConfirmTokenViewProps {
  tokenId: string;
  onGoToBooking: () => void;
}

export function ConfirmTokenView({ tokenId, onGoToBooking }: ConfirmTokenViewProps) {
  const { publicSettings } = useShopData();
  const [loading, setLoading] = useState(true);
  const [tokenData, setTokenData] = useState<AppointmentToken | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadToken() {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'appointmentTokens', tokenId));
        if (!active) return;
        if (!snap.exists()) {
          setErrorMsg('Link de agendamento inválido ou não encontrado.');
        } else {
          setTokenData(snap.data() as AppointmentToken);
        }
      } catch {
        if (active) setErrorMsg('Não foi possível consultar este agendamento.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadToken();
    return () => {
      active = false;
    };
  }, [tokenId]);

  const handleAction = async (nextStatus: 'confirmed' | 'cancelled') => {
    if (!tokenData) return;
    setUpdating(true);
    setErrorMsg(null);
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);

      batch.update(doc(db, 'appointmentTokens', tokenData.id), {
        status: nextStatus,
        updatedAt: now,
      });

      batch.update(doc(db, 'appointments', tokenData.appointmentId), {
        status: nextStatus,
        whatsappStatus:
          nextStatus === 'confirmed' ? 'confirmed_by_client' : 'cancelled_by_client',
        updatedAt: now,
      });

      if (nextStatus === 'cancelled') {
        batch.update(doc(db, 'publicSlots', tokenData.slotId), {
          status: 'cancelled',
          updatedAt: now,
        });
      }

      await batch.commit();
      setTokenData({ ...tokenData, status: nextStatus });
    } catch {
      setErrorMsg('Este agendamento já foi finalizado ou não pode mais ser alterado por este link.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-zinc-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#141418] border border-zinc-800 rounded-xl p-7 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center">
            <Scissors className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <h1 className="text-lg font-bold font-display">Confirmação de Horário</h1>
            <p className="text-xs text-zinc-400">{publicSettings.shopName}</p>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400 py-6 text-center">Carregando detalhes...</p>
        ) : errorMsg && !tokenData ? (
          <div className="space-y-4">
            <p className="text-sm text-red-300">{errorMsg}</p>
            <button
              type="button"
              onClick={onGoToBooking}
              className="w-full py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold cursor-pointer"
            >
              Fazer novo agendamento
            </button>
          </div>
        ) : tokenData ? (
          <div className="space-y-5">
            {errorMsg && (
              <p className="p-3 rounded-lg bg-red-950/50 border border-red-800/50 text-xs text-red-200">
                {errorMsg}
              </p>
            )}

            <div className="p-4 rounded-lg bg-[#0B0B0D] border border-zinc-800 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-400">Serviço</span>
                <span className="font-medium text-zinc-100">{tokenData.serviceName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Barbeiro</span>
                <span className="font-medium text-zinc-100">{tokenData.barberName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Data e hora</span>
                <span className="font-mono font-semibold text-[#E5C158]">
                  {formatDateBR(tokenData.date)} às {tokenData.startTime}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-800">
                <span className="text-zinc-400">Situação</span>
                <span className="font-medium text-zinc-200">
                  {tokenData.status === 'confirmed'
                    ? 'Presença confirmada'
                    : tokenData.status === 'cancelled'
                      ? 'Cancelado'
                      : tokenData.status === 'completed'
                        ? 'Atendimento concluído'
                        : 'Aguardando confirmação'}
                </span>
              </div>
            </div>

            {(tokenData.status === 'pending' || tokenData.status === 'confirmed') && (
              <div className="space-y-2.5">
                {tokenData.status === 'pending' && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleAction('confirmed')}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Confirmar Presença
                  </button>
                )}

                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleAction('cancelled')}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-red-800/70 text-red-300 text-sm font-medium hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Cancelar Agendamento
                </button>
              </div>
            )}

            {tokenData.status === 'cancelled' && (
              <button
                type="button"
                onClick={onGoToBooking}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold cursor-pointer"
              >
                <Clock className="w-4 h-4" />
                Escolher Novo Horário
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
