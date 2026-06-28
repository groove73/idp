
import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, Shield, Key, FileText, Settings, Play } from 'lucide-react';

export default function Layout() {
  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/users', icon: Users, label: 'Users' },
    { to: '/clients', icon: Shield, label: 'Clients' },
    { to: '/jwks', icon: Key, label: 'JWKS Keys' },
    { to: '/audit', icon: FileText, label: 'Audit Logs', disabled: true },
    { to: '/settings', icon: Settings, label: 'Settings', disabled: true },
    { to: '/simulation', icon: Play, label: 'Simulator' },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center border-b border-slate-200 px-6">
          <span className="text-xl font-bold tracking-tight text-primary-600">CSR IdP Admin</span>
        </div>
        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            if (item.disabled) {
              return (
                <div
                  key={item.to}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 cursor-not-allowed select-none"
                >
                  <item.icon className="h-5 w-5" />
                  <span>{item.label}</span>
                  <span className="ml-auto text-[10px] bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded font-normal">미구현</span>
                </div>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <item.icon className="h-5 w-5" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <header className="flex h-16 items-center border-b border-slate-200 bg-white px-8">
          <div className="flex-1" />
          <div className="flex items-center gap-4">
            <div className="h-8 w-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-medium text-sm">
              AD
            </div>
          </div>
        </header>
        <div className="p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
