import React, { useState } from 'react';
import { Edit3, Plus, Scissors, Trash2, X } from 'lucide-react';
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
import { formatCurrencyBRL } from '../lib/scheduling';
import type { Service } from '../types/domain';

export function ServicesView() {
  const { isAdmin } = useAuth();
  const { services, barbers, resources } = useShopData();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Cabelo');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(60);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [barberIds, setBarberIds] = useState<string[]>([]);
  const [resourceIds, setResourceIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('Cabelo');
    setDescription('');
    setPrice(60);
    setDurationMinutes(30);
    setBarberIds(barbers.map((b) => b.id));
    setResourceIds([]);
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (s: Service) => {
    setEditing(s);
    setName(s.name);
    setCategory(s.category);
    setDescription(s.description || '');
    setPrice(s.price);
    setDurationMinutes(s.durationMinutes);
    setBarberIds(s.barberIds || []);
    setResourceIds(s.resourceIds || []);
    setActive(s.active);
    setModalOpen(true);
  };

  const toggleInList = (list: string[], id: string, setter: (v: string[]) => void) => {
    if (list.includes(id)) setter(list.filter((x) => x !== id));
    else setter([...list, id]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !name.trim()) return;
    setSaving(true);
    const now = serverTimestamp();
    const id = editing ? editing.id : createSafeId('srv');

    try {
      if (editing) {
        await updateDoc(doc(db, 'services', id), {
          name: name.trim().slice(0, 100),
          category: category.trim().slice(0, 60),
          description: description.trim().slice(0, 300),
          price: Number(price) || 0,
          durationMinutes: Number(durationMinutes) || 30,
          barberIds,
          resourceIds,
          active,
          updatedAt: now,
        });
      } else {
        await setDoc(doc(db, 'services', id), {
          id,
          name: name.trim().slice(0, 100),
          category: category.trim().slice(0, 60),
          description: description.trim().slice(0, 300),
          price: Number(price) || 0,
          durationMinutes: Number(durationMinutes) || 30,
          barberIds,
          resourceIds,
          active,
          createdAt: now,
          updatedAt: now,
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `services/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: Service) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'services', s.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `services/${s.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-zinc-400">
          Catálogo de serviços com preço, duração, profissionais habilitados e equipamentos vinculados.
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Novo Serviço
          </button>
        )}
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {services.length === 0 ? (
          <div className="col-span-full bg-[#141418] border border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
            Nenhum serviço cadastrado ainda.
          </div>
        ) : (
          services.map((srv) => {
            const linkedBarbers = barbers.filter((b) => srv.barberIds.includes(b.id));
            const linkedRes = resources.filter((r) => srv.resourceIds.includes(r.id));

            return (
              <div
                key={srv.id}
                className="bg-[#141418] border border-zinc-800/90 rounded-xl p-5 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-zinc-500 block">{srv.category}</span>
                      <h3 className="text-base font-semibold font-display text-zinc-100 flex items-center gap-2">
                        <Scissors className="w-3.5 h-3.5 text-[#D4AF37]" />
                        {srv.name}
                      </h3>
                    </div>
                    <span className="font-mono font-bold text-[#E5C158] text-base">
                      {formatCurrencyBRL(srv.price)}
                    </span>
                  </div>

                  {srv.description && (
                    <p className="text-xs text-zinc-400">{srv.description}</p>
                  )}

                  <div className="text-xs text-zinc-400 space-y-1 pt-1">
                    <p className="font-mono text-zinc-300">
                      Duração: {srv.durationMinutes} min · {srv.active ? 'Ativo' : 'Pausado'}
                    </p>
                    <p className="truncate">
                      Profissionais: {linkedBarbers.map((b) => b.name).join(', ') || 'Todos'}
                    </p>
                    {linkedRes.length > 0 && (
                      <p className="truncate text-zinc-500">
                        Recursos: {linkedRes.map((r) => r.name).join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                {isAdmin && (
                  <div className="pt-3 border-t border-zinc-800/70 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(srv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:border-[#D4AF37] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(srv)}
                      className="p-1.5 rounded-lg border border-zinc-800 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-[#141418] border border-zinc-800 rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-display">
                {editing ? 'Editar Serviço' : 'Novo Serviço'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Nome *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Corte e barba"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Categoria *</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Cabelo, Barba, Combo..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Preço (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Duração (min) *</label>
                  <input
                    type="number"
                    step="5"
                    min="5"
                    max="480"
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm font-mono text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Profissionais habilitados
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {barbers.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 text-xs text-zinc-200 p-2 rounded bg-[#0B0B0D] border border-zinc-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={barberIds.includes(b.id)}
                        onChange={() => toggleInList(barberIds, b.id, setBarberIds)}
                        className="accent-[#D4AF37]"
                      />
                      <span className="truncate">{b.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Salas e equipamentos necessários (evita conflitos simultâneos)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {resources.map((r) => (
                    <label
                      key={r.id}
                      className="flex items-center gap-2 text-xs text-zinc-200 p-2 rounded bg-[#0B0B0D] border border-zinc-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={resourceIds.includes(r.id)}
                        onChange={() => toggleInList(resourceIds, r.id, setResourceIds)}
                        className="accent-[#D4AF37]"
                      />
                      <span className="truncate">{r.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="accent-[#D4AF37]"
                />
                Serviço ativo para agendamento
              </label>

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
                  {saving ? 'Salvando...' : 'Salvar Serviço'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
