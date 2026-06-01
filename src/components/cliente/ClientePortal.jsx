import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { LayoutDashboard, User } from 'lucide-react';
import { PortalSidebar } from './PortalSidebar.jsx';
import { PortalTopbar } from './PortalTopbar.jsx';
import { MiPanelView } from './MiPanelView.jsx';
import { EventoDetalleCliente } from './EventoDetalleCliente.jsx';
import { MiCuentaView } from './MiCuentaView.jsx';
import { FirmaOSPortalView } from './FirmaOSPortalView.jsx';
import { ModalSubirPago } from './ModalSubirPago.jsx';
import { useTheme } from '../../hooks/useTheme.js';
import { ErrorBoundary } from '../shared/ErrorBoundary.jsx';

const MENU = [
  { key: 'panel',  label: 'Mi panel',  icon: LayoutDashboard },
  { key: 'cuenta', label: 'Mi cuenta', icon: User }
];

export function ClientePortal({ currentUser, events, reloadEvents, onLogout }) {
  const { theme, toggle: toggleTheme } = useTheme();
  const [section, setSection] = useState('panel');
  const [activeId, setActiveId] = useState(null);
  const [firmandoOSId, setFirmandoOSId] = useState(null);
  const [subirPagoId, setSubirPagoId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const navigateTo = (k) => {
    setSection(k);
    setActiveId(null);
    setFirmandoOSId(null);
  };

  const openEvento = (id) => {
    setActiveId(id);
    setFirmandoOSId(null);
    setSection('panel');
  };

  const goBack = () => {
    if (firmandoOSId) {
      setFirmandoOSId(null);
    } else {
      setActiveId(null);
    }
  };

  const onFirmarOS = (cotizacionId) => {
    setFirmandoOSId(cotizacionId);
  };

  const onSubirPago = (cotizacionId) => {
    setSubirPagoId(cotizacionId);
  };

  const activeEv = useMemo(
    () => (events || []).find((e) => e.id === activeId),
    [events, activeId]
  );

  const firmandoEv = useMemo(
    () => (events || []).find((e) => e.id === firmandoOSId),
    [events, firmandoOSId]
  );

  const subirPagoEv = useMemo(
    () => (events || []).find((e) => e.id === subirPagoId),
    [events, subirPagoId]
  );

  return (
    <div className="flex min-h-screen bg-surface-sunken">
      <PortalSidebar
        menu={MENU}
        section={section}
        onNavigate={navigateTo}
        currentUser={currentUser}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
        mobileOpen={menuOpen}
        onCloseMobile={() => setMenuOpen(false)}
      />

      <div className="flex-1 md:ml-[240px] min-w-0 pb-20 md:pb-0">
        <PortalTopbar
          currentUser={currentUser}
          onLogout={onLogout}
          onOpenMenu={() => setMenuOpen(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <main className="p-4 md:p-8 max-w-[1100px] mx-auto">
          <ErrorBoundary key={`${section}-${activeId || ''}-${firmandoOSId || ''}-boundary`}>
            <motion.div
              key={`${section}-${activeId || ''}-${firmandoOSId || ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {section === 'panel' && firmandoEv && (
                <FirmaOSPortalView
                  evento={firmandoEv}
                  currentUser={currentUser}
                  onBack={goBack}
                  onFirmada={() => setFirmandoOSId(null)}
                />
              )}
              {section === 'panel' && !firmandoEv && !activeEv && (
                <MiPanelView
                  currentUser={currentUser}
                  events={events}
                  reloadEvents={reloadEvents}
                  onOpen={openEvento}
                  onFirmarOS={onFirmarOS}
                  onSubirPago={onSubirPago}
                />
              )}
              {section === 'panel' && !firmandoEv && activeEv && (
                <EventoDetalleCliente
                  evento={activeEv}
                  onBack={goBack}
                  onFirmarOS={onFirmarOS}
                  onSubirPago={onSubirPago}
                  onReloadEvents={reloadEvents}
                />
              )}
              {section === 'cuenta' && (
                <MiCuentaView currentUser={currentUser} />
              )}
            </motion.div>
          </ErrorBoundary>
        </main>
      </div>

      <ModalSubirPago
        open={!!subirPagoEv}
        onClose={() => setSubirPagoId(null)}
        evento={subirPagoEv}
        onPagoRegistrado={reloadEvents}
      />
    </div>
  );
}
