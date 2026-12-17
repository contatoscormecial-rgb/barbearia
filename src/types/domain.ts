export type UserRole = 'admin' | 'barber';

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DaySchedule {
  enabled: boolean;
  start: string; // HH:mm
  end: string;   // HH:mm
  breakStart?: string;
  breakEnd?: string;
}

export type WeekSchedule = Record<DayKey, DaySchedule>;

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type PaymentMethod = 'none' | 'cash' | 'pix' | 'card';
export type TransactionPaymentMethod = 'cash' | 'pix' | 'card';
export type ResourceType = 'room' | 'chair' | 'equipment';
export type ResourceStatus = 'available' | 'maintenance';
export type WhatsappProviderMode = 'meta_cloud' | 'evolution' | 'custom_webhook' | 'wa_link';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
  barberId?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicSettings {
  shopName: string;
  logoUrl?: string;
  address: string;
  phone: string;
  whatsappNumber?: string;
  instagram?: string;
  cancellationPolicy: string;
  minCancelHours: number;
  slotIntervalMinutes: number;
  lgpdNotice?: string;
  openingHours: WeekSchedule;
  seeded?: boolean;
  updatedAt?: unknown;
}

export interface IntegrationSettings {
  autoConfirmEnabled: boolean;
  reminderEnabled: boolean;
  reminderHoursBefore: number;
  notifyChangesEnabled: boolean;
  providerMode: WhatsappProviderMode;
  evolutionInstance?: string;
  confirmationTemplate: string;
  reminderTemplate: string;
  rescheduleTemplate: string;
  cancellationTemplate: string;
  updatedAt?: unknown;
}

export interface Barber {
  id: string;
  name: string;
  photoUrl?: string;
  specialties: string[];
  workingHours: WeekSchedule;
  daysOff: string[]; // YYYY-MM-DD
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BarberPrivate {
  barberId: string;
  email?: string;
  phone?: string;
  commissionRate: number;
  notes?: string;
  updatedAt?: unknown;
}

export interface Service {
  id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  durationMinutes: number;
  barberIds: string[];
  resourceIds: string[];
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  status: ResourceStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Client {
  id: string;
  fullName: string;
  phone?: string;
  whatsapp: string;
  favoriteServices?: string[];
  lastVisit?: string;
  totalVisits?: number;
  noShowCount?: number;
  preferences?: string;
  lgpdConsent: boolean;
  lgpdConsentAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicSlot {
  id: string;
  appointmentId: string;
  tokenId?: string;
  barberId: string;
  resourceIds: string[];
  date: string;      // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  status: AppointmentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Appointment {
  id: string;
  slotId: string;
  tokenId?: string;
  clientId: string;
  clientName: string;
  clientWhatsapp: string;
  barberId: string;
  barberName: string;
  serviceId: string;
  serviceName: string;
  servicePrice: number;
  durationMinutes: number;
  resourceIds: string[];
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  paymentStatus: 'unpaid' | 'paid';
  paymentMethod?: PaymentMethod;
  whatsappStatus?: string;
  reminderSent?: boolean;
  notes?: string;
  source: 'internal' | 'public_link';
  lgpdConsent: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppointmentToken {
  id: string;
  appointmentId: string;
  slotId: string;
  barberName: string;
  serviceName: string;
  date: string;
  startTime: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
  paymentMethod: TransactionPaymentMethod;
  date: string;
  appointmentId?: string;
  barberId?: string;
  barberName?: string;
  commissionAmount?: number;
  commissionPaid?: boolean;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CashClosing {
  id: string;
  date: string;
  totalIncome: number;
  totalExpenses: number;
  totalCommissions: number;
  netBalance: number;
  cashTotal: number;
  pixTotal: number;
  cardTotal: number;
  notes?: string;
  closedBy: string;
  createdAt?: unknown;
}

export interface WhatsappLog {
  id: string;
  appointmentId?: string;
  clientName: string;
  recipientPhone: string;
  messageType: 'confirmation' | 'reminder' | 'reschedule' | 'cancellation' | 'manual';
  messageBody: string;
  deliveryStatus: 'sent' | 'queued' | 'wa_link_ready' | 'failed' | 'confirmed_by_client' | 'cancelled_by_client';
  provider: string;
  errorDetail?: string;
  createdAt?: unknown;
}

export const FIELD_LIMITS = {
  NAME_MAX: 100,
  CLIENT_NAME_MAX: 120,
  NOTES_MAX: 500,
  PREFERENCES_MAX: 1000,
  POLICY_MAX: 1000,
  TEMPLATE_MAX: 1500,
  PHONE_MAX: 30,
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  in_progress: 'Em atendimento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  no_show: 'Não compareceu',
};

export const PAYMENT_METHOD_LABELS: Record<TransactionPaymentMethod, string> = {
  pix: 'Pix',
  card: 'Cartão',
  cash: 'Dinheiro',
};

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  room: 'Sala',
  chair: 'Cadeira',
  equipment: 'Equipamento',
};

export const DAY_LABELS: Record<DayKey, string> = {
  mon: 'Segunda-feira',
  tue: 'Terça-feira',
  wed: 'Quarta-feira',
  thu: 'Quinta-feira',
  fri: 'Sexta-feira',
  sat: 'Sábado',
  sun: 'Domingo',
};

export const DEFAULT_WEEK_SCHEDULE: WeekSchedule = {
  mon: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '13:00' },
  tue: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '13:00' },
  wed: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '13:00' },
  thu: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '13:00' },
  fri: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '13:00' },
  sat: { enabled: false, start: '08:00', end: '12:00' },
  sun: { enabled: false, start: '08:00', end: '12:00' },
};

export const DEFAULT_PUBLIC_SETTINGS: Omit<PublicSettings, 'updatedAt'> = {
  shopName: 'Barbearia Uchoa',
  logoUrl: '/src/assets/images/barbershop_logo_mark_1797467832132.jpg',
  address: 'Rua Principal, 100 — Centro (Seg a Sex, 08h às 18h)',
  phone: '(11) 99999-0000',
  whatsappNumber: '5511999990000',
  instagram: '@barbeariauchoa',
  cancellationPolicy: 'Cancelamentos e reagendamentos gratuitos até 2 horas antes do horário marcado.',
  minCancelHours: 2,
  slotIntervalMinutes: 30,
  lgpdNotice: 'Seus dados (nome e WhatsApp) são utilizados exclusivamente para gestão de agendamentos, confirmações e histórico de atendimento, em conformidade com a LGPD.',
  openingHours: DEFAULT_WEEK_SCHEDULE,
  seeded: false,
};

export const DEFAULT_INTEGRATION_SETTINGS: Omit<IntegrationSettings, 'updatedAt'> = {
  autoConfirmEnabled: true,
  reminderEnabled: true,
  reminderHoursBefore: 2,
  notifyChangesEnabled: true,
  providerMode: 'evolution',
  evolutionInstance: '',
  confirmationTemplate:
    'Olá, {cliente}! Seu agendamento na *{barbearia}* foi recebido.\n\nServiço: {servico}\nBarbeiro: {barbeiro}\nData: {data} às {horario}\n\nConfirme ou cancele pelo link:\n{link_confirmacao}',
  reminderTemplate:
    'Lembrete *{barbearia}*: Olá {cliente}, seu horário com {barbeiro} ({servico}) é hoje ({data}) às {horario}. Caso precise ajustar, acesse:\n{link_confirmacao}',
  rescheduleTemplate:
    'Atualização de horário na *{barbearia}*: Olá {cliente}, seu atendimento ({servico}) com {barbeiro} foi reagendado para {data} às {horario}.\n\nDetalhes:\n{link_confirmacao}',
  cancellationTemplate:
    'Olá, {cliente}. Seu agendamento de {servico} com {barbeiro} em {data} às {horario} na *{barbearia}* foi cancelado. Quando quiser remarcar, acesse nosso link público!',
};
