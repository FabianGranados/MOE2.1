import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, FileText, User } from 'lucide-react';
import { PortalSidebar } from './PortalSidebar.jsx';
import { PortalTopbar } from './PortalTopbar.jsx';
import { MisEventosView } from './MisEventosView.jsx';
import { EventoDetalleCliente } from './EventoDetalleCliente.jsx';
import { MisPagosView } from './MisPagosView.jsx';
import { MiCuentaView } from './MiCuentaView.jsx';
import { useTheme } from '../../hooks/useTheme.js';
import { ErrorBoundary } from '../shared/ErrorBoundary.jsx';

const MENU = [
  { key: 'eventos', label: 'Mis eventos', icon: Calendar },
  { key: 'pagos',   label: 'Mis pagos',   icon: FileText },
  { key: 'cuenta',  label: 'Mi cuenta',   icon: User }
];

export function ClientePortal({ currentUser, events, onLogout }) {
  const { theme, toggle: toggleTheme } = useTheme();
  const [section, setSection] = useState('eventos');
  const [activeId, setActiveId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const navigateTo = (k) => {
    setSection(k);
    setActiveId(null);
  };

  const openEvento = (id) => {
    setActiveId(id);
    setSection('eventos');
  };

  const goBack = () => {
    setActiveId(null);
  };

  const activeEv = useMemo(
    () => (events || []).find((e) => e.id === activeId),
    [events, activeId]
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
          <ErrorBoundary key={`${section}-${activeId || ''}-boundary`}>
            <motion.div
              key={`${section}-${activeId || ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {section === 'eventos' && !activeEv && (
                <MisEventosView events={events} onOpen={openEvento} />
              )}
              {section === 'eventos' && activeEv && (
                <EventoDetalleCliente evento={activeEv} onBack={goBack} />
              )}
              {section === 'pagos' && (
                <MisPagosView events={events} onOpenEvento={openEvento} />
              )}
              {section === 'cuenta' && (
                <MiCuentaView currentUser={currentUser} />
              )}
            </motion.div>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
