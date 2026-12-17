import React, { useMemo, useState } from 'react';
import {
  Download,
  Plus,
  Search,
  Shield,
  Trash2,
  User,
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
import { formatCurrencyBRL, formatDateBR } from '../lib/scheduling';
import { type Client, STATUS_LABELS } from '../types/domain';

export function ClientsView() {
  const { isAdmin } = useAuth();
  const { clients, appointments } = useShopData();

  const [search, setSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [preferences, setPreferences] = useState('');
  const [lgpdConsent, setLgpdConsent] = useState(true);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter(
      (c) =>
        !q ||
        c.fullName.toLowerCase().includes(q) ||
        c.whatsapp.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q),
    );
  }, [clients, search]);

  const clientHistory = useMemo(() => {
    if (!selectedClient) return [];
    return appointments
      .filter((a) => a.clientId === selectedClient.id || a.clientWhatsapp === selectedClient.whatsapp)
      .sort((a, b) => `${b.date}_${b.startTime}`.localeCompare(`${a.date}_${a.startTime}`));
  }, [selectedClient, appointments]);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setPhone('');
    setWhatsapp('');
    setPreferences('');
    setLgpdConsent(true);
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setFullName(c.fullName);
    setPhone(c.phone || '');
    setWhatsapp(c.whatsapp);
    setPreferences(c.preferences || '');
    setLgpdConsent(c.lgpdConsent);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !whatsapp.trim()) return;
    setSaving(true);
    const now = serverTimestamp();

    try {
      if (editing) {
        await updateDoc(doc(db, 'clients', editing.id), {
          fullName: fullName.trim().slice(0, 120),
          phone: phone.trim().slice(0, 30),
          whatsapp: whatsapp.trim().slice(0, 30),
          preferences: preferences.trim().slice(0, 1000),
          lgpdConsent,
          updatedAt: now,
        });
      } else {
        const id = createSafeId('cli');
        await setDoc(doc(db, 'clients', id), {
          id,
          fullName: fullName.trim().slice(0, 120),
          phone: phone.trim().slice(0, 30),
          whatsapp: whatsapp.trim().slice(0, 30),
          favoriteServices: [],
          lastVisit: '',
          totalVisits: 0,
          noShowCount: 0,
          preferences: preferences.trim().slice(0, 1000),
          lgpdConsent: true,
          lgpdConsentAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'clients');
    } finally {
      setSaving(false);
    }
  };

  const handleExportLgpd = (c: Client) => {
    const payload = {
      cliente: {
        nome: c.fullName,
        telefone: c.phone,
        whatsapp: c.whatsapp,
        preferencias: c.preferences,
        servicosFavoritos: c.favoriteServices,
        ultimaVisita: c.lastVisit,
        consentimentoLGPD: c.lgpdConsent,
      },
      historicoAtendimentos: appointments
        .filter((a) => a.clientId === c.id)
        .map((a) => ({
          data: a.date,
          horario: a.startTime,
          servico: a.serviceName,
          barbeiro: a.barberName,
          status: a.status,
          valor: a.servicePrice,
        })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lgpd-dados-${c.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteClient = async (c: Client) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'clients', c.id));
      if (selectedClient?.id === c.id) setSelectedClient(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `clients/${c.id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nome ou WhatsApp..."
            className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-[#141418] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B0B0D] text-sm font-semibold hover:bg-[#E5C158] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Novo Cliente
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#141418] border border-zinc-800/90 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="py-3.5 px-4 font-medium">Cliente</th>
                  <th className="py-3.5 px-4 font-medium">WhatsApp</th>
                  <th className="py-3.5 px-4 font-medium">Favoritos</th>
                  <th className="py-3.5 px-4 font-medium">Última visita</th>
                  <th className="py-3.5 px-4 font-medium text-right">Faltas</th>
                  <th className="py-3.5 px-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-zinc-500">
                      Nenhum cliente encontrado.
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedClient(c)}
                      className={`hover:bg-zinc-900/50 cursor-pointer transition-colors ${
                        selectedClient?.id === c.id ? 'bg-[#D4AF37]/10' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 font-medium text-zinc-100">
                        {c.fullName}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-300">
                        {c.whatsapp}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-400 max-w-[180px] truncate">
                        {(c.favoriteServices || []).join(', ') || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-400">
                        {c.lastVisit ? formatDateBR(c.lastVisit) : '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-right">
                        <span className={c.noShowCount ? 'text-amber-400' : 'text-zinc-500'}>
                          {c.noShowCount || 0}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(c);
                          }}
                          className="text-[#E5C158] hover:underline cursor-pointer"
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Client Detail & LGPD Panel */}
        <div className="bg-[#141418] border border-zinc-800/90 rounded-xl p-6 space-y-5 h-fit">
          {!selectedClient ? (
            <div className="py-12 text-center space-y-2 text-zinc-500">
              <User className="w-8 h-8 mx-auto text-zinc-600" />
              <p className="text-sm">Selecione um cliente para ver histórico e preferências.</p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold font-display text-zinc-100">
                    {selectedClient.fullName}
                  </h3>
                  <p className="text-xs font-mono text-zinc-400">
                    WhatsApp: {selectedClient.whatsapp}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                  <Shield className="w-3.5 h-3.5" />
                  LGPD OK
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-[#0B0B0D] border border-zinc-800 space-y-2 text-xs">
                <p className="text-zinc-400 font-medium">Observações e preferências:</p>
                <p className="text-zinc-200">
                  {selectedClient.preferences || 'Nenhuma observação registrada.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#0B0B0D] border border-zinc-800">
                  <span className="text-zinc-500 block">Visitas</span>
                  <span className="text-lg font-bold font-mono text-zinc-100">
                    {selectedClient.totalVisits || 0}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B0B0D] border border-zinc-800">
                  <span className="text-zinc-500 block">Faltas</span>
                  <span className="text-lg font-bold font-mono text-amber-400">
                    {selectedClient.noShowCount || 0}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-zinc-300">
                  Histórico de Atendimentos ({clientHistory.length})
                </h4>
                <div className="max-h-56 overflow-y-auto divide-y divide-zinc-800/70">
                  {clientHistory.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-3">Sem atendimentos registrados.</p>
                  ) : (
                    clientHistory.map((h) => (
                      <div key={h.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-medium text-zinc-200">{h.serviceName}</p>
                          <p className="text-zinc-500 font-mono">
                            {formatDateBR(h.date)} {h.startTime} · {h.barberName}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="block font-mono text-[#E5C158]">
                            {formatCurrencyBRL(h.servicePrice)}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {STATUS_LABELS[h.status]}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-800 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleExportLgpd(selectedClient)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar LGPD
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDeleteClient(selectedClient)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-900/60 text-xs text-red-400 hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir dados
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#141418] border border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-display">
                {editing ? 'Editar Cliente' : 'Cadastrar Cliente'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Nome completo *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0B0D] border border-zinc-800 text-sm text-zinc-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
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
                <label className="block text-xs text-zinc-400 mb-1">
                  Observações e preferências
                </label>
                <textarea
                  rows={3}
                  value={preferences}
                  onChange={(e) => setPreferences(e.target.value)}
                  placeholder="Ex: Prefere máquina 1 nas laterais, café sem açúcar..."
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
                  {saving ? 'Salvando...' : 'Salvar Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
