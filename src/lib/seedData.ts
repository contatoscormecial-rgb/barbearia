import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  DEFAULT_INTEGRATION_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  DEFAULT_WEEK_SCHEDULE,
} from '../types/domain';
import { db, handleFirestoreError, OperationType } from './firebase';

const FELIPE_BARBER = {
  id: 'barber_felipe_uchoa',
  name: 'Felipe Uchoa',
  photoUrl: '/src/assets/images/barber_portrait_1_1797467832298.jpg',
  specialties: ['Corte Personalizado', 'Degradê / Fade', 'Barba Terapia'],
  commissionRate: 100,
  phone: '(11) 99999-0000',
};

const LEGACY_SAMPLE_BARBER_IDS = ['barber_rafael', 'barber_lucas', 'barber_henrique'];

export async function seedInitialBarbershopData(adminUid: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  // 1. Public & Integration Settings
  batch.set(doc(db, 'settings', 'public'), {
    ...DEFAULT_PUBLIC_SETTINGS,
    seeded: true,
    updatedAt: now,
  });

  batch.set(doc(db, 'settings', 'integrations'), {
    ...DEFAULT_INTEGRATION_SETTINGS,
    updatedAt: now,
  });

  // 2. Single Barber — Felipe Uchoa
  batch.set(doc(db, 'barbers', FELIPE_BARBER.id), {
    id: FELIPE_BARBER.id,
    name: FELIPE_BARBER.name,
    photoUrl: FELIPE_BARBER.photoUrl,
    specialties: FELIPE_BARBER.specialties,
    workingHours: DEFAULT_WEEK_SCHEDULE,
    daysOff: [],
    active: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'barbers', FELIPE_BARBER.id, 'private', 'info'), {
    barberId: FELIPE_BARBER.id,
    email: '',
    phone: FELIPE_BARBER.phone,
    commissionRate: FELIPE_BARBER.commissionRate,
    notes: 'Barbeiro titular e proprietário da Barbearia Uchoa',
    updatedAt: now,
  });

  // 3. Rooms, Chairs & Equipment
  const resources = [
    { id: 'res_cadeira_01', name: 'Cadeira 01 — Principal', type: 'chair', status: 'available', notes: 'Estação frontal com espelho iluminado' },
    { id: 'res_cadeira_02', name: 'Cadeira 02 — Lavatório', type: 'chair', status: 'available', notes: 'Acabamentos e hidratação' },
    { id: 'res_sala_vip', name: 'Sala VIP & Lavatório', type: 'room', status: 'available', notes: 'Atendimento privativo e hidratação' },
    { id: 'res_vapor_ozonio', name: 'Vaporizador de Ozônio', type: 'equipment', status: 'available', notes: 'Barba terapia e toalha quente' },
  ];

  for (const r of resources) {
    batch.set(doc(db, 'resources', r.id), {
      ...r,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 4. Core Services (todos habilitados para Felipe Uchoa)
  const services = [
    {
      id: 'srv_corte',
      name: 'Corte masculino personalizado',
      category: 'Cabelo',
      description: 'Corte sob medida na tesoura ou máquina com visagismo e acabamento na navalha.',
      price: 55,
      durationMinutes: 40,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: ['res_cadeira_01'],
    },
    {
      id: 'srv_degrade',
      name: 'Corte degradê / Fade',
      category: 'Cabelo',
      description: 'Degradê navalhado ou americano com transição limpa e finalização.',
      price: 60,
      durationMinutes: 45,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: ['res_cadeira_01'],
    },
    {
      id: 'srv_barba',
      name: 'Barba',
      category: 'Barba',
      description: 'Modelagem completa com toalha quente, vapor de ozônio e pós-barba.',
      price: 45,
      durationMinutes: 30,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: ['res_vapor_ozonio'],
    },
    {
      id: 'srv_corte_barba',
      name: 'Corte e barba',
      category: 'Combo',
      description: 'Combo completo de corte personalizado e barba terapia com relaxamento.',
      price: 90,
      durationMinutes: 60,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: ['res_vapor_ozonio'],
    },
    {
      id: 'srv_sobrancelha',
      name: 'Sobrancelha',
      category: 'Acabamento',
      description: 'Design e alinhamento masculino na navalha ou pinça.',
      price: 20,
      durationMinutes: 15,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: [],
    },
    {
      id: 'srv_pigmentacao',
      name: 'Pigmentação',
      category: 'Estética',
      description: 'Realce natural de contorno capilar ou barba.',
      price: 40,
      durationMinutes: 30,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: ['res_cadeira_02'],
    },
    {
      id: 'srv_hidratacao',
      name: 'Hidratação capilar',
      category: 'Tratamento',
      description: 'Hidratação profunda com lavagem relaxante na Sala VIP.',
      price: 50,
      durationMinutes: 30,
      barberIds: [FELIPE_BARBER.id],
      resourceIds: ['res_sala_vip'],
    },
  ];

  for (const s of services) {
    batch.set(doc(db, 'services', s.id), {
      ...s,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `seed/${adminUid}`);
  }
}

export async function applyBarbeariaUchoaPreset(
  existingBarberIds: string[],
  existingServiceIds: string[],
): Promise<void> {
  const felipeRef = doc(db, 'barbers', FELIPE_BARBER.id);
  const felipePrivateRef = doc(db, 'barbers', FELIPE_BARBER.id, 'private', 'info');
  const integrationsRef = doc(db, 'settings', 'integrations');

  const [felipeSnap, felipePrivateSnap, integrationsSnap] = await Promise.all([
    getDoc(felipeRef),
    getDoc(felipePrivateRef),
    getDoc(integrationsRef),
  ]);

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(
    doc(db, 'settings', 'public'),
    {
      ...DEFAULT_PUBLIC_SETTINGS,
      seeded: true,
      updatedAt: now,
    },
    { merge: true },
  );

  if (integrationsSnap.exists()) {
    batch.update(integrationsRef, {
      providerMode: 'evolution',
      updatedAt: now,
    });
  } else {
    batch.set(integrationsRef, {
      ...DEFAULT_INTEGRATION_SETTINGS,
      updatedAt: now,
    });
  }

  if (felipeSnap.exists()) {
    batch.update(felipeRef, {
      name: FELIPE_BARBER.name,
      specialties: FELIPE_BARBER.specialties,
      workingHours: DEFAULT_WEEK_SCHEDULE,
      active: true,
      updatedAt: now,
    });
  } else {
    batch.set(felipeRef, {
      id: FELIPE_BARBER.id,
      name: FELIPE_BARBER.name,
      photoUrl: FELIPE_BARBER.photoUrl,
      specialties: FELIPE_BARBER.specialties,
      workingHours: DEFAULT_WEEK_SCHEDULE,
      daysOff: [],
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (felipePrivateSnap.exists()) {
    batch.update(felipePrivateRef, {
      notes: 'Barbeiro titular e proprietário da Barbearia Uchoa',
      updatedAt: now,
    });
  } else {
    batch.set(felipePrivateRef, {
      barberId: FELIPE_BARBER.id,
      email: '',
      phone: FELIPE_BARBER.phone,
      commissionRate: FELIPE_BARBER.commissionRate,
      notes: 'Barbeiro titular e proprietário da Barbearia Uchoa',
      updatedAt: now,
    });
  }

  for (const barberId of existingBarberIds) {
    if (barberId === FELIPE_BARBER.id) continue;
    if (LEGACY_SAMPLE_BARBER_IDS.includes(barberId)) {
      batch.delete(doc(db, 'barbers', barberId, 'private', 'info'));
      batch.delete(doc(db, 'barbers', barberId));
    } else {
      batch.update(doc(db, 'barbers', barberId), {
        active: false,
        workingHours: DEFAULT_WEEK_SCHEDULE,
        updatedAt: now,
      });
    }
  }

  for (const serviceId of existingServiceIds) {
    batch.update(doc(db, 'services', serviceId), {
      barberIds: [FELIPE_BARBER.id],
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/public');
  }
}

