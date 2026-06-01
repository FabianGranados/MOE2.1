import { Login } from './components/auth/Login.jsx';
import { Shell } from './components/shell/Shell.jsx';
import { ClientePortal } from './components/cliente/ClientePortal.jsx';
import { SpinnerPage } from './components/shared/Skeleton.jsx';
import { SinVincular } from './components/shared/SinVincular.jsx';
import { PRODUCTOS_INICIAL, ROLES } from './constants.js';
import { DirtyGuardProvider } from './hooks/useDirtyGuard.jsx';
import { usePersistedState } from './hooks/usePersistedState.js';
import { useCotizaciones } from './hooks/useCotizaciones.js';
import { useRemisiones } from './hooks/useRemisiones.js';
import { useComisionesData } from './hooks/useComisionesData.js';
import { useClientes } from './hooks/useClientes.js';
import { useSession } from './hooks/useSession.js';

export default function MOEApp() {
  const { loading, currentUser, login, logout } = useSession();
  const [events, persistEvents, eventsHydrated, reloadEvents] = useCotizaciones();
  const [catalogo, persistCatalogo, catalogoHydrated] = usePersistedState('catalogo', PRODUCTOS_INICIAL);
  const remisionesApi = useRemisiones();
  const comisionesData = useComisionesData();
  const clientesApi = useClientes();

  if (loading || !eventsHydrated || !catalogoHydrated) {
    return <SpinnerPage label="Cargando MOE..." />;
  }

  if (!currentUser) return <Login onLogin={login} />;

  // Usuario autenticado pero sin vincular a un rol válido
  if (!currentUser.rol || !ROLES[currentUser.rol]) {
    return <SinVincular email={currentUser.email} onLogout={logout} />;
  }

  // El cliente final ve un portal simplificado, no el shell interno.
  if (currentUser.rol === 'cliente') {
    return (
      <ClientePortal
        currentUser={currentUser}
        events={events}
        reloadEvents={reloadEvents}
        onLogout={logout}
      />
    );
  }

  return (
    <DirtyGuardProvider>
      <Shell
        currentUser={currentUser}
        events={events}
        persistEvents={persistEvents}
        reloadEvents={reloadEvents}
        catalogo={catalogo}
        persistCatalogo={persistCatalogo}
        remisionesApi={remisionesApi}
        comisionesData={comisionesData}
        clientesApi={clientesApi}
        onLogout={logout}
      />
    </DirtyGuardProvider>
  );
}
