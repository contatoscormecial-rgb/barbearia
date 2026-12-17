import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseAppletConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8'),
) as FirebaseAppletConfig;

const sendRateMap = new Map<string, { count: number; resetAt: number }>();
const sentConfirmationTokens = new Set<string>();

function checkRateLimit(ip: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = sendRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (sendRateMap.size > 2000) sendRateMap.clear();
    sendRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

async function verifyStaffBearerToken(
  bearerToken: string,
): Promise<{ ok: boolean; role: string; uid: string }> {
  if (!bearerToken || bearerToken.length > 4096) return { ok: false, role: '', uid: '' };
  try {
    const lookupResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseAppletConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: bearerToken }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!lookupResp.ok) return { ok: false, role: '', uid: '' };
    const lookupData = (await lookupResp.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const userRecord = lookupData.users?.[0];
    if (!userRecord?.localId || !userRecord.emailVerified || userRecord.disabled) {
      return { ok: false, role: '', uid: '' };
    }

    const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseAppletConfig.projectId)}/databases/${encodeURIComponent(firebaseAppletConfig.firestoreDatabaseId)}/documents/users/${encodeURIComponent(userRecord.localId)}`;
    const userDocResp = await fetch(userDocUrl, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userDocResp.ok) return { ok: false, role: '', uid: '' };
    const userDoc = (await userDocResp.json()) as {
      fields?: {
        active?: { booleanValue?: boolean };
        role?: { stringValue?: string };
      };
    };
    const isActive = userDoc.fields?.active?.booleanValue === true;
    const role = userDoc.fields?.role?.stringValue || '';
    const ok = isActive && (role === 'admin' || role === 'barber');
    return { ok, role, uid: userRecord.localId };
  } catch {
    return { ok: false, role: '', uid: '' };
  }
}

function sanitizeInstanceName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim();
  return /^[a-zA-Z0-9_-]{2,64}$/.test(cleaned) ? cleaned : '';
}

function resolveEvolutionTarget(
  customApiUrl: string,
  instanceOverride?: unknown,
): { baseUrl: string; instanceName: string; sendTextUrl: string } | null {
  if (!customApiUrl || !isSafeExternalUrl(customApiUrl)) return null;
  try {
    const parsed = new URL(customApiUrl);
    const baseUrl = parsed.origin;
    const sendMatch = parsed.pathname.match(/\/message\/sendText\/([^/?#]+)/i);
    const pathInstance = sendMatch ? sanitizeInstanceName(decodeURIComponent(sendMatch[1])) : '';
    const override = sanitizeInstanceName(instanceOverride);
    const envInstance = sanitizeInstanceName(process.env.WHATSAPP_INSTANCE || '');
    const instanceName = override || pathInstance || envInstance || 'barbearia-uchoa';
    const sendTextUrl = `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`;
    return { baseUrl, instanceName, sendTextUrl };
  } catch {
    return null;
  }
}

async function verifyPendingBookingToken(tokenId: string): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(tokenId)) return false;
  if (sentConfirmationTokens.has(tokenId)) return false;
  try {
    const tokenUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseAppletConfig.projectId)}/databases/${encodeURIComponent(firebaseAppletConfig.firestoreDatabaseId)}/documents/appointmentTokens/${encodeURIComponent(tokenId)}`;
    const resp = await fetch(tokenUrl, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return false;
    const docData = (await resp.json()) as {
      fields?: { status?: { stringValue?: string } };
    };
    const status = docData.fields?.status?.stringValue || '';
    return status === 'pending';
  } catch {
    return false;
  }
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'barbearia-uchoa' });
});

app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
  const envProvider = (process.env.WHATSAPP_PROVIDER || '').trim();
  const apiToken = (process.env.WHATSAPP_API_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const customApiUrl = (process.env.WHATSAPP_API_URL || '').trim();
  const provider = envProvider || (phoneNumberId ? 'meta_cloud' : 'wa_link');
  const hasMetaCreds = Boolean(apiToken && phoneNumberId);
  const hasCustomCreds = Boolean(customApiUrl && isSafeExternalUrl(customApiUrl));
  const configured = hasMetaCreds || hasCustomCreds;

  res.json({
    configured,
    provider: configured ? provider : 'wa_link',
    hasWebhookVerifyToken: Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
  });
});

app.get('/api/whatsapp/instance/status', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const staff = await verifyStaffBearerToken(bearerToken);
  if (!staff.ok) {
    res.status(401).json({ error: 'Não autorizado.' });
    return;
  }

  const customApiUrl = (process.env.WHATSAPP_API_URL || '').trim();
  const apiToken = (process.env.WHATSAPP_API_TOKEN || '').trim();
  const requestedInstance = typeof req.query.instance === 'string' ? req.query.instance : '';
  const target = resolveEvolutionTarget(customApiUrl, requestedInstance);

  if (!target || !apiToken) {
    const missingSecrets: string[] = [];
    if (!customApiUrl) missingSecrets.push('WHATSAPP_API_URL');
    else if (!target) missingSecrets.push('WHATSAPP_API_URL (precisa começar com https://)');
    if (!apiToken) missingSecrets.push('WHATSAPP_API_TOKEN');
    res.json({
      configured: false,
      state: 'unconfigured',
      missingSecrets,
      instanceName: sanitizeInstanceName(requestedInstance) || 'barbearia-uchoa',
      instances: [],
    });
    return;
  }

  try {
    let availableInstances: Array<{
      name: string;
      connectionStatus: string;
      ownerJid: string;
      profileName: string;
      disconnectionReasonCode: number | null;
    }> = [];

    try {
      const listResp = await fetch(`${target.baseUrl}/instance/fetchInstances`, {
        headers: { apikey: apiToken },
        signal: AbortSignal.timeout(8000),
      });
      if (listResp.ok) {
        const rawList = (await listResp.json()) as Array<{
          name?: string;
          instanceName?: string;
          connectionStatus?: string;
          state?: string;
          ownerJid?: string;
          profileName?: string;
          disconnectionReasonCode?: number | null;
          instance?: {
            instanceName?: string;
            status?: string;
            owner?: string;
            profileName?: string;
          };
        }>;
        if (Array.isArray(rawList)) {
          availableInstances = rawList
            .map((item) => ({
              name: item.name || item.instanceName || item.instance?.instanceName || '',
              connectionStatus:
                item.connectionStatus || item.state || item.instance?.status || 'close',
              ownerJid: item.ownerJid || item.instance?.owner || '',
              profileName: item.profileName || item.instance?.profileName || '',
              disconnectionReasonCode:
                typeof item.disconnectionReasonCode === 'number'
                  ? item.disconnectionReasonCode
                  : null,
            }))
            .filter((i) => Boolean(i.name));
        }
      }
    } catch {
      // Optional listing fallback
    }

    const activeName =
      sanitizeInstanceName(requestedInstance) ||
      (availableInstances.find((i) => i.name === target.instanceName)?.name ||
        availableInstances[0]?.name ||
        target.instanceName);

    let state = 'close';
    try {
      const stateResp = await fetch(
        `${target.baseUrl}/instance/connectionState/${encodeURIComponent(activeName)}`,
        {
          headers: { apikey: apiToken },
          signal: AbortSignal.timeout(8000),
        },
      );
      if (stateResp.ok) {
        const stateData = (await stateResp.json()) as {
          instance?: { state?: string };
          state?: string;
        };
        state = stateData.instance?.state || stateData.state || 'close';
      } else if (stateResp.status === 404) {
        state = 'not_found';
      }
    } catch {
      state = 'error';
    }

    const matched = availableInstances.find((i) => i.name === activeName);
    const connectedNumber = matched?.ownerJid ? matched.ownerJid.split('@')[0] : '';

    res.json({
      configured: true,
      instanceName: activeName,
      state,
      connectedNumber,
      profileName: matched?.profileName || '',
      disconnectionReasonCode: matched?.disconnectionReasonCode ?? null,
      instances: availableInstances.map((i) => ({
        name: i.name,
        state: i.connectionStatus,
      })),
    });
  } catch (err) {
    res.status(200).json({
      configured: true,
      instanceName: target.instanceName,
      state: 'error',
      error: err instanceof Error ? err.message.slice(0, 200) : 'Falha ao consultar Evolution API.',
      instances: [],
    });
  }
});

app.post('/api/whatsapp/instance/connect', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const staff = await verifyStaffBearerToken(bearerToken);
  if (!staff.ok || staff.role !== 'admin') {
    res.status(401).json({ error: 'Apenas administradores podem parear o WhatsApp.' });
    return;
  }

  const customApiUrl = (process.env.WHATSAPP_API_URL || '').trim();
  const apiToken = (process.env.WHATSAPP_API_TOKEN || '').trim();
  const body = (req.body || {}) as {
    instanceName?: unknown;
    phoneNumber?: unknown;
    reset?: unknown;
  };
  const target = resolveEvolutionTarget(customApiUrl, body.instanceName);

  if (!target || !apiToken) {
    res.status(400).json({
      error: 'Configure WHATSAPP_API_URL e WHATSAPP_API_TOKEN nos Segredos antes de gerar o QR Code.',
    });
    return;
  }

  const rawDigits = typeof body.phoneNumber === 'string' ? body.phoneNumber.replace(/\D/g, '') : '';
  const pairingNumber =
    rawDigits.length >= 10 && rawDigits.length <= 15
      ? rawDigits.length <= 11
        ? `55${rawDigits}`
        : rawDigits
      : '';
  const connectQuery = pairingNumber ? `?number=${encodeURIComponent(pairingNumber)}` : '';
  const shouldReset = body.reset === true;

  const extractQrFields = (payload: Record<string, unknown>) => {
    const nestedQr = payload.qrcode as Record<string, unknown> | undefined;
    const nestedInstance = payload.instance as Record<string, unknown> | undefined;
    const qrBase64 =
      (typeof payload.base64 === 'string' && payload.base64) ||
      (typeof nestedQr?.base64 === 'string' && nestedQr.base64) ||
      '';
    const qrCode =
      (typeof payload.code === 'string' && payload.code) ||
      (typeof nestedQr?.code === 'string' && nestedQr.code) ||
      '';
    const pairingCode =
      (typeof payload.pairingCode === 'string' && payload.pairingCode) ||
      (typeof nestedQr?.pairingCode === 'string' && nestedQr.pairingCode) ||
      '';
    const state =
      (typeof nestedInstance?.state === 'string' && nestedInstance.state) ||
      (qrBase64 || qrCode || pairingCode ? 'connecting' : 'open');
    return { qrBase64, qrCode, pairingCode, state };
  };

  try {
    if (shouldReset) {
      await fetch(`${target.baseUrl}/instance/logout/${encodeURIComponent(target.instanceName)}`, {
        method: 'DELETE',
        headers: { apikey: apiToken },
        signal: AbortSignal.timeout(8000),
      }).catch(() => {});
      await fetch(`${target.baseUrl}/instance/delete/${encodeURIComponent(target.instanceName)}`, {
        method: 'DELETE',
        headers: { apikey: apiToken },
        signal: AbortSignal.timeout(8000),
      }).catch(() => {});
    }

    let connectResp = shouldReset
      ? null
      : await fetch(
          `${target.baseUrl}/instance/connect/${encodeURIComponent(target.instanceName)}${connectQuery}`,
          {
            headers: { apikey: apiToken },
            signal: AbortSignal.timeout(12_000),
          },
        );

    let data: Record<string, unknown> = {};
    if (!connectResp || connectResp.status === 404) {
      const createResp = await fetch(`${target.baseUrl}/instance/create`, {
        method: 'POST',
        headers: {
          apikey: apiToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          instanceName: target.instanceName,
          integration: 'WHATSAPP-BAILEYS',
          qrcode: true,
          groupsIgnore: true,
          syncFullHistory: false,
          ...(pairingNumber ? { number: pairingNumber } : {}),
        }),
        signal: AbortSignal.timeout(12_000),
      });

      if (!createResp.ok) {
        const errText = await createResp.text();
        res.status(200).json({
          ok: false,
          error: `Evolution HTTP ${createResp.status}: ${errText.slice(0, 220)}`,
        });
        return;
      }

      const createdData = (await createResp.json()) as Record<string, unknown>;
      const createdExtracted = extractQrFields(createdData);
      if (createdExtracted.qrBase64 || createdExtracted.qrCode || createdExtracted.pairingCode) {
        data = createdData;
      } else {
        connectResp = await fetch(
          `${target.baseUrl}/instance/connect/${encodeURIComponent(target.instanceName)}${connectQuery}`,
          {
            headers: { apikey: apiToken },
            signal: AbortSignal.timeout(12_000),
          },
        );
        if (connectResp.ok) {
          data = (await connectResp.json()) as Record<string, unknown>;
        }
      }
    } else if (connectResp.ok) {
      data = (await connectResp.json()) as Record<string, unknown>;
      const firstTry = extractQrFields(data);
      if (!firstTry.qrBase64 && !firstTry.qrCode && !firstTry.pairingCode && data.count === 0) {
        await fetch(
          `${target.baseUrl}/instance/restart/${encodeURIComponent(target.instanceName)}`,
          {
            method: 'POST',
            headers: { apikey: apiToken },
            signal: AbortSignal.timeout(8000),
          },
        ).catch(() => {});
        const retryResp = await fetch(
          `${target.baseUrl}/instance/connect/${encodeURIComponent(target.instanceName)}${connectQuery}`,
          {
            headers: { apikey: apiToken },
            signal: AbortSignal.timeout(12_000),
          },
        );
        if (retryResp.ok) {
          data = (await retryResp.json()) as Record<string, unknown>;
        }
      }
    } else {
      const errText = await connectResp.text();
      res.status(200).json({
        ok: false,
        error: `Evolution HTTP ${connectResp.status}: ${errText.slice(0, 220)}`,
      });
      return;
    }

    const { qrBase64, qrCode, pairingCode, state } = extractQrFields(data);

    res.json({
      ok: true,
      instanceName: target.instanceName,
      state,
      qrBase64,
      qrCode,
      pairingCode,
    });
  } catch (err) {
    res.status(200).json({
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 220) : 'Falha ao gerar QR Code.',
    });
  }
});

app.post('/api/whatsapp/instance/logout', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const staff = await verifyStaffBearerToken(bearerToken);
  if (!staff.ok || staff.role !== 'admin') {
    res.status(401).json({ error: 'Apenas administradores podem desconectar o WhatsApp.' });
    return;
  }

  const customApiUrl = (process.env.WHATSAPP_API_URL || '').trim();
  const apiToken = (process.env.WHATSAPP_API_TOKEN || '').trim();
  const body = (req.body || {}) as { instanceName?: unknown };
  const target = resolveEvolutionTarget(customApiUrl, body.instanceName);

  if (!target || !apiToken) {
    res.status(400).json({ error: 'Configuração da Evolution API ausente.' });
    return;
  }

  try {
    const resp = await fetch(
      `${target.baseUrl}/instance/logout/${encodeURIComponent(target.instanceName)}`,
      {
        method: 'DELETE',
        headers: { apikey: apiToken },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!resp.ok) {
      const errText = await resp.text();
      res.status(200).json({
        ok: false,
        error: `Evolution HTTP ${resp.status}: ${errText.slice(0, 200)}`,
      });
      return;
    }
    res.json({ ok: true, instanceName: target.instanceName, state: 'close' });
  } catch (err) {
    res.status(200).json({
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 200) : 'Falha ao desconectar instância.',
    });
  }
});

interface SendWhatsappBody {
  recipientPhone?: unknown;
  clientName?: unknown;
  messageBody?: unknown;
  messageType?: unknown;
  providerMode?: unknown;
  instanceName?: unknown;
  tokenId?: unknown;
}

app.post('/api/whatsapp/send', async (req: Request, res: Response) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'Muitas solicitações de envio. Aguarde um minuto.' });
    return;
  }

  const body = (req.body || {}) as SendWhatsappBody;

  if (typeof body.recipientPhone !== 'string' || typeof body.messageBody !== 'string') {
    res.status(400).json({ error: 'Telefone do destinatário e mensagem são obrigatórios.' });
    return;
  }

  const normalizedPhone = normalizePhone(body.recipientPhone);
  if (normalizedPhone.length < 10 || normalizedPhone.length > 15) {
    res.status(400).json({ error: 'Número de WhatsApp inválido.' });
    return;
  }

  const messageBody = body.messageBody.trim().slice(0, 2000);
  if (!messageBody) {
    res.status(400).json({ error: 'A mensagem não pode estar vazia.' });
    return;
  }

  const waUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(messageBody)}`;

  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const isConfirmation = body.messageType === 'confirmation';
  const tokenId = typeof body.tokenId === 'string' ? body.tokenId.trim() : '';

  const staffAuth = bearerToken ? await verifyStaffBearerToken(bearerToken) : { ok: false, role: '', uid: '' };
  const isAuthorizedStaff = staffAuth.ok;
  const isAuthorizedPublicBooking =
    !isAuthorizedStaff && isConfirmation && tokenId
      ? await verifyPendingBookingToken(tokenId)
      : false;

  if (!isAuthorizedStaff && !isAuthorizedPublicBooking) {
    res.status(401).json({ error: 'Não autorizado para disparar mensagens pela API.' });
    return;
  }

  if (isAuthorizedPublicBooking && tokenId) {
    if (sentConfirmationTokens.size > 5000) sentConfirmationTokens.clear();
    sentConfirmationTokens.add(tokenId);
  }

  const envProvider = (process.env.WHATSAPP_PROVIDER || '').trim();
  const apiToken = (process.env.WHATSAPP_API_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const customApiUrl = (process.env.WHATSAPP_API_URL || '').trim();

  const requestedMode = typeof body.providerMode === 'string' ? body.providerMode : 'wa_link';

  try {
    if ((requestedMode === 'meta_cloud' || envProvider === 'meta_cloud') && apiToken && phoneNumberId) {
      const metaEndpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
      const metaResp = await fetch(metaEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedPhone,
          type: 'text',
          text: {
            preview_url: true,
            body: messageBody,
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!metaResp.ok) {
        const errText = await metaResp.text();
        res.status(200).json({
          success: false,
          deliveryStatus: 'failed',
          provider: 'meta_cloud',
          errorDetail: `Meta API HTTP ${metaResp.status}: ${errText.slice(0, 200)}`,
          waUrl,
        });
        return;
      }

      const data = (await metaResp.json()) as { messages?: Array<{ id?: string }> };
      res.json({
        success: true,
        deliveryStatus: 'sent',
        provider: 'meta_cloud',
        externalMessageId: data?.messages?.[0]?.id || null,
        waUrl,
      });
      return;
    }

    if ((requestedMode === 'evolution' || requestedMode === 'custom_webhook' || customApiUrl) && customApiUrl && isSafeExternalUrl(customApiUrl)) {
      const effectiveProvider =
        requestedMode === 'evolution' || envProvider === 'evolution'
          ? 'evolution'
          : requestedMode !== 'wa_link'
            ? requestedMode
            : envProvider || 'custom_webhook';

      let evolutionTarget =
        effectiveProvider === 'evolution'
          ? resolveEvolutionTarget(customApiUrl, body.instanceName)
          : null;

      if (effectiveProvider === 'evolution' && evolutionTarget && apiToken) {
        try {
          const listResp = await fetch(`${evolutionTarget.baseUrl}/instance/fetchInstances`, {
            headers: { apikey: apiToken },
            signal: AbortSignal.timeout(5000),
          });
          if (listResp.ok) {
            const rawList = (await listResp.json()) as Array<{
              name?: string;
              instanceName?: string;
              connectionStatus?: string;
              state?: string;
              instance?: { instanceName?: string; status?: string };
            }>;
            if (Array.isArray(rawList) && rawList.length > 0) {
              const normalized = rawList
                .map((item) => ({
                  name: item.name || item.instanceName || item.instance?.instanceName || '',
                  status: item.connectionStatus || item.state || item.instance?.status || 'close',
                }))
                .filter((i) => Boolean(i.name));

              const requestedOpen = normalized.find(
                (i) => i.name === evolutionTarget!.instanceName && i.status === 'open',
              );
              const anyOpen = normalized.find((i) => i.status === 'open');
              if (!requestedOpen && anyOpen) {
                evolutionTarget = resolveEvolutionTarget(customApiUrl, anyOpen.name);
              } else if (!requestedOpen && !anyOpen) {
                res.status(200).json({
                  success: false,
                  deliveryStatus: 'failed',
                  provider: 'evolution',
                  errorDetail:
                    'WhatsApp desconectado na Evolution API. Pareie o aparelho pelo QR Code ou código de 8 dígitos antes de enviar.',
                  waUrl,
                });
                return;
              }
            }
          }
        } catch {
          // Proceed with target sendText call if listing fails
        }
      }

      const destinationUrl = evolutionTarget ? evolutionTarget.sendTextUrl : customApiUrl;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiToken) {
        headers['apikey'] = apiToken;
        if (effectiveProvider !== 'evolution') {
          headers['Authorization'] = `Bearer ${apiToken}`;
        }
      }

      let targetNumber = normalizedPhone;
      if (effectiveProvider === 'evolution' && evolutionTarget && apiToken) {
        try {
          const checkResp = await fetch(
            `${evolutionTarget.baseUrl}/chat/whatsappNumbers/${encodeURIComponent(evolutionTarget.instanceName)}`,
            {
              method: 'POST',
              headers: {
                apikey: apiToken,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ numbers: [normalizedPhone] }),
              signal: AbortSignal.timeout(4500),
            },
          );
          if (checkResp.ok) {
            const checkList = (await checkResp.json()) as Array<{
              exists?: boolean;
              jid?: string;
              number?: string;
            }>;
            if (Array.isArray(checkList) && checkList.length > 0) {
              const verified = checkList[0];
              if (verified.exists === false) {
                res.status(200).json({
                  success: false,
                  deliveryStatus: 'failed',
                  provider: 'evolution',
                  errorDetail: 'O número informado não possui conta ativa no WhatsApp.',
                  waUrl,
                });
                return;
              }
              if (verified.jid) {
                targetNumber = verified.jid.split('@')[0] || targetNumber;
              }
            }
          }
        } catch {
          // Best-effort number verification fallback
        }
      }

      const payload =
        effectiveProvider === 'evolution'
          ? {
              number: targetNumber,
              text: messageBody,
            }
          : {
              number: targetNumber,
              phone: targetNumber,
              text: messageBody,
              message: messageBody,
              clientName: typeof body.clientName === 'string' ? body.clientName.slice(0, 120) : '',
              messageType: typeof body.messageType === 'string' ? body.messageType.slice(0, 40) : 'notification',
            };

      const hookResp = await fetch(destinationUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });

      if (!hookResp.ok) {
        const errText = await hookResp.text();
        res.status(200).json({
          success: false,
          deliveryStatus: 'failed',
          provider: effectiveProvider,
          errorDetail: `Provedor HTTP ${hookResp.status}: ${errText.slice(0, 200)}`,
          waUrl,
        });
        return;
      }

      const hookJson = (await hookResp.json().catch(() => ({}))) as {
        key?: { id?: string };
        error?: string;
        message?: string;
      };
      if (hookJson.error) {
        res.status(200).json({
          success: false,
          deliveryStatus: 'failed',
          provider: effectiveProvider,
          errorDetail: String(hookJson.error).slice(0, 200),
          waUrl,
        });
        return;
      }

      res.json({
        success: true,
        deliveryStatus: 'sent',
        provider: effectiveProvider,
        externalMessageId: hookJson.key?.id || null,
        waUrl,
      });
      return;
    }

    res.json({
      success: true,
      deliveryStatus: 'wa_link_ready',
      provider: 'wa_link',
      waUrl,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido ao enviar WhatsApp';
    res.status(200).json({
      success: false,
      deliveryStatus: 'failed',
      provider: requestedMode,
      errorDetail: msg.slice(0, 250),
      waUrl,
    });
  }
});

// Meta WhatsApp Cloud API Webhook verification
app.get('/api/whatsapp/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '';

  if (
    mode === 'subscribe' &&
    typeof token === 'string' &&
    expected.length > 0 &&
    token.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))
  ) {
    res.status(200).send(typeof challenge === 'string' ? challenge : '');
    return;
  }
  res.sendStatus(403);
});

app.post('/api/whatsapp/webhook', (req: Request, res: Response) => {
  // Acknowledge webhook delivery from Meta / compatible WhatsApp providers
  const payload = req.body as Record<string, unknown>;
  if (!payload || typeof payload !== 'object') {
    res.sendStatus(400);
    return;
  }
  res.status(200).json({ received: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint não encontrado.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          index: false,
          maxAge: '1d',
        }),
      );
      app.get('*', (_req: Request, res: Response) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Barbearia Uchoa server running on http://0.0.0.0:${port}`);
  });
}

startServer();
