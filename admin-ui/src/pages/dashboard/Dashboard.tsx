
import { useQuery } from '@tanstack/react-query';
import { Users, Key, Shield, FileText } from 'lucide-react';
import { usersApi } from '../../api/users';
import { clientsApi } from '../../api/clients';
import { keysApi } from '../../api/keys';

export default function Dashboard() {
  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['users', 0, ''],
    queryFn: () => usersApi.getUsers(0, 1),
  });

  const { data: clientsData, isLoading: clientsLoading } = useQuery({
    queryKey: ['clients', 0, ''],
    queryFn: () => clientsApi.getClients(0, 1),
  });

  const { data: keysData, isLoading: keysLoading } = useQuery({
    queryKey: ['keys'],
    queryFn: () => keysApi.getKeys(),
  });

  const keysArray = Array.isArray(keysData) ? keysData : (keysData as any)?.keys || [];
  const activeKeysCount = keysArray.filter((k: any) => k.active).length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Total Users</p>
              <p className="text-2xl font-semibold text-slate-900">
                {usersLoading ? '...' : (usersData?.totalElements?.toLocaleString() || '0')}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-emerald-50 p-3 text-emerald-600">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Active Clients</p>
              <p className="text-2xl font-semibold text-slate-900">
                {clientsLoading ? '...' : (clientsData?.totalElements?.toLocaleString() || '0')}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-amber-50 p-3 text-amber-600">
              <Key className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Active Keys</p>
              <p className="text-2xl font-semibold text-slate-900">
                {keysLoading ? '...' : activeKeysCount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm opacity-60">
          <div className="flex items-center gap-4">
            <div className="rounded-lg bg-purple-50 p-3 text-purple-600">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Audit Events</p>
              <p className="text-2xl font-semibold text-slate-900">-</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
