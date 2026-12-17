import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createSafeId,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  addMinutesToTime,
  buildDeterministicSlotId,
  checkSlotConflict,
  getTodayDateStr,
  timeToMinutes,
} from '../lib/scheduling';
import {
  buildConfirmationUrl,
  dispatchWhatsappNotification,
  interpolateWhatsappTemplate,
} from '../lib/whatsapp';
import {
  type Appointment,
  type AppointmentStatus,
  type Barber,
  type BarberPrivate,
  type CashClosing,
  type Client,
  DEFAULT_INTEGRATION_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  type IntegrationSettings,
  type PublicSettings,
  type PublicSlot,
  type Resource,
  type Service,
  type Transaction,
  type TransactionPaymentMethod,
  type WhatsappLog,
} from '../types/domain';
import { useAuth } from './AuthContext';

export interface CreateBookingInput {
  clientId?: string;
  clientName: string;
  clientWhatsapp: string;
  barberId: string;
  serviceId: string;
  date: string;
  startTime: string;
  notes?: string;
  source: 'internal' | 'public_link';
  lgpdConsent: boolean;
}

export interface CreateBookingResult {
  appointmentId: string;
  tokenId: string;
  confirmUrl: string;
  waUrl: string;
  whatsappStatus: string;
  whatsappError?: string;
}

interface ShopDataContextValue {
  loadingPublic: boolean;
  loadingStaff: boolean;
  publicSettings: PublicSettings;
  integrationSettings: IntegrationSettings;
  barbers: Barber[];
  barberPrivateMap: Record<string, BarberPrivate>;
  services: Service[];
  resources: Resource[];
  publicSlots: PublicSlot[];
  appointments: Appointment[];
  clients: Client[];
  transactions: Transaction[];
  cashClosings: CashClosing[];
  whatsappLogs: WhatsappLog[];
  refreshBarberPrivate: () => Promise<void>;
  createBooking: (input: CreateBookingInput) => Promise<CreateBookingResult>;
  updateAppointmentStatus: (
    appt: Appointment,
    newStatus: AppointmentStatus,
  ) => Promise<{ waUrl?: string; whatsappStatus?: string; errorDetail?: string }>;
  rescheduleAppointment: (
    appt: Appointment,
    newDate: string,
    newStartTime: string,
    newBarberId?: string,
  ) => Promise<{ waUrl?: string; whatsappStatus?: string; errorDetail?: string }>;
  completeAndPayAppointment: (
    appt: Appointment,
    method: TransactionPaymentMethod,
    customAmount?: number,
  ) => Promise<void>;
  sendAppointmentReminder: (appt: Appointment) => Promise<{ waUrl: string; deliveryStatus: string }>;
}

const ShopDataContext = createContext<ShopDataContextValue | null>(null);

export function ShopDataProvider({ children }: { children: React.ReactNode }) {
  const { authReady, isStaff, isAdmin, profile } = useAuth();

  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadingStaff, setLoadingStaff] = useState(false);

  const [publicSettings, setPublicSettings] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [integrationSettings, setIntegrationSettings] = useState<IntegrationSettings>(
    DEFAULT_INTEGRATION_SETTINGS,
  );
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [barberPrivateMap, setBarberPrivateMap] = useState<Record<string, BarberPrivate>>({});
  const [services, setServices] = useState<Service[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [publicSlots, setPublicSlots] = useState<PublicSlot[]>([]);

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [cashClosings, setCashClosings] = useState<CashClosing[]>([]);
  const [whatsappLogs, setWhatsappLogs] = useState<WhatsappLog[]>([]);

  // Public Subscriptions (non-PII)
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'public'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as PublicSettings;
            const normalizedShopName =
              !data.shopName || data.shopName === 'Simples Barbearia Club'
                ? 'Barbearia Uchoa'
                : data.shopName;
            const normalizedInstagram =
              data.instagram === '@simplesbarbearia' ? '@barbeariauchoa' : data.instagram;
            setPublicSettings({
              ...data,
              shopName: normalizedShopName,
              instagram: normalizedInstagram,
            });
          }
          setLoadingPublic(false);
        },
        (err) => {
          setLoadingPublic(false);
          handleFirestoreError(err, OperationType.GET, 'settings/public');
        },
      ),
    );

    const barbersQuery = isStaff
      ? query(collection(db, 'barbers'), limit(60))
      : query(collection(db, 'barbers'), where('active', '==', true), limit(60));

    unsubs.push(
      onSnapshot(
        barbersQuery,
        (snap) => {
          setBarbers(snap.docs.map((d) => d.data() as Barber));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'barbers'),
      ),
    );

    const servicesQuery = isStaff
      ? query(collection(db, 'services'), limit(100))
      : query(collection(db, 'services'), where('active', '==', true), limit(100));

    unsubs.push(
      onSnapshot(
        servicesQuery,
        (snap) => {
          setServices(snap.docs.map((d) => d.data() as Service));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'services'),
      ),
    );

    const resourcesQuery = isStaff
      ? query(collection(db, 'resources'), limit(100))
      : query(
          collection(db, 'resources'),
          where('status', 'in', ['available', 'maintenance']),
          limit(100),
        );

    unsubs.push(
      onSnapshot(
        resourcesQuery,
        (snap) => {
          setResources(snap.docs.map((d) => d.data() as Resource));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'resources'),
      ),
    );

    const publicSlotsQuery = query(
      collection(db, 'publicSlots'),
      where('date', '>=', '2000-01-01'),
      orderBy('date', 'desc'),
      limit(300),
    );

    unsubs.push(
      onSnapshot(
        publicSlotsQuery,
        (snap) => {
          setPublicSlots(snap.docs.map((d) => d.data() as PublicSlot));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'publicSlots'),
      ),
    );

    return () => unsubs.forEach((u) => u());
  }, [isStaff]);

  // Staff-only Subscriptions (gated by authReady && isStaff)
  useEffect(() => {
    if (!authReady || !isStaff) {
      setAppointments([]);
      setClients([]);
      setTransactions([]);
      setCashClosings([]);
      setWhatsappLogs([]);
      setBarberPrivateMap({});
      return;
    }

    setLoadingStaff(true);
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'integrations'),
        (snap) => {
          if (snap.exists()) {
            setIntegrationSettings({
              ...(snap.data() as IntegrationSettings),
              providerMode: 'evolution',
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/integrations'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'appointments'),
          where('date', '>=', '2000-01-01'),
          orderBy('date', 'desc'),
          limit(300),
        ),
        (snap) => {
          setAppointments(snap.docs.map((d) => d.data() as Appointment));
          setLoadingStaff(false);
        },
        (err) => {
          setLoadingStaff(false);
          handleFirestoreError(err, OperationType.LIST, 'appointments');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'clients'), where('lgpdConsent', '==', true), limit(300)),
        (snap) => {
          setClients(snap.docs.map((d) => d.data() as Client));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'clients'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'transactions'),
          where('date', '>=', '2000-01-01'),
          orderBy('date', 'desc'),
          limit(300),
        ),
        (snap) => {
          setTransactions(snap.docs.map((d) => d.data() as Transaction));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'cashClosings'),
          where('date', '>=', '2000-01-01'),
          orderBy('date', 'desc'),
          limit(100),
        ),
        (snap) => {
          setCashClosings(snap.docs.map((d) => d.data() as CashClosing));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'cashClosings'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'whatsappLogs'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => {
          setWhatsappLogs(snap.docs.map((d) => d.data() as WhatsappLog));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'whatsappLogs'),
      ),
    );

    return () => unsubs.forEach((u) => u());
  }, [authReady, isStaff]);

  const refreshBarberPrivate = useCallback(async () => {
    if (!authReady || !isStaff || barbers.length === 0) return;
    const targets = isAdmin
      ? barbers
      : barbers.filter((b) => b.id === profile?.barberId);
    const nextMap: Record<string, BarberPrivate> = {};
    for (const b of targets) {
      try {
        const snap = await getDoc(doc(db, 'barbers', b.id, 'private', 'info'));
        if (snap.exists()) {
          nextMap[b.id] = snap.data() as BarberPrivate;
        }
      } catch {
        // Ignore individual private fetch if barber is unassigned
      }
    }
    setBarberPrivateMap(nextMap);
  }, [authReady, isStaff, isAdmin, profile?.barberId, barbers]);

  useEffect(() => {
    refreshBarberPrivate();
  }, [refreshBarberPrivate]);

  const createBooking = async (input: CreateBookingInput): Promise<CreateBookingResult> => {
    const barber = barbers.find((b) => b.id === input.barberId);
    const service = services.find((s) => s.id === input.serviceId);
    if (!barber || !service) {
      throw new Error('Barbeiro ou serviço selecionado não encontrado.');
    }
    if (!input.lgpdConsent) {
      throw new Error('É necessário aceitar o termo de uso de dados (LGPD) para agendar.');
    }

    const conflict = checkSlotConflict({
      date: input.date,
      startTime: input.startTime,
      durationMinutes: service.durationMinutes,
      barberId: barber.id,
      resourceIds: service.resourceIds || [],
      occupiedSlots: publicSlots,
      resources,
    });
    if (conflict) {
      throw new Error(conflict);
    }

    const appointmentId = createSafeId('apt');
    const tokenId = createSafeId('tok');
    const slotId = buildDeterministicSlotId(barber.id, input.date, input.startTime);
    const endTime = addMinutesToTime(input.startTime, service.durationMinutes);
    const now = serverTimestamp();

    const slotRef = doc(db, 'publicSlots', slotId);
    const existingSlotSnap = await getDoc(slotRef);
    const existingCancelledSlot =
      existingSlotSnap.exists() &&
      (existingSlotSnap.data() as PublicSlot).status === 'cancelled';

    const clientId = input.clientId || createSafeId('cli');
    const cleanName = input.clientName.trim().slice(0, 120);
    const cleanWhatsapp = input.clientWhatsapp.trim().slice(0, 30);

    const batch = writeBatch(db);

    if (!input.clientId) {
      batch.set(doc(db, 'clients', clientId), {
        id: clientId,
        fullName: cleanName,
        phone: cleanWhatsapp,
        whatsapp: cleanWhatsapp,
        favoriteServices: [service.name],
        lastVisit: '',
        totalVisits: 0,
        noShowCount: 0,
        preferences: '',
        lgpdConsent: true,
        lgpdConsentAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (existingCancelledSlot) {
      batch.update(slotRef, {
        appointmentId,
        tokenId,
        resourceIds: service.resourceIds || [],
        endTime,
        status: 'pending',
        updatedAt: now,
      });
    } else {
      batch.set(slotRef, {
        id: slotId,
        appointmentId,
        tokenId,
        barberId: barber.id,
        resourceIds: service.resourceIds || [],
        date: input.date,
        startTime: input.startTime,
        endTime,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'appointmentTokens', tokenId), {
      id: tokenId,
      appointmentId,
      slotId,
      barberName: barber.name.slice(0, 100),
      serviceName: service.name.slice(0, 100),
      date: input.date,
      startTime: input.startTime,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'appointments', appointmentId), {
      id: appointmentId,
      slotId,
      tokenId,
      clientId,
      clientName: cleanName,
      clientWhatsapp: cleanWhatsapp,
      barberId: barber.id,
      barberName: barber.name.slice(0, 100),
      serviceId: service.id,
      serviceName: service.name.slice(0, 100),
      servicePrice: service.price,
      durationMinutes: service.durationMinutes,
      resourceIds: service.resourceIds || [],
      date: input.date,
      startTime: input.startTime,
      endTime,
      status: 'pending',
      paymentStatus: 'unpaid',
      paymentMethod: 'none',
      whatsappStatus: 'queued',
      reminderSent: false,
      notes: (input.notes || '').trim().slice(0, 500),
      source: input.source,
      lgpdConsent: true,
      createdAt: now,
      updatedAt: now,
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `appointments/${appointmentId}`);
    }

    const confirmUrl = buildConfirmationUrl(tokenId);
    const messageBody = interpolateWhatsappTemplate(
      integrationSettings.confirmationTemplate,
      {
        cliente: cleanName,
        barbeiro: barber.name,
        servico: service.name,
        data: input.date,
        horario: input.startTime,
        barbearia: publicSettings.shopName,
        linkConfirmacao: confirmUrl,
      },
    );

    const waRes = await dispatchWhatsappNotification({
      appointmentId,
      tokenId,
      clientName: cleanName,
      recipientPhone: cleanWhatsapp,
      messageType: 'confirmation',
      messageBody,
      providerMode: integrationSettings.providerMode,
      instanceName: integrationSettings.evolutionInstance,
    });

    if (isStaff) {
      try {
        await updateDoc(doc(db, 'appointments', appointmentId), {
          whatsappStatus: waRes.deliveryStatus,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-critical status sync
      }
    }

    return {
      appointmentId,
      tokenId,
      confirmUrl,
      waUrl: waRes.waUrl,
      whatsappStatus: waRes.deliveryStatus,
      whatsappError: waRes.errorDetail,
    };
  };

  const updateAppointmentStatus = async (
    appt: Appointment,
    newStatus: AppointmentStatus,
  ): Promise<{ waUrl?: string; whatsappStatus?: string; errorDetail?: string }> => {
    const now = serverTimestamp();
    const batch = writeBatch(db);

    batch.update(doc(db, 'appointments', appt.id), {
      status: newStatus,
      updatedAt: now,
    });

    batch.update(doc(db, 'publicSlots', appt.slotId), {
      status: newStatus,
      updatedAt: now,
    });

    if (appt.tokenId) {
      const tokenStatus =
        newStatus === 'in_progress' ? 'confirmed' : newStatus;
      batch.update(doc(db, 'appointmentTokens', appt.tokenId), {
        status: tokenStatus,
        updatedAt: now,
      });
    }

    const client = clients.find((c) => c.id === appt.clientId);
    if (client) {
      if (newStatus === 'no_show') {
        batch.update(doc(db, 'clients', client.id), {
          noShowCount: (client.noShowCount || 0) + 1,
          updatedAt: now,
        });
      } else if (newStatus === 'completed') {
        const favs = Array.from(
          new Set([...(client.favoriteServices || []), appt.serviceName]),
        ).slice(0, 10);
        batch.update(doc(db, 'clients', client.id), {
          totalVisits: (client.totalVisits || 0) + 1,
          lastVisit: appt.date,
          favoriteServices: favs,
          updatedAt: now,
        });
      }
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${appt.id}`);
    }

    if (newStatus === 'cancelled' && integrationSettings.notifyChangesEnabled) {
      const msg = interpolateWhatsappTemplate(
        integrationSettings.cancellationTemplate,
        {
          cliente: appt.clientName,
          barbeiro: appt.barberName,
          servico: appt.serviceName,
          data: appt.date,
          horario: appt.startTime,
          barbearia: publicSettings.shopName,
        },
      );
      const wa = await dispatchWhatsappNotification({
        appointmentId: appt.id,
        clientName: appt.clientName,
        recipientPhone: appt.clientWhatsapp,
        messageType: 'cancellation',
        messageBody: msg,
        providerMode: integrationSettings.providerMode,
        instanceName: integrationSettings.evolutionInstance,
      });
      return {
        waUrl: wa.waUrl,
        whatsappStatus: wa.deliveryStatus,
        errorDetail: wa.errorDetail,
      };
    }

    return {};
  };

  const rescheduleAppointment = async (
    appt: Appointment,
    newDate: string,
    newStartTime: string,
    newBarberId?: string,
  ): Promise<{ waUrl?: string; whatsappStatus?: string; errorDetail?: string }> => {
    const targetBarber = barbers.find((b) => b.id === (newBarberId || appt.barberId));
    if (!targetBarber) throw new Error('Barbeiro não encontrado.');

    const conflict = checkSlotConflict({
      date: newDate,
      startTime: newStartTime,
      durationMinutes: appt.durationMinutes,
      barberId: targetBarber.id,
      resourceIds: appt.resourceIds || [],
      occupiedSlots: publicSlots,
      resources,
      excludeAppointmentId: appt.id,
    });
    if (conflict) throw new Error(conflict);

    const newEndTime = addMinutesToTime(newStartTime, appt.durationMinutes);
    const newSlotId = buildDeterministicSlotId(targetBarber.id, newDate, newStartTime);
    const now = serverTimestamp();
    const batch = writeBatch(db);

    if (newSlotId !== appt.slotId) {
      batch.update(doc(db, 'publicSlots', appt.slotId), {
        status: 'cancelled',
        updatedAt: now,
      });

      const existingTarget = publicSlots.find((s) => s.id === newSlotId);
      if (existingTarget) {
        batch.update(doc(db, 'publicSlots', newSlotId), {
          appointmentId: appt.id,
          tokenId: appt.tokenId || '',
          resourceIds: appt.resourceIds || [],
          endTime: newEndTime,
          status: 'confirmed',
          updatedAt: now,
        });
      } else {
        batch.set(doc(db, 'publicSlots', newSlotId), {
          id: newSlotId,
          appointmentId: appt.id,
          tokenId: appt.tokenId || '',
          barberId: targetBarber.id,
          resourceIds: appt.resourceIds || [],
          date: newDate,
          startTime: newStartTime,
          endTime: newEndTime,
          status: 'confirmed',
          createdAt: now,
          updatedAt: now,
        });
      }
    } else {
      batch.update(doc(db, 'publicSlots', appt.slotId), {
        endTime: newEndTime,
        status: 'confirmed',
        updatedAt: now,
      });
    }

    batch.update(doc(db, 'appointments', appt.id), {
      slotId: newSlotId,
      barberId: targetBarber.id,
      barberName: targetBarber.name.slice(0, 100),
      date: newDate,
      startTime: newStartTime,
      endTime: newEndTime,
      status: 'confirmed',
      updatedAt: now,
    });

    if (appt.tokenId) {
      batch.update(doc(db, 'appointmentTokens', appt.tokenId), {
        date: newDate,
        startTime: newStartTime,
        barberName: targetBarber.name.slice(0, 100),
        status: 'confirmed',
        updatedAt: now,
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${appt.id}`);
    }

    if (integrationSettings.notifyChangesEnabled) {
      const confirmUrl = appt.tokenId ? buildConfirmationUrl(appt.tokenId) : '';
      const msg = interpolateWhatsappTemplate(
        integrationSettings.rescheduleTemplate,
        {
          cliente: appt.clientName,
          barbeiro: targetBarber.name,
          servico: appt.serviceName,
          data: newDate,
          horario: newStartTime,
          barbearia: publicSettings.shopName,
          linkConfirmacao: confirmUrl,
        },
      );
      const wa = await dispatchWhatsappNotification({
        appointmentId: appt.id,
        clientName: appt.clientName,
        recipientPhone: appt.clientWhatsapp,
        messageType: 'reschedule',
        messageBody: msg,
        providerMode: integrationSettings.providerMode,
        instanceName: integrationSettings.evolutionInstance,
      });
      return {
        waUrl: wa.waUrl,
        whatsappStatus: wa.deliveryStatus,
        errorDetail: wa.errorDetail,
      };
    }

    return {};
  };

  const completeAndPayAppointment = async (
    appt: Appointment,
    method: TransactionPaymentMethod,
    customAmount?: number,
  ): Promise<void> => {
    const amount = typeof customAmount === 'number' && customAmount >= 0 ? customAmount : appt.servicePrice;
    const rate = barberPrivateMap[appt.barberId]?.commissionRate ?? 40;
    const commissionAmount = Number(((amount * rate) / 100).toFixed(2));
    const txId = createSafeId('tx');
    const now = serverTimestamp();

    const batch = writeBatch(db);

    batch.update(doc(db, 'appointments', appt.id), {
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: method,
      updatedAt: now,
    });

    batch.update(doc(db, 'publicSlots', appt.slotId), {
      status: 'completed',
      updatedAt: now,
    });

    if (appt.tokenId) {
      batch.update(doc(db, 'appointmentTokens', appt.tokenId), {
        status: 'completed',
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'transactions', txId), {
      id: txId,
      type: 'income',
      category: 'Atendimento',
      description: `${appt.serviceName} — ${appt.clientName}`,
      amount,
      paymentMethod: method,
      date: appt.date,
      appointmentId: appt.id,
      barberId: appt.barberId,
      barberName: appt.barberName,
      commissionAmount,
      commissionPaid: false,
      createdBy: profile?.uid || '',
      createdAt: now,
      updatedAt: now,
    });

    const client = clients.find((c) => c.id === appt.clientId);
    if (client && appt.status !== 'completed') {
      const favs = Array.from(
        new Set([...(client.favoriteServices || []), appt.serviceName]),
      ).slice(0, 10);
      batch.update(doc(db, 'clients', client.id), {
        totalVisits: (client.totalVisits || 0) + 1,
        lastVisit: appt.date,
        favoriteServices: favs,
        updatedAt: now,
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `transactions/${txId}`);
    }
  };

  const sendAppointmentReminder = useCallback(
    async (appt: Appointment) => {
      const confirmUrl = appt.tokenId ? buildConfirmationUrl(appt.tokenId) : '';
      const msg = interpolateWhatsappTemplate(integrationSettings.reminderTemplate, {
        cliente: appt.clientName,
        barbeiro: appt.barberName,
        servico: appt.serviceName,
        data: appt.date,
        horario: appt.startTime,
        barbearia: publicSettings.shopName,
        linkConfirmacao: confirmUrl,
      });

      const wa = await dispatchWhatsappNotification({
        appointmentId: appt.id,
        clientName: appt.clientName,
        recipientPhone: appt.clientWhatsapp,
        messageType: 'reminder',
        messageBody: msg,
        providerMode: integrationSettings.providerMode,
        instanceName: integrationSettings.evolutionInstance,
      });

      try {
        await updateDoc(doc(db, 'appointments', appt.id), {
          reminderSent: true,
          whatsappStatus: wa.deliveryStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `appointments/${appt.id}`);
      }

      return { waUrl: wa.waUrl, deliveryStatus: wa.deliveryStatus };
    },
    [integrationSettings, publicSettings.shopName],
  );

  // Automatic Reminder Scheduler (runs while staff panel is open when server API is configured)
  const autoReminderInFlight = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authReady || !isStaff || !integrationSettings.reminderEnabled) return;

    let cancelled = false;

    const runReminderCheck = async () => {
      try {
        const statusResp = await fetch('/api/whatsapp/status');
        if (!statusResp.ok || cancelled) return;
        const statusJson = (await statusResp.json()) as { configured?: boolean };
        if (!statusJson.configured || cancelled) return;

        const today = getTodayDateStr();
        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        const leadMinutes = Math.max(15, (integrationSettings.reminderHoursBefore || 2) * 60);

        for (const appt of appointments) {
          if (cancelled) break;
          if (appt.date !== today) continue;
          if (appt.reminderSent) continue;
          if (appt.status !== 'pending' && appt.status !== 'confirmed') continue;
          if (autoReminderInFlight.current.has(appt.id)) continue;

          const startMinutes = timeToMinutes(appt.startTime);
          const diff = startMinutes - nowMinutes;
          if (diff <= leadMinutes && diff >= -15) {
            autoReminderInFlight.current.add(appt.id);
            await sendAppointmentReminder(appt);
          }
        }
      } catch {
        // Ignore transient network error during background check
      }
    };

    runReminderCheck();
    const interval = setInterval(runReminderCheck, 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    authReady,
    isStaff,
    appointments,
    integrationSettings.reminderEnabled,
    integrationSettings.reminderHoursBefore,
    integrationSettings.providerMode,
    sendAppointmentReminder,
  ]);

  return (
    <ShopDataContext.Provider
      value={{
        loadingPublic,
        loadingStaff,
        publicSettings,
        integrationSettings,
        barbers,
        barberPrivateMap,
        services,
        resources,
        publicSlots,
        appointments,
        clients,
        transactions,
        cashClosings,
        whatsappLogs,
        refreshBarberPrivate,
        createBooking,
        updateAppointmentStatus,
        rescheduleAppointment,
        completeAndPayAppointment,
        sendAppointmentReminder,
      }}
    >
      {children}
    </ShopDataContext.Provider>
  );
}

export function useShopData(): ShopDataContextValue {
  const ctx = useContext(ShopDataContext);
  if (!ctx) throw new Error('useShopData deve ser utilizado dentro de ShopDataProvider');
  return ctx;
}
