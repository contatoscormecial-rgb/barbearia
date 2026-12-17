/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import { AppointmentModal } from './components/AppointmentModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell, type NavTabId } from './components/LayoutShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ShopDataProvider, useShopData } from './contexts/ShopDataContext';
import { AgendaView } from './pages/AgendaView';
import { BarbersView } from './pages/BarbersView';
import { ClientsView } from './pages/ClientsView';
import { ConfirmTokenView } from './pages/ConfirmTokenView';
import { DashboardView } from './pages/DashboardView';
import { FinanceView } from './pages/FinanceView';
import { LoginView } from './pages/LoginView';
import { PublicBookingView } from './pages/PublicBookingView';
import { PublicLinkShareView } from './pages/PublicLinkShareView';
import { ResourcesView } from './pages/ResourcesView';
import { ServicesView } from './pages/ServicesView';
import { SettingsView } from './pages/SettingsView';
import { WhatsappView } from './pages/WhatsappView';
import type { Appointment } from './types/domain';

function AppRouter() {
  const { authReady, isStaff } = useAuth();
  const { publicSettings } = useShopData();

  const [routeMode, setRouteMode] = useState<'app' | 'public_booking' | 'confirm_token'>('app');
  const [confirmTokenId, setConfirmTokenId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');

  const [apptModalOpen, setApptModalOpen] = useState(false);
  const [apptModalDate, setApptModalDate] = useState<string | undefined>(undefined);
  const [apptModalBarber, setApptModalBarber] = useState<string | undefined>(undefined);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('confirmar');
    const agendar = params.get('agendar');
    if (token) {
      setConfirmTokenId(token);
      setRouteMode('confirm_token');
    } else if (agendar === '1' || window.location.pathname === '/agendar') {
      setRouteMode('public_booking');
    }
  }, []);

  const openPublicBooking = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('confirmar');
    url.searchParams.set('agendar', '1');
    window.history.replaceState({}, '', url.toString());
    setRouteMode('public_booking');
  };

  const backToStaffApp = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('agendar');
    url.searchParams.delete('confirmar');
    window.history.replaceState({}, '', url.toString());
    setRouteMode('app');
  };

  if (routeMode === 'confirm_token' && confirmTokenId) {
    return (
      <ConfirmTokenView
        tokenId={confirmTokenId}
        onGoToBooking={openPublicBooking}
      />
    );
  }

  if (routeMode === 'public_booking') {
    return <PublicBookingView onBackToStaff={backToStaffApp} />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] text-zinc-300 flex items-center justify-center text-sm">
        Conectando à Barbearia Uchoa...
      </div>
    );
  }

  if (!isStaff) {
    return <LoginView onOpenPublicBooking={openPublicBooking} />;
  }

  const openNewAppointment = (date?: string, barberId?: string) => {
    setRescheduleTarget(null);
    setApptModalDate(date);
    setApptModalBarber(barberId);
    setApptModalOpen(true);
  };

  const openReschedule = (appt: Appointment) => {
    setRescheduleTarget(appt);
    setApptModalOpen(true);
  };

  return (
    <LayoutShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onNewAppointment={() => openNewAppointment()}
      onOpenPublicBooking={openPublicBooking}
      settings={publicSettings}
    >
      {activeTab === 'dashboard' && (
        <DashboardView
          onOpenAgenda={() => setActiveTab('agenda')}
          onReschedule={openReschedule}
        />
      )}
      {activeTab === 'agenda' && (
        <AgendaView
          onNewAppointment={openNewAppointment}
          onReschedule={openReschedule}
        />
      )}
      {activeTab === 'whatsapp' && (
        <WhatsappView onOpenSettings={() => setActiveTab('settings')} />
      )}
      {activeTab === 'clients' && <ClientsView />}
      {activeTab === 'barbers' && <BarbersView />}
      {activeTab === 'services' && <ServicesView />}
      {activeTab === 'resources' && <ResourcesView />}
      {activeTab === 'finance' && <FinanceView />}
      {activeTab === 'public_link' && (
        <PublicLinkShareView onOpenPublicPreview={openPublicBooking} />
      )}
      {activeTab === 'settings' && <SettingsView />}

      <AppointmentModal
        open={apptModalOpen}
        onClose={() => {
          setApptModalOpen(false);
          setRescheduleTarget(null);
        }}
        defaultDate={apptModalDate}
        defaultBarberId={apptModalBarber}
        rescheduleTarget={rescheduleTarget}
      />
    </LayoutShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ShopDataProvider>
          <AppRouter />
        </ShopDataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
