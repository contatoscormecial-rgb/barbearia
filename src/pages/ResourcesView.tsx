import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import {
  createSafeId,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { getTodayDateStr } from '../lib/scheduling';
import {
  type Resource,
  RESOURCE_TYPE_LABELS,
  type ResourceStatus,
  type ResourceType,
} from '../types/domain';

export function ResourcesView() {
  const { isAdmin } = useAuth();
  const { resources, services, publicSlots } = useShopData();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<ResourceType>('chair');
  const [status, setStatus] = useState<ResourceStatus>('available');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const today = getTodayDateStr();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !name.trim()) return;
    setSaving(true);
    const id = createSafeId('res');
    const now = serverTimestamp();

    try {
      await setDoc(doc(db, 'resources', id), {
        id,
        name: name.trim().slice(0, 100),
        type,
        status,
        notes: notes.trim().slice(0, 300),
        createdAt: now,
        updatedAt: now,
      });
      setModalOpen(false);
      setName('');
      setNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `resources/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (res: Resource) => {
    const next: ResourceStatus = res.status === 'available' ? 'maintenance' : 'available';
    try {
      await updateDoc(doc(db, 'resources', res.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `resources/${res.id}`);
    }
  };

  const handleDelete = async (res: Resource) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'resources', res.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `resources/${res.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-zinc-400">
          Controle salas, cadeiras e equipamentos vinculados aos serviços para evitar reservas simultâneas e bloquear itens em manutenção.
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Recurso
          </button>
        )}
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {resources.length === 0 ? (
          <div className="col-span-full bg-[#141418] border border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
            Nenhuma sala, cadeira ou equipamento cadastrado.
          </div>
        ) : (
          resources.map((res) => {
            const linkedServices = services.filter((s) => s.resourceIds.includes(res.id));
            const todayBookings = publicSlots.filter(
              (s) =>
                s.date === today &&
                s.status !== 'cancelled' &&
                s.resourceIds.includes(res.id),
            );
            const isMaint = res.status === 'maintenance';

            return (
              <div
                key={res.id}
                className={`bg-[#141418] border rounded-xl p-5 space-y-4 ${
                  isMaint ? 'border-amber-700/60' : 'border-zinc-800/90'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-zinc-500 block">
                      {RESOURCE_TYPE_LABELS[res.type]}
                    </span>
                    <h3 className="text-base font-semibold font-display text-zinc-100">
                      {res.name}
                    </h3>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      isMaint ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {isMaint ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {isMaint ? 'Em manutenção' : 'Disponível'}
                  </span>
                </div>

                {res.notes && <p className="text-xs text-zinc-400">{res.notes}</p>}

                <div className="text-xs text-zinc-400 space-y-1">
                  <p>
                    Serviços vinculados:{' '}
                    <span className="text-zinc-200">
                      {linkedServices.map((s) => s.name).join(', ') || 'Nenhum'}
                    </span>
                  </p>
                  <p className="font-mono text-zinc-500">
                    Reservas hoje: {todayBookings.length}
                  </p>
                </div>

                <div className="pt-3 border-t border-zinc-800/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleStatus(res)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      isMaint
                        ? 'border-emerald-700/50 text-emerald-300 hover:bg-emerald-950/40'
                        : 'border-amber-700/50 text-amber-300 hover:bg-amber-950/40'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    {isMaint ? 'Liberar uso' : 'Colocar em manutenção'}
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(res)}
                      className="p-1.5 rounded-lg border border-zinc-800 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#141418] border border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-display">
                Cadastrar Sala, Cadeira ou Equipamento
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Nome *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Cadeira 03, Sala VIP, Vaporizador..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ResourceType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                  >
                    <option value="chair">Cadeira</option>
                    <option value="room">Sala</option>
                    <option value="equipment">Equipamento</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Status inicial</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ResourceStatus)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                  >
                    <option value="available">Disponível</option>
                    <option value="maintenance">Em manutenção</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar Recurso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
