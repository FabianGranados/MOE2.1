// =====================================================================
// MOE · Portal cliente · Barra de navegación inferior (móvil)
//
// Reemplaza el menú hamburguesa por pestañas fijas abajo, estilo app
// moderna. Solo se muestra en móvil; en escritorio sigue el sidebar.
// =====================================================================

export function PortalBottomNav({ menu, section, onNavigate }) {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-xl border-t border-border safe-bottom">
      <div className="flex">
        {menu.map((m) => {
          const Icon = m.icon;
          const active = section === m.key;
          return (
            <button
              key={m.key}
              onClick={() => onNavigate(m.key)}
              className="relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2 active:scale-95 transition"
              aria-label={m.label}
            >
              <span className="relative">
                <Icon className={`w-[22px] h-[22px] ${active ? 'text-brand' : 'text-fg-muted'}`} />
                {m.badge ? (
                  <span className="absolute -top-1.5 -right-2.5 bg-[#E200CD] text-white text-[9px] font-bold rounded-full min-w-[16px] h-[16px] px-1 flex items-center justify-center">
                    {m.badge}
                  </span>
                ) : null}
              </span>
              <span className={`text-[10px] font-semibold leading-none ${active ? 'text-brand' : 'text-fg-muted'}`}>
                {m.short || m.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
