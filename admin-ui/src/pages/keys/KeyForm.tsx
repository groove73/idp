import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { keysApi } from '../../api/keys';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import type { GenerateKeyRequest, KeyAlgorithm } from '../../types/key';

export default function KeyForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [algorithm, setAlgorithm] = useState<KeyAlgorithm>('RS256');
  const [tenantId, setTenantId] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('365');
  const [kid, setKid] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [privateKey, setPrivateKey] = useState('');

  const mutation = useMutation({
    mutationFn: (data: GenerateKeyRequest) => keysApi.generateKey(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] });
      navigate('/jwks');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      algorithm,
      tenantId: tenantId || undefined,
      expiresInDays: expiresInDays ? parseInt(expiresInDays, 10) : undefined,
      kid: kid || undefined,
      publicKey: publicKey || undefined,
      privateKey: privateKey || undefined,
    });
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-4">
        <Link to="/jwks" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Generate Key</h1>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          
          {mutation.isError && (
            <div className="p-4 rounded-lg bg-red-50 text-red-600 text-sm">
              Failed to generate key. Please check the inputs.
            </div>
          )}
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Algorithm</label>
              <select
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as KeyAlgorithm)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="RS256">RS256 (RSA 2048)</option>
                <option value="ES256">ES256 (P-256)</option>
                <option value="ML-DSA-65">ML-DSA-65 (Post-Quantum)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tenant ID (Optional)</label>
              <input
                type="text"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                placeholder="Leave blank for global key"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Expires In (Days)</label>
              <input
                type="number"
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                placeholder="365"
              />
            </div>
            
            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-sm font-medium text-slate-900 mb-4">Advanced Configuration (Optional)</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Custom Key ID (kid)</label>
                  <input
                    type="text"
                    value={kid}
                    onChange={(e) => setKid(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    placeholder="Auto-generated if blank"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Public Key (DER Base64)</label>
                  <textarea
                    value={publicKey}
                    onChange={(e) => setPublicKey(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-mono focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    placeholder="Auto-generated if blank"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Private Key (DER Base64)</label>
                  <textarea
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-mono focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    placeholder="Auto-generated if blank"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Link
              to="/jwks"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {mutation.isPending ? 'Generating...' : 'Generate Key'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
