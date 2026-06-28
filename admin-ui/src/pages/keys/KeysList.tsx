import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { keysApi } from '../../api/keys';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Plus, KeyRound, Trash2, PowerOff, Eye, X } from 'lucide-react';
import type { Key } from '../../types/key';

export default function KeysList() {
  const queryClient = useQueryClient();
  const [selectedKey, setSelectedKey] = useState<Key | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['keys'],
    queryFn: () => keysApi.getKeys(),
  });

  const deactivateMutation = useMutation({
    mutationFn: (kid: string) => keysApi.deactivateKey(kid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (kid: string) => keysApi.deleteKey(kid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] });
    }
  });

  const handleDeactivate = (kid: string) => {
    if (confirm('Are you sure you want to deactivate this key?')) {
      deactivateMutation.mutate(kid);
    }
  };

  const handleDelete = (kid: string) => {
    if (confirm('Are you sure you want to delete this key? This action is irreversible.')) {
      deleteMutation.mutate(kid);
    }
  };

  // If the API returns an object instead of array (e.g. { keys: [] }), handle it.
  const keysArray = Array.isArray(data) ? data : (data as any)?.keys || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">JWKS Keys</h1>
        <Link
          to="/jwks/new"
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          <Plus className="h-4 w-4" />
          Generate Key
        </Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 font-medium">Key ID (KID)</th>
                <th className="px-6 py-4 font-medium">Algorithm</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Tenant</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">Loading keys...</td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-red-500">Failed to load keys</td>
                </tr>
              ) : keysArray.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">No keys found</td>
                </tr>
              ) : (
                keysArray.map((key: Key) => (
                  <tr key={key.kid} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <KeyRound className="h-4 w-4 text-slate-400" />
                        <span className="font-mono text-xs">{key.kid}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 border border-slate-200">
                        {key.algorithm}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${key.active ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-800'}`}>
                        {key.active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="px-6 py-4">{key.tenantId || <span className="text-slate-400 italic">Global</span>}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setSelectedKey(key)}
                          className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          title="View Key Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {key.active && (
                          <button
                            onClick={() => handleDeactivate(key.kid)}
                            disabled={deactivateMutation.isPending}
                            className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Deactivate Key"
                          >
                            <PowerOff className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(key.kid)}
                          disabled={deleteMutation.isPending}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete Key"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <JwksDisplay />

      {selectedKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Key Details</h2>
              <button onClick={() => setSelectedKey(null)} className="text-slate-400 hover:text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-6">
              <div>
                <h3 className="text-sm font-medium text-slate-900 mb-2">Key ID (KID)</h3>
                <p className="text-sm text-slate-600 font-mono">{selectedKey.kid}</p>
              </div>
              
              <div>
                <h3 className="text-sm font-medium text-slate-900 mb-2">Public Key (Base64)</h3>
                <textarea
                  readOnly
                  rows={4}
                  className="w-full text-xs font-mono p-3 rounded-lg border border-slate-300 bg-slate-50 text-slate-600 outline-none"
                  value={selectedKey.publicKey || 'Not available'}
                />
              </div>

              <div>
                <h3 className="text-sm font-medium text-slate-900 mb-2">Private Key (Base64)</h3>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 mb-2">
                  <p className="text-xs text-amber-800 font-medium">⚠️ Sensitive Information</p>
                  <p className="text-xs text-amber-700">This is the private key used by the server to sign tokens. Do not share this key.</p>
                </div>
                <textarea
                  readOnly
                  rows={6}
                  className="w-full text-xs font-mono p-3 rounded-lg border border-slate-300 bg-slate-50 text-slate-600 outline-none"
                  value={selectedKey.privateKey || 'Not available'}
                />
              </div>
            </div>
            <div className="border-t border-slate-200 px-6 py-4 flex justify-end">
              <button
                onClick={() => setSelectedKey(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function JwksDisplay() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['jwks'],
    queryFn: () => keysApi.getJwks(),
  });

  if (isLoading || error || !data) return null;

  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
        <h3 className="text-sm font-medium text-slate-900">Active JWKS (JSON Web Key Set)</h3>
        <p className="text-xs text-slate-500 mt-1">
          These are the public keys currently used by the server to sign tokens. You can copy this JSON to statically configure resource servers or API gateways.
        </p>
      </div>
      <div className="p-6">
        <pre className="bg-slate-800 text-slate-50 p-4 rounded-lg overflow-x-auto text-xs font-mono">
          {JSON.stringify(data, null, 2)}
        </pre>
      </div>
    </div>
  );
}
