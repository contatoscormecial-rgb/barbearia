import type {
  Barber,
  DayKey,
  PublicSettings,
  PublicSlot,
  Resource,
  Service,
} from '../types/domain';

const DAY_INDEX_MAP: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function getDayOfWeekKey(dateStr: string): DayKey {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return DAY_INDEX_MAP[dt.getDay()];
}

export function timeToMinutes(time: string): number {
  const [hh, mm] = time.split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function addMinutesToTime(time: string, minutes: number): string {
  return minutesToTime(timeToMinutes(time) + minutes);
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getWeekDates(anchorDate: string): string[] {
  const [y, m, d] = anchorDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(y, (m || 1) - 1, (d || 1) + mondayOffset);
  const res: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    res.push(
      `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`,
    );
  }
  return res;
}

export function getMonthGridDates(year: number, monthIndex0: number): { date: string; inMonth: boolean }[] {
  const firstDay = new Date(year, monthIndex0, 1);
  const startDayOfWeek = firstDay.getDay(); // 0 = Sun
  const offset = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1; // start Monday
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(year, monthIndex0, 1 - offset + i);
    const str = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    cells.push({
      date: str,
      inMonth: cur.getMonth() === monthIndex0,
    });
  }
  return cells;
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value || 0);
}

export function formatDateBR(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatShortWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
}

export function buildDeterministicSlotId(barberId: string, date: string, startTime: string): string {
  return `slot_${barberId}_${date.replace(/-/g, '')}_${startTime.replace(':', '')}`;
}

export function rangesOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && endA > startB;
}

export interface SlotAvailabilityResult {
  time: string;
  endTime: string;
  available: boolean;
  reason?: string;
}

export function computeAvailableSlots(params: {
  date: string;
  barber: Barber;
  service: Service;
  settings: PublicSettings;
  occupiedSlots: PublicSlot[];
  resources: Resource[];
  excludeAppointmentId?: string;
}): SlotAvailabilityResult[] {
  const { date, barber, service, settings, occupiedSlots, resources, excludeAppointmentId } = params;

  if (!barber.active || !service.active) return [];
  if (barber.daysOff.includes(date)) return [];

  const dayKey = getDayOfWeekKey(date);
  const shopDay = settings.openingHours?.[dayKey];
  const barberDay = barber.workingHours?.[dayKey];

  if (!shopDay?.enabled || !barberDay?.enabled) return [];

  // Check if any required resource is currently in maintenance
  const linkedResources = resources.filter((r) => service.resourceIds.includes(r.id));
  const maintenanceResource = linkedResources.find((r) => r.status === 'maintenance');
  if (maintenanceResource) {
    return [];
  }

  const effectiveStart = Math.max(timeToMinutes(shopDay.start), timeToMinutes(barberDay.start));
  const effectiveEnd = Math.min(timeToMinutes(shopDay.end), timeToMinutes(barberDay.end));
  const duration = Math.max(5, service.durationMinutes);
  const interval = Math.max(10, settings.slotIntervalMinutes || 30);

  const breakStart = barberDay.breakStart ? timeToMinutes(barberDay.breakStart) : null;
  const breakEnd = barberDay.breakEnd ? timeToMinutes(barberDay.breakEnd) : null;

  const activeDaySlots = occupiedSlots.filter(
    (s) =>
      s.date === date &&
      s.status !== 'cancelled' &&
      s.status !== 'no_show' &&
      s.appointmentId !== excludeAppointmentId,
  );

  const now = new Date();
  const todayStr = getTodayDateStr();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const results: SlotAvailabilityResult[] = [];

  for (let start = effectiveStart; start + duration <= effectiveEnd; start += interval) {
    const end = start + duration;
    const timeStr = minutesToTime(start);
    const endStr = minutesToTime(end);

    if (date < todayStr) {
      results.push({ time: timeStr, endTime: endStr, available: false, reason: 'Data passada' });
      continue;
    }

    if (date === todayStr && start <= nowMinutes) {
      results.push({ time: timeStr, endTime: endStr, available: false, reason: 'Horário passado' });
      continue;
    }

    if (breakStart !== null && breakEnd !== null && rangesOverlap(start, end, breakStart, breakEnd)) {
      results.push({ time: timeStr, endTime: endStr, available: false, reason: 'Intervalo do barbeiro' });
      continue;
    }

    const barberConflict = activeDaySlots.some(
      (s) =>
        s.barberId === barber.id &&
        rangesOverlap(start, end, timeToMinutes(s.startTime), timeToMinutes(s.endTime)),
    );
    if (barberConflict) {
      results.push({ time: timeStr, endTime: endStr, available: false, reason: 'Barbeiro ocupado' });
      continue;
    }

    const resourceConflict = activeDaySlots.some(
      (s) =>
        service.resourceIds.some((rid) => s.resourceIds.includes(rid)) &&
        rangesOverlap(start, end, timeToMinutes(s.startTime), timeToMinutes(s.endTime)),
    );
    if (resourceConflict) {
      results.push({ time: timeStr, endTime: endStr, available: false, reason: 'Sala/equipamento em uso' });
      continue;
    }

    results.push({ time: timeStr, endTime: endStr, available: true });
  }

  return results;
}

export function checkSlotConflict(params: {
  date: string;
  startTime: string;
  durationMinutes: number;
  barberId: string;
  resourceIds: string[];
  occupiedSlots: PublicSlot[];
  resources: Resource[];
  excludeAppointmentId?: string;
}): string | null {
  const { date, startTime, durationMinutes, barberId, resourceIds, occupiedSlots, resources, excludeAppointmentId } = params;

  const maintenance = resources.find((r) => resourceIds.includes(r.id) && r.status === 'maintenance');
  if (maintenance) {
    return `O recurso "${maintenance.name}" está em manutenção.`;
  }

  const startMin = timeToMinutes(startTime);
  const endMin = startMin + durationMinutes;

  const daySlots = occupiedSlots.filter(
    (s) =>
      s.date === date &&
      s.status !== 'cancelled' &&
      s.status !== 'no_show' &&
      s.appointmentId !== excludeAppointmentId,
  );

  const barberBusy = daySlots.find(
    (s) => s.barberId === barberId && rangesOverlap(startMin, endMin, timeToMinutes(s.startTime), timeToMinutes(s.endTime)),
  );
  if (barberBusy) {
    return `Conflito de horário: barbeiro já possui agendamento de ${barberBusy.startTime} às ${barberBusy.endTime}.`;
  }

  const resourceBusy = daySlots.find(
    (s) =>
      resourceIds.some((rid) => s.resourceIds.includes(rid)) &&
      rangesOverlap(startMin, endMin, timeToMinutes(s.startTime), timeToMinutes(s.endTime)),
  );
  if (resourceBusy) {
    return `Conflito de sala/equipamento entre ${resourceBusy.startTime} e ${resourceBusy.endTime}.`;
  }

  return null;
}
