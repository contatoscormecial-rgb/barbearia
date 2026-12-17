import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { IntegrationSettings, WhatsappLog } from '../types/domain';
import { auth, createSafeId, db, handleFirestoreError, OperationType } from './firebase';
import { formatDateBR } from './scheduling';

export interface TemplateContext {
  cliente: string;
  barbeiro: string;
  servico: string;
  data: string;
  horario: string;
  barbearia: string;
  linkConfirmacao?: string;
}

export function interpolateWhatsappTemplate(template: string, ctx: TemplateContext): string {
  return template
    .replace(/\{cliente\}/g, ctx.cliente)
    .replace(/\{barbeiro\}/g, ctx.barbeiro)
    .replace(/\{servico\}/g, ctx.servico)
    .replace(/\{data\}/g, formatDateBR(ctx.data))
    .replace(/\{horario\}/g, ctx.horario)
    .replace(/\{barbearia\}/g, ctx.barbearia)
    .replace(/\{link_confirmacao\}/g, ctx.linkConfirmacao || '');
}

export function buildConfirmationUrl(tokenId: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin);
  url.searchParams.set('confirmar', tokenId);
  return url.toString();
}

export function buildPublicBookingUrl(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin);
  url.searchParams.set('agendar', '1');
  return url.toString();
}

export async function dispatchWhatsappNotification(params: {
  appointmentId?: string;
  tokenId?: string;
  clientName: string;
  recipientPhone: string;
  messageType: WhatsappLog['messageType'];
  messageBody: string;
  providerMode?: IntegrationSettings['providerMode'];
  instanceName?: string;
}): Promise<{ deliveryStatus: WhatsappLog['deliveryStatus']; provider: string; waUrl: string; errorDetail?: string }> {
  const { appointmentId, tokenId, clientName, recipientPhone, messageType, messageBody, providerMode = 'evolution', instanceName } = params;

  let deliveryStatus: WhatsappLog['deliveryStatus'] = 'wa_link_ready';
  let provider: string = providerMode;
  let errorDetail = '';
  const cleanDigits = recipientPhone.replace(/\D/g, '');
  const normalized = cleanDigits.length === 10 || cleanDigits.length === 11 ? `55${cleanDigits}` : cleanDigits;
  let waUrl = `https://wa.me/${normalized}?text=${encodeURIComponent(messageBody)}`;

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken();
        if (idToken) headers['Authorization'] = `Bearer ${idToken}`;
      } catch {
        // Proceed with tokenId check if public booking
      }
    }

    const resp = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        recipientPhone,
        clientName,
        messageBody,
        messageType,
        providerMode,
        instanceName: instanceName || '',
        tokenId: tokenId || '',
      }),
    });

    if (resp.ok) {
      const data = (await resp.json()) as {
        deliveryStatus?: WhatsappLog['deliveryStatus'];
        provider?: string;
        waUrl?: string;
        errorDetail?: string;
      };
      deliveryStatus = data.deliveryStatus || 'wa_link_ready';
      provider = data.provider || providerMode;
      waUrl = data.waUrl || waUrl;
      errorDetail = data.errorDetail || '';
    }
  } catch (err) {
    errorDetail = err instanceof Error ? err.message.slice(0, 200) : 'Falha de rede ao contatar API WhatsApp';
  }

  const logId = createSafeId('wlog');
  const logPayload = {
    id: logId,
    appointmentId: appointmentId || '',
    clientName: clientName.slice(0, 120),
    recipientPhone: recipientPhone.slice(0, 30),
    messageType,
    messageBody: messageBody.slice(0, 2000),
    deliveryStatus,
    provider: provider.slice(0, 40),
    errorDetail: errorDetail.slice(0, 300),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'whatsappLogs', logId), logPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `whatsappLogs/${logId}`);
  }

  return { deliveryStatus, provider, waUrl, errorDetail: errorDetail || undefined };
}
