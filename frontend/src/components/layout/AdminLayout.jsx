import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useSidebar, SidebarContext } from '../../hooks/useSidebar';
import AdminSidebar from './AdminSidebar';
import AdminTopbar from './AdminTopbar';
import ThemeStars from '../common/ThemeStars';
import '../../styles/admin.css';

const narrowScreen = window.matchMedia('(max-width: 900px)');

function AdminLayout() {
  const sidebar = useSidebar();
  const [mobile, setMobile] = useState(narrowScreen.matches);
  const drawer = useRef(null);
  const main = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const onResize = (event) => setMobile(event.matches);
    narrowScreen.addEventListener('change', onResize);
    return () => narrowScreen.removeEventListener('change', onResize);
  }, []);

  useEffect(() => {
    main.current.scrollTop = 0;
    drawer.current?.close();
  }, [pathname]);

  return (
    <SidebarContext.Provider value={sidebar}>
      <div className="admin-shell">
        <ThemeStars />
        {mobile ? (
          <dialog
            ref={drawer}
            className="admin-drawer"
            aria-label="Admin navigation"
            onClick={event => {
              if (event.target === event.currentTarget) drawer.current.close();
            }}
          >
            <AdminSidebar onDismiss={() => drawer.current.close()} />
          </dialog>
        ) : (
          <div className="admin-rail" style={{ width: sidebar.collapsed ? 68 : 244 }}>
            <AdminSidebar />
          </div>
        )}
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <AdminTopbar onOpenMenu={mobile ? () => drawer.current.showModal() : undefined} />
          <main className="admin-main" ref={main}>
            <div className="admin-content">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </SidebarContext.Provider>
  );
}

export default AdminLayout;
