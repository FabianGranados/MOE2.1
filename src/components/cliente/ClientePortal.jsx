import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { LayoutDashboard, ShoppingBag, ShoppingCart, User } from 'lucide-react';
import { PortalSidebar } from './PortalSidebar.jsx';
import { PortalBottomNav } from './PortalBottomNav.jsx';
import { PortalTopbar } from './PortalTopbar.jsx';
import { MiPanelView } from './MiPanelView.jsx';
import { EventoDetalleCliente } from './EventoDetalleCliente.jsx';
import { MiCuentaView } from './MiCuentaView.jsx';
import { FirmaOSPortalView } from './FirmaOSPortalView.jsx';
import { ModalSubirPago } from './ModalSubirPago.jsx';
import { CatalogoClienteView } from './CatalogoClienteView.jsx';
import { CotizadorClienteView } from './CotizadorClienteView.jsx';
import { useTheme } from '../../hooks/useTheme.js';
import { useCatalogo } from '../../hooks/useCatalogo.js';
import { useBackGuard } from '../../hooks/useBackGuard.js';
import { ErrorBoundary } from '../shared/ErrorBoundary.jsx';
import { ChatWidget } from '../shared/ChatWidget.jsx';

export function ClientePortal({ currentUser, events, reloadEvents, onLogout }) {
  const { theme, toggle: toggleTheme } = useTheme();
  const catalogoApi = useCatalogo();
  // Al ingresar, el cliente SIEMPRE ve primero el catálogo.
  const [section, setSection] = useState('catalogo');
  const [activeId, setActiveId] = useState(null);
  const [firmandoOSId, setFirmandoOSId] = useState(null);
  const [subirPagoId, setSubirPagoId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [carrito, setCarrito] = useState([]);

  // --- Carrito ---
  const addToCart = (producto) => {
    setCarrito((prev) =>
      prev.some((c) => c.producto.id === producto.id)
        ? prev
        : [...prev, { producto, cantidad: 1, dias: 1 }]
    );
  };
  const updateQty = (productoId, cantidad) => {
    if (cantidad < 1) return setCarrito((prev) => prev.filter((c) => c.producto.id !== productoId));
    setCarrito((prev) => prev.map((c) => (c.producto.id === productoId ? { ...c, cantidad } : c)));
  };
  const removeFromCart = (productoId) => setCarrito((prev) => prev.filter((c) => c.producto.id !== productoId));
  // Días de alquiler: uno solo para todo el pedido (todas las líneas igual).
  const setDiasTodos = (dias) => {
    const d = Math.min(60, Math.max(1, Number(dias) || 1));
    setCarrito((prev) => prev.map((c) => ({ ...c, dias: d })));
  };
  const clearCart = () => setCarrito([]);
  const totalCarrito = carrito.reduce((s, c) => s + c.cantidad, 0);

  // Cotizaciones esperando la confirmación del cliente (para el badge).
  const porAprobar = useMemo(
    () => (events || []).filter((e) => e.finalizado !== false && e.estado === 'EN ESPERA').length,
    [events]
  );

  const MENU = useMemo(() => [
    { key: 'panel',     label: 'Mis cotizaciones', short: 'Cotizaciones', icon: LayoutDashboard, badge: porAprobar || undefined },
    { key: 'catalogo',  label: 'Catálogo',         short: 'Catálogo',     icon: ShoppingBag },
    { key: 'pedido',    label: 'Mi pedido',        short: 'Pedido',       icon: ShoppingCart, badge: totalCarrito || undefined },
    { key: 'cuenta',    label: 'Mi cuenta',        short: 'Cuenta',       icon: User }
  ], [totalCarrito, porAprobar]);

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

  // El botón "atrás" del navegador retrocede por las vistas internas en vez
  // de sacar al cliente de MOE (cierra modal → firma → detalle → catálogo).
  useBackGuard(() => {
    if (menuOpen) setMenuOpen(false);
    else if (subirPagoId) setSubirPagoId(null);
    else if (firmandoOSId) setFirmandoOSId(null);
    else if (activeId) setActiveId(null);
    else if (section !== 'catalogo') setSection('catalogo');
  });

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
                  onIrCatalogo={() => navigateTo('catalogo')}
                />
              )}
              {section === 'panel' && !firmandoEv && activeEv && (
                <EventoDetalleCliente
                  evento={activeEv}
                  currentUser={currentUser}
                  onBack={goBack}
                  onFirmarOS={onFirmarOS}
                  onSubirPago={onSubirPago}
                  onReloadEvents={reloadEvents}
                />
              )}
              {section === 'catalogo' && (
                <CatalogoClienteView
                  catalogoApi={catalogoApi}
                  carrito={carrito}
                  addToCart={addToCart}
                  updateQty={updateQty}
                  removeFromCart={removeFromCart}
                  onGoToCart={() => navigateTo('pedido')}
                />
              )}
              {section === 'pedido' && (
                <CotizadorClienteView
                  currentUser={currentUser}
                  carrito={carrito}
                  updateQty={updateQty}
                  setDiasTodos={setDiasTodos}
                  removeFromCart={removeFromCart}
                  clearCart={clearCart}
                  onSeguirComprando={() => navigateTo('catalogo')}
                />
              )}
              {section === 'cuenta' && (
                <MiCuentaView currentUser={currentUser} />
              )}
            </motion.div>
          </ErrorBoundary>
        </main>
      </div>

      <PortalBottomNav menu={MENU} section={section} onNavigate={navigateTo} />

      <ChatWidget currentUser={currentUser} events={events} />

      <ModalSubirPago
        open={!!subirPagoEv}
        onClose={() => setSubirPagoId(null)}
        evento={subirPagoEv}
        currentUser={currentUser}
        onPagoRegistrado={reloadEvents}
      />
    </div>
  );
}
