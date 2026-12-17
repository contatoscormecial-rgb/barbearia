import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface InstanceOption {
  name: string;
  state: string;
}

interface InstanceStatusResponse {
  configured: boolean;
  instanceName: string;
  state: string;
  connectedNumber?: string;
  profileName?: string;
  disconnectionReasonCode?: number | null;
  missingSecrets?: string[];
  instances?: InstanceOption[];
  error?: string;
}

interface WhatsappConnectionCardProps {
  instanceName?: string;
  onInstanceNameChange?: (name: string) => void;
}

const QR_REFRESH_SECONDS = 20;

export function WhatsappConnectionCard({
  instanceName: externalInstanceName,
  onInstanceNameChange,
}: WhatsappConnectionCardProps) {
  const { user, isAdmin } = useAuth();

  const [instanceInput, setInstanceInput] = useState(externalInstanceName || 'barbearia-uchoa');
  const [pairingPhoneInput, setPairingPhoneInput] = useState('');
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [statusData, setStatusData] = useState<InstanceStatusResponse | null>(null);

  const [qrBase64, setQrBase64] = useState('');
  const [qrCode, setQrCode] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [qrCountdown, setQrCountdown] = useState(QR_REFRESH_SECONDS);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isConnectingRef = useRef(false);

  useEffect(() => {
    if (externalInstanceName && externalInstanceName !== instanceInput) {
      setInstanceInput(externalInstanceName);
    }
  }, [externalInstanceName]);

  const fetchStatus = useCallback(
    async (targetInstance?: string) => {
      if (!user) return;
      try {
        const idToken = await user.getIdToken();
        const queryParam = (targetInstance ?? instanceInput).trim();
        const url = queryParam
          ? `/api/whatsapp/instance/status?instance=${encodeURIComponent(queryParam)}`
          : '/api/whatsapp/instance/status';
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!resp.ok) {
          const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(
            errBody.error ||
              `Não foi possível consultar o status do WhatsApp (HTTP ${resp.status}).`,
          );
          return;
        }
        const data = (await resp.json()) as InstanceStatusResponse;
        setStatusData(data);
        if (!externalInstanceName && data.instanceName && data.instanceName !== instanceInput) {
          setInstanceInput(data.instanceName);
          onInstanceNameChange?.(data.instanceName);
        }
        if (data.state === 'open') {
          setQrBase64('');
          setQrCode('');
          setPairingCode('');
        }
      } catch {
        setErrorMsg('Falha de rede ao consultar o servidor de WhatsApp.');
      } finally {
        setLoadingStatus(false);
      }
    },
    [user, instanceInput, externalInstanceName, onInstanceNameChange],
  );

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const requestConnect = useCallback(
    async (options?: { reset?: boolean; silent?: boolean }) => {
      if (!user || !isAdmin || isConnectingRef.current) return;
      const isReset = Boolean(options?.reset);
      const isSilent = Boolean(options?.silent);
      isConnectingRef.current = true;
      if (isReset) setResetting(true);
      else if (!isSilent) setConnecting(true);
      if (!isSilent) setErrorMsg(null);

      try {
        const idToken = await user.getIdToken();
        const targetName = instanceInput.trim() || statusData?.instanceName || 'barbearia-uchoa';
        const resp = await fetch('/api/whatsapp/instance/connect', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            instanceName: targetName,
            phoneNumber: pairingPhoneInput.trim(),
            reset: isReset,
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          error?: string;
          instanceName?: string;
          state?: string;
          qrBase64?: string;
          qrCode?: string;
          pairingCode?: string;
        };
        if (!resp.ok || data.ok === false || data.error) {
          if (!isSilent) {
            setErrorMsg(data.error || 'Não foi possível gerar o QR Code na Evolution API.');
          }
          await fetchStatus(targetName);
          return;
        }
        if (data.instanceName) {
          setInstanceInput(data.instanceName);
          onInstanceNameChange?.(data.instanceName);
        }
        if (data.qrBase64 || data.qrCode || data.pairingCode) {
          setQrBase64(data.qrBase64 || '');
          setQrCode(data.qrCode || '');
          setPairingCode(data.pairingCode || '');
          setQrCountdown(QR_REFRESH_SECONDS);
        }
        await fetchStatus(data.instanceName);
      } catch (err) {
        if (!isSilent) {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao conectar com a Evolution API.');
        }
      } finally {
        isConnectingRef.current = false;
        setConnecting(false);
        setResetting(false);
      }
    },
    [
      user,
      isAdmin,
      instanceInput,
      pairingPhoneInput,
      statusData?.instanceName,
      onInstanceNameChange,
      fetchStatus,
    ],
  );

  // Poll connection state every 4s while QR / pairing code is active
  useEffect(() => {
    if (!qrBase64 && !qrCode && !pairingCode) return;
    const timer = setInterval(() => {
      fetchStatus();
    }, 4000);
    return () => clearInterval(timer);
  }, [qrBase64, qrCode, pairingCode, fetchStatus]);

  // Auto-refresh QR code every 20s so the user never scans an expired QR token
  useEffect(() => {
    if ((!qrBase64 && !qrCode) || statusData?.state === 'open' || !isAdmin) return;
    const countdownTimer = setInterval(() => {
      setQrCountdown((prev) => {
        if (prev <= 1) {
          void requestConnect({ silent: true });
          return QR_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(countdownTimer);
  }, [qrBase64, qrCode, statusData?.state, isAdmin, requestConnect]);

  const handleLogout = async () => {
    if (!user || !isAdmin) return;
    setDisconnecting(true);
    setErrorMsg(null);
    try {
      const idToken = await user.getIdToken();
      const targetName = instanceInput.trim() || statusData?.instanceName || 'barbearia-uchoa';
      const resp = await fetch('/api/whatsapp/instance/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ instanceName: targetName }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || data.error) {
        setErrorMsg(data.error || 'Não foi possível desconectar o número.');
      } else {
        setQrBase64('');
        setQrCode('');
        setPairingCode('');
        await fetchStatus(targetName);
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const isConfigured = Boolean(statusData?.configured);
  const isConnected = statusData?.state === 'open';
  const hasQr = Boolean(qrBase64 || qrCode || pairingCode);

  return (
    <div className="p-5 rounded-xl bg-[#0B0B0D] border border-zinc-800 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-sm font-semibold font-display text-zinc-100">
              Conectar Número do WhatsApp (QR Code ou Código)
            </h3>
          </div>
          <p className="text-xs text-zinc-400">
            Pareie o celular da Barbearia Uchoa para disparar confirmações e lembretes automáticos aos clientes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            fetchStatus();
          }}
          disabled={loadingStatus}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:border-[#D4AF37] cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
          Atualizar status
        </button>
      </div>

      {loadingStatus ? (
        <div className="py-4 flex items-center gap-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
          Verificando conexão com a Evolution API...
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Nome da instância na Evolution API
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={instanceInput}
                onChange={(e) => {
                  const next = e.target.value.replace(/[^a-zA-Z0-9_-]/g, '');
                  setInstanceInput(next);
                  onInstanceNameChange?.(next);
                }}
                placeholder="barbearia-uchoa"
                className="w-full px-3 py-2 rounded-lg bg-[#141418] border border-zinc-800 text-xs font-mono text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Número p/ código de 8 dígitos (opcional)
              </label>
              <input
                type="tel"
                disabled={!isAdmin || isConnected}
                value={pairingPhoneInput}
                onChange={(e) => setPairingPhoneInput(e.target.value)}
                placeholder="Ex: 11999999999 (se QR falhar)"
                className="w-full px-3 py-2 rounded-lg bg-[#141418] border border-zinc-800 text-xs font-mono text-zinc-100 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isConnected ? (
              <>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-950/40 border border-emerald-800/60 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Conectado
                    {statusData?.connectedNumber ? ` · +${statusData.connectedNumber}` : ''}
                    {statusData?.profileName ? ` (${statusData.profileName})` : ''}
                  </span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={disconnecting}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-900/60 text-xs text-red-300 hover:bg-red-950/40 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {disconnecting ? 'Desconectando...' : 'Desconectar número'}
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {!isConfigured
                      ? 'Aguardando segredos no servidor'
                      : statusData?.state === 'connecting'
                        ? 'Aguardando leitura do QR Code'
                        : statusData?.state === 'not_found'
                          ? 'Instância será criada ao conectar'
                          : 'Número desconectado'}
                  </span>
                </div>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => void requestConnect({ reset: false })}
                      disabled={connecting || resetting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
                    >
                      {connecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <QrCode className="w-3.5 h-3.5" />
                      )}
                      {connecting
                        ? 'Gerando...'
                        : hasQr
                          ? 'Atualizar QR / Código'
                          : 'Gerar QR Code para Conectar'}
                    </button>

                    {isConfigured && (
                      <button
                        type="button"
                        onClick={() => void requestConnect({ reset: true })}
                        disabled={connecting || resetting}
                        title="Apaga a sessão antiga na Evolution API e cria uma nova limpa"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:border-[#D4AF37] disabled:opacity-50 cursor-pointer"
                      >
                        {resetting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        {resetting ? 'Recriando sessão...' : 'Limpar e Recriar Sessão'}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {!isConfigured && (
            <div className="p-4 rounded-lg bg-[#141418] border border-amber-800/50 text-xs text-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-amber-100">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                Falta salvar os segredos da Evolution API no painel do AI Studio
              </div>
              <p className="text-zinc-300 leading-relaxed">
                O servidor ainda não recebeu{' '}
                <span className="font-mono text-[#E5C158]">
                  {(statusData?.missingSecrets || ['WHATSAPP_API_URL', 'WHATSAPP_API_TOKEN']).join(', ')}
                </span>
                . Abra o painel de <strong>Segredos</strong> do AI Studio (menu à direita/topo), salve:
              </p>
              <div className="p-2.5 rounded bg-[#0B0B0D] border border-zinc-800 font-mono text-[11px] text-[#E5C158] space-y-0.5">
                <div>WHATSAPP_PROVIDER = evolution</div>
                <div>WHATSAPP_API_URL = https://sua-evolution-api.com/message/sendText/barbearia-uchoa</div>
                <div>WHATSAPP_API_TOKEN = sua chave da Evolution API</div>
              </div>
              <p className="text-[11px] text-zinc-400">
                Após salvar os segredos, clique em <strong>Gerar QR Code para Conectar</strong> acima.
              </p>
            </div>
          )}

          {statusData?.instances && statusData.instances.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
              <span>Instâncias encontradas:</span>
              {statusData.instances.map((inst) => (
                <button
                  key={inst.name}
                  type="button"
                  onClick={() => {
                    setInstanceInput(inst.name);
                    onInstanceNameChange?.(inst.name);
                    fetchStatus(inst.name);
                  }}
                  className={`px-2.5 py-1 rounded border font-mono cursor-pointer transition-colors ${
                    inst.name === (instanceInput || statusData.instanceName)
                      ? 'border-[#D4AF37] text-[#E5C158] bg-[#D4AF37]/10'
                      : 'border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {inst.name} ({inst.state === 'open' ? 'online' : 'offline'})
                </button>
              ))}
            </div>
          )}

          {typeof statusData?.disconnectionReasonCode === 'number' && !isConnected && (
            <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-800/50 text-xs text-amber-200">
              Último código de desconexão da instância:{' '}
              <span className="font-mono font-semibold">{statusData.disconnectionReasonCode}</span>.{' '}
              Se aparecer &quot;Não foi possível conectar ao dispositivo&quot; no celular, clique em{' '}
              <strong>Limpar e Recriar Sessão</strong> ou informe seu número acima para gerar um código de 8 dígitos.
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {hasQr && !isConnected && (
            <div className="p-5 rounded-xl bg-[#141418] border border-[#D4AF37]/40 flex flex-col sm:flex-row items-center gap-6">
              {(qrCode || qrBase64) && (
                <div className="p-4 rounded-xl bg-white border-2 border-[#D4AF37] shrink-0">
                  {qrCode ? (
                    <QRCodeSVG
                      value={qrCode}
                      size={208}
                      bgColor="#FFFFFF"
                      fgColor="#0B0B0D"
                      level="L"
                    />
                  ) : (
                    <img
                      src={
                        qrBase64.startsWith('data:')
                          ? qrBase64
                          : `data:image/png;base64,${qrBase64}`
                      }
                      alt="QR Code WhatsApp Evolution API"
                      className="w-52 h-52 object-contain"
                    />
                  )}
                </div>
              )}

              <div className="space-y-3 text-xs text-zinc-300">
                <div className="flex items-center gap-2 text-sm font-semibold font-display text-white">
                  <Smartphone className="w-4 h-4 text-[#D4AF37]" />
                  Escaneie com o WhatsApp da barbearia
                </div>
                <ol className="space-y-1.5 list-decimal list-inside text-zinc-300">
                  <li>Abra o WhatsApp no celular que fará os envios</li>
                  <li>
                    Acesse <strong>Aparelhos conectados → Conectar aparelho</strong>
                  </li>
                  <li>Aponte a câmera imediatamente após atualizar o QR Code ao lado</li>
                </ol>

                {pairingCode && (
                  <div className="p-3 rounded-lg bg-[#0B0B0D] border border-[#D4AF37]/50 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <KeyRound className="w-3.5 h-3.5 text-[#D4AF37]" />
                      Ou selecione &quot;Conectar com número de telefone&quot; no WhatsApp e digite:
                    </div>
                    <div className="font-mono text-lg font-bold tracking-widest text-[#E5C158]">
                      {pairingCode}
                    </div>
                  </div>
                )}

                <div className="space-y-1 text-[11px] text-zinc-400">
                  <p>
                    QR Code renova automaticamente em{' '}
                    <span className="font-mono text-[#E5C158]">{qrCountdown}s</span> para evitar expiração.
                  </p>
                  <p className="text-zinc-500">
                    Dica: se o celular exibir &quot;Não foi possível conectar ao dispositivo&quot;, clique em{' '}
                    <strong className="text-zinc-300">Limpar e Recriar Sessão</strong> ou informe o número com DDD para conectar via código.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
