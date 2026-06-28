import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '../../api/clients';
import { Link } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';

const GRANT_DESCS: Record<string, string> = {
  authorization_code: 'Used by web and mobile apps. Exchanges an authorization code for a token.',
  client_credentials: 'Used for machine-to-machine (M2M) communication without a user context.',
  refresh_token: 'Allows obtaining a new access token without re-authentication.',
  password: 'Legacy grant type using username and password. Not recommended.',
  implicit: 'Legacy grant type for SPAs. Not recommended.',
};

export default function ClientsList() {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['clients', page, query],
    queryFn: () => clientsApi.getClients(page, 20, query || undefined),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Clients</h1>
        <Link
          to="/clients/new"
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          <Plus className="h-4 w-4" />
          Add Client
        </Link>
      </div>

      <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-white p-2">
        <div className="flex flex-1 items-center gap-2 px-2 text-slate-500">
          <Search className="h-4 w-4" />
          <input
            type="text"
            placeholder="Search clients..."
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 font-medium">Client ID</th>
                <th className="px-6 py-4 font-medium">Email</th>
                <th className="px-6 py-4 font-medium">Auth Method</th>
                <th className="px-6 py-4 font-medium">Grant Types</th>
                <th className="px-6 py-4 font-medium">Created At</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">Loading clients...</td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-red-500">Failed to load clients</td>
                </tr>
              ) : data?.content.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">No clients found</td>
                </tr>
              ) : (
                data?.content.map((client) => {
                  const getEmail = (name: string) => {
                    if (!name) return '';
                    if (name.endsWith('-m2m')) {
                      return name.slice(0, -4);
                    }
                    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)) {
                      return name;
                    }
                    return '';
                  };
                  const email = client.email || getEmail(client.clientName);

                  return (
                    <tr key={client.clientId} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 font-medium text-slate-900 font-mono text-xs">{client.clientId}</td>
                      <td className="px-6 py-4 text-slate-700 font-medium">
                        {email ? (
                          <span className="text-slate-900 font-medium">{email}</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                          {client.tokenAuthMethod}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-1">
                          {client.grantTypes && client.grantTypes.length > 0 ? (
                            client.grantTypes.map((gt) => (
                              <div key={gt} className="group relative inline-block">
                                <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 cursor-help transition-all hover:bg-indigo-100">
                                  {gt}
                                </span>
                                <div className="absolute bottom-full left-1/2 z-30 mb-2 w-52 -translate-x-1/2 rounded-lg bg-slate-800 p-2.5 text-xs text-white opacity-0 transition-opacity duration-250 group-hover:opacity-100 pointer-events-none shadow-xl border border-slate-700 text-center font-normal leading-relaxed">
                                  {GRANT_DESCS[gt] || gt}
                                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </div>
                      </td>

                      <td className="px-6 py-4">{new Date(client.createdAt).toLocaleDateString()}</td>
                      <td className="px-6 py-4 text-right">
                        <Link to={`/clients/${client.clientId}`} className="text-primary-600 hover:text-primary-900 font-medium text-sm">
                          View
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-6 py-3">
          <div className="text-sm text-slate-500">
            Total {data?.totalElements || 0} clients
          </div>
          <div className="flex gap-2">
            <button
              disabled={page === 0}
              onClick={() => setPage(p => p - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              disabled={!data || data.content.length < 20}
              onClick={() => setPage(p => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
