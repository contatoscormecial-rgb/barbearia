import React, { useState } from 'react';
import {
  CalendarOff,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import {
  createSafeId,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { formatCurrencyBRL, formatDateBR } from '../lib/scheduling';
import {
  type Barber,
  DAY_LABELS,
  type DayKey,
  DEFAULT_WEEK_SCHEDULE,
  type WeekSchedule,
} from '../types/domain';

const PORTRAIT_PRESETS = [
  '/src/assets/images/barber_portrait_1_1797467832298.jpg',
  '/src/assets/images/barber_portrait_2_1797467832339.jpg',
  '/src/assets/images/barber_portrait_3_1797467832083.jpg',
];

export function BarbersView() {
  const { isAdmin, profile } = useAuth();
  const { barbers, barberPrivateMap, services, appointments, refreshBarberPrivate } =
    useShopData();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Barber | null>(null);

  const [name, setName] = useState('');
  const [photoUrl, setPhotoUrl] = useState(PORTRAIT_PRESETS[0]);
  const [specialtiesText, setSpecialtiesText] = useState('');
  const [commissionRate, setCommissionRate] = useState(45);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [workingHours, setWorkingHours] = useState<WeekSchedule>(DEFAULT_WEEK_SCHEDULE);
  const [daysOff, setDaysOff] = useState<string[]>([]);
  const [newDayOff, setNewDayOff] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhotoUrl(PORTRAIT_PRESETS[barbers.length % PORTRAIT_PRESETS.length]);
    setSpecialtiesText('Corte masculino, Barba');
    setCommissionRate(45);
    setEmail('');
    setPhone('');
    setWorkingHours(DEFAULT_WEEK_SCHEDULE);
    setDaysOff([]);
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (b: Barber) => {
    const priv = barberPrivateMap[b.id];
    setEditing(b);
    setName(b.name);
    setPhotoUrl(b.photoUrl || PORTRAIT_PRESETS[0]);
    setSpecialtiesText(b.specialties.join(', '));
    setCommissionRate(priv?.commissionRate ?? 45);
    setEmail(priv?.email || '');
    setPhone(priv?.phone || '');
    setWorkingHours(b.workingHours || DEFAULT_WEEK_SCHEDULE);
    setDaysOff(b.daysOff || []);
    setActive(b.active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const now = serverTimestamp();
    const id = editing ? editing.id : createSafeId('barber');
    const specialties = specialtiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);

    try {
      const batch = writeBatch(db);
      if (isAdmin) {
        if (editing) {
          batch.update(doc(db, 'barbers', id), {
            name: name.trim().slice(0, 100),
            photoUrl: photoUrl.trim().slice(0, 500),
            specialties,
            workingHours,
            daysOff,
            active,
            updatedAt: now,
          });
        } else {
          batch.set(doc(db, 'barbers', id), {
            id,
            name: name.trim().slice(0, 100),
            photoUrl: photoUrl.trim().slice(0, 500),
            specialties,
            workingHours,
            daysOff,
            active,
            createdAt: now,
            updatedAt: now,
          });
        }

        const cleanEmail = email.trim().toLowerCase();
        const privPayload = {
          barberId: id,
          email: cleanEmail.slice(0, 200),
          phone: phone.trim().slice(0, 40),
          commissionRate: Number(commissionRate) || 0,
          notes: '',
          updatedAt: now,
        };
        if (barberPrivateMap[id]) {
          batch.update(doc(db, 'barbers', id, 'private', 'info'), {
            email: privPayload.email,
            phone: privPayload.phone,
            commissionRate: privPayload.commissionRate,
            notes: privPayload.notes,
            updatedAt: now,
          });
        } else {
          batch.set(doc(db, 'barbers', id, 'private', 'info'), privPayload);
        }

        if (cleanEmail && cleanEmail.includes('@')) {
          batch.set(doc(db, 'staffInvites', cleanEmail), {
            email: cleanEmail,
            role: 'barber',
            barberId: id,
            createdAt: now,
          });
        }
      } else if (editing && profile?.barberId === id) {
        batch.update(doc(db, 'barbers', id), {
          workingHours,
          daysOff,
          updatedAt: now,
        });
      }

      await batch.commit();
      await refreshBarberPrivate();
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `barbers/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-zinc-400">
          Gerencie profissionais, horários de trabalho, folgas, comissões e acesso Google individual.
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Barbeiro
          </button>
        )}
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
        {barbers.map((b) => {
          const priv = barberPrivateMap[b.id];
          const enabledServices = services.filter((s) => s.barberIds.includes(b.id));
          const bAppts = appointments.filter((a) => a.barberId === b.id);
          const completedCount = bAppts.filter((a) => a.status === 'completed').length;
          const totalRev = bAppts
            .filter((a) => a.status === 'completed')
            .reduce((acc, a) => acc + a.servicePrice, 0);

          const canEditThis = isAdmin || profile?.barberId === b.id;

          return (
            <div
              key={b.id}
              className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={b.photoUrl || PORTRAIT_PRESETS[0]}
                      alt={b.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-full object-cover border border-[#D4AF37]/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold font-display text-zinc-100 truncate">
                        {b.name}
                      </h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {b.specialties.join(' · ') || 'Barbeiro profissional'}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {b.active ? 'Ativo na agenda' : 'Inativo'}
                        {priv ? ` · Comissão ${priv.commissionRate}%` : ''}
                      </p>
                    </div>
                  </div>

                  {canEditThis && (
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:border-[#D4AF37] cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#0B0B0D] border border-zinc-800">
                    <span className="text-zinc-500 block">Atendimentos</span>
                    <span className="font-mono font-bold text-zinc-100">
                      {completedCount} concl. / {bAppts.length} total
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B0B0D] border border-zinc-800">
                    <span className="text-zinc-500 block">Produção</span>
                    <span className="font-mono font-bold text-[#E5C158]">
                      {formatCurrencyBRL(totalRev)}
                    </span>
                  </div>
                </div>

                <div className="text-xs space-y-1">
                  <span className="text-zinc-400 font-medium block">Serviços habilitados:</span>
                  <p className="text-zinc-300">
                    {enabledServices.map((s) => s.name).join(', ') || 'Nenhum vinculado'}
                  </p>
                </div>

                {b.daysOff.length > 0 && (
                  <div className="text-xs text-amber-300/90 flex items-center gap-1.5">
                    <CalendarOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Folgas: {b.daysOff.map(formatDateBR).join(', ')}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-[#141418] border border-zinc-800 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-base font-semibold font-display">
                {editing ? `Editar ${editing.name}` : 'Novo Barbeiro'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-5">
              {isAdmin && (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Nome *</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        Comissão (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={commissionRate}
                        onChange={(e) => setCommissionRate(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        E-mail Google (para login do barbeiro)
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="barbeiro@gmail.com"
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Telefone</label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5">
                      Foto do profissional
                    </label>
                    <div className="flex items-center gap-3">
                      {PORTRAIT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPhotoUrl(preset)}
                          className={`rounded-full p-0.5 border-2 cursor-pointer ${
                            photoUrl === preset ? 'border-[#D4AF37]' : 'border-transparent'
                          }`}
                        >
                          <img
                            src={preset}
                            alt="Retrato"
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover"
                          />
                        </button>
                      ))}
                      <input
                        type="url"
                        value={photoUrl}
                        onChange={(e) => setPhotoUrl(e.target.value)}
                        placeholder="Ou cole a URL da foto"
                        className="flex-1 px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs text-zinc-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Especialidades (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={specialtiesText}
                      onChange={(e) => setSpecialtiesText(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                    />
                  </div>
                </>
              )}

              {/* Working hours */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-zinc-300">
                  Horários de Trabalho
                </label>
                <div className="space-y-2">
                  {(Object.keys(DAY_LABELS) as DayKey[]).map((dayKey) => {
                    const sched = workingHours[dayKey];
                    return (
                      <div
                        key={dayKey}
                        className="grid grid-cols-12 items-center gap-2 text-xs bg-[#0B0B0D] p-2 rounded-lg border border-zinc-800"
                      >
                        <label className="col-span-4 flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sched.enabled}
                            onChange={(e) =>
                              setWorkingHours({
                                ...workingHours,
                                [dayKey]: { ...sched, enabled: e.target.checked },
                              })
                            }
                            className="accent-[#D4AF37]"
                          />
                          <span className="truncate">{DAY_LABELS[dayKey]}</span>
                        </label>
                        <input
                          type="time"
                          disabled={!sched.enabled}
                          value={sched.start}
                          onChange={(e) =>
                            setWorkingHours({
                              ...workingHours,
                              [dayKey]: { ...sched, start: e.target.value },
                            })
                          }
                          className="col-span-4 px-2 py-1 rounded bg-[#141418] border border-zinc-800 font-mono disabled:opacity-40"
                        />
                        <input
                          type="time"
                          disabled={!sched.enabled}
                          value={sched.end}
                          onChange={(e) =>
                            setWorkingHours({
                              ...workingHours,
                              [dayKey]: { ...sched, end: e.target.value },
                            })
                          }
                          className="col-span-4 px-2 py-1 rounded bg-[#141418] border border-zinc-800 font-mono disabled:opacity-40"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Days off */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-zinc-300">
                  Dias de Folga
                </label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={newDayOff}
                    onChange={(e) => setNewDayOff(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newDayOff && !daysOff.includes(newDayOff)) {
                        setDaysOff([...daysOff, newDayOff].sort());
                        setNewDayOff('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
                  >
                    Adicionar folga
                  </button>
                </div>
                {daysOff.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {daysOff.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300"
                      >
                        {formatDateBR(d)}
                        <button
                          type="button"
                          onClick={() => setDaysOff(daysOff.filter((x) => x !== d))}
                          className="text-zinc-500 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {isAdmin && (
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  Profissional ativo para agendamentos
                </label>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar Barbeiro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
