import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clientsApi } from '../../api/clients';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Trash2, Key, HelpCircle } from 'lucide-react';
import type { CreateClientRequest, TokenAuthMethod } from '../../types/client';

const AVAILABLE_GRANT_TYPES = [
  { id: 'authorization_code', label: 'Authorization Code', desc: 'Used by web and mobile apps. Exchanges an authorization code for a token.' },
  { id: 'client_credentials', label: 'Client Credentials', desc: 'Used for machine-to-machine (M2M) communication without a user context.' },
  { id: 'refresh_token', label: 'Refresh Token', desc: 'Allows the client to obtain a new access token without requiring the user to re-authenticate.' },
  { id: 'password', label: 'Resource Owner Password', desc: 'Legacy grant type using username and password directly. Not recommended.' },
  { id: 'implicit', label: 'Implicit', desc: 'Legacy grant type for SPAs. Not recommended (use Authorization Code with PKCE instead).' },
];

export default function ClientForm() {
  const { id } = useParams<{ id: string }>();
  const isEditing = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [tokenAuthMethod, setTokenAuthMethod] = useState<TokenAuthMethod>('CLIENT_SECRET_BASIC');
  const [redirectUris, setRedirectUris] = useState('');
  const [scopes, setScopes] = useState('openid, profile, email');
  const [grantTypes, setGrantTypes] = useState<string[]>(['authorization_code', 'refresh_token']);
  const [audiences, setAudiences] = useState('');
  const [jwks, setJwks] = useState('');
  
  const [generatedPrivateKey, setGeneratedPrivateKey] = useState<string | null>(null);

  const { data: client, isLoading } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientsApi.getClient(id!),
    enabled: isEditing,
  });

  useEffect(() => {
    if (client) {
      setClientId(client.clientId);
      setTokenAuthMethod(client.tokenAuthMethod as TokenAuthMethod);
      setRedirectUris(client.redirectUris?.join('\n') || '');
      setScopes(client.allowedScopes?.join(', ') || '');
      setGrantTypes(client.grantTypes || []);
      setAudiences(client.audiences?.join(', ') || '');
      setJwks(client.jwks || '');
    }
  }, [client]);

  // Adjust default grant types when auth method changes
  useEffect(() => {
    if (isEditing) return; // Don't auto-change when editing an existing client
    if (tokenAuthMethod === 'NONE') {
      // Public clients usually use authorization_code with PKCE, no client_credentials
      setGrantTypes(['authorization_code', 'refresh_token']);
    } else if (tokenAuthMethod === 'CLIENT_SECRET_BASIC' || tokenAuthMethod === 'PRIVATE_KEY_JWT') {
      // Confidential clients can use client_credentials
      setGrantTypes(['authorization_code', 'refresh_token', 'client_credentials']);
    }
  }, [tokenAuthMethod, isEditing]);

  const mutation = useMutation({
    mutationFn: (data: CreateClientRequest) => 
      isEditing ? clientsApi.updateClient(id, data) : clientsApi.createClient(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      navigate('/clients');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => clientsApi.deleteClient(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/clients');
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      clientId,
      clientName: clientId,
      tokenAuthMethod,
      clientSecret: clientSecret || undefined,
      redirectUris: redirectUris.split('\n').map(s => s.trim()).filter(Boolean),
      allowedScopes: scopes.split(',').map(s => s.trim()).filter(Boolean),
      grantTypes,
      audiences: audiences.split(',').map(s => s.trim()).filter(Boolean),
      jwks: jwks || undefined
    });
  };

  const handleDelete = () => {
    if (confirm('Are you sure you want to permanently delete this client?')) {
      deleteMutation.mutate();
    }
  };

  const toggleGrantType = (gtId: string) => {
    setGrantTypes(prev => 
      prev.includes(gtId) ? prev.filter(id => id !== gtId) : [...prev, gtId]
    );
  };

  const generateKeyPair = async () => {
    try {
      const keyPair = await window.crypto.subtle.generateKey(
        {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true,
        ["sign", "verify"]
      );

      const exportedPublicKey = await window.crypto.subtle.exportKey(
        "jwk",
        keyPair.publicKey
      ) as any;
      
      // Add standard JWK fields for RSA
      exportedPublicKey.use = "sig";
      exportedPublicKey.alg = "RS256";
      exportedPublicKey.kid = Math.random().toString(36).substring(2, 10);

      const exportedPrivateKey = await window.crypto.subtle.exportKey(
        "pkcs8",
        keyPair.privateKey
      );
      
      // Convert pkcs8 array buffer to base64 for PEM format
      const exportedAsString = String.fromCharCode.apply(null, new Uint8Array(exportedPrivateKey) as unknown as number[]);
      const exportedAsBase64 = window.btoa(exportedAsString);
      const pemLines = exportedAsBase64.match(/.{1,64}/g) || [];
      const pemExported = `-----BEGIN PRIVATE KEY-----\n${pemLines.join('\n')}\n-----END PRIVATE KEY-----`;

      setGeneratedPrivateKey(pemExported);
      setJwks(JSON.stringify({ keys: [exportedPublicKey] }, null, 2));
    } catch (e) {
      alert("Failed to generate keys");
      console.error(e);
    }
  };

  if (isEditing && isLoading) {
    return <div className="p-8 text-center text-slate-500">Loading client...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/clients" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {isEditing ? 'Edit Client' : 'Add New Client'}
          </h1>
        </div>
        {isEditing && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-red-50 text-red-600 px-4 py-2 text-sm font-medium hover:bg-red-100 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <form onSubmit={handleSubmit} className="p-6 space-y-10">
          
          {mutation.isError && (
            <div className="p-4 rounded-lg bg-red-50 text-red-600 text-sm">
              Failed to save client. Please check the inputs.
            </div>
          )}

          <div className="space-y-6">
            <h2 className="text-lg font-medium text-slate-900 border-b border-slate-200 pb-2">1. Authentication Method</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className={`cursor-pointer rounded-xl border-2 p-4 transition-all ${tokenAuthMethod === 'CLIENT_SECRET_BASIC' ? 'border-primary-600 bg-primary-50' : 'border-slate-200 hover:border-slate-300'}`}>
                <div className="flex items-start gap-3">
                  <input 
                    type="radio" 
                    name="authMethod" 
                    value="CLIENT_SECRET_BASIC"
                    checked={tokenAuthMethod === 'CLIENT_SECRET_BASIC'}
                    onChange={() => setTokenAuthMethod('CLIENT_SECRET_BASIC')}
                    className="mt-1 text-primary-600 focus:ring-primary-600" 
                  />
                  <div>
                    <h3 className="font-medium text-slate-900">Client Secret</h3>
                    <p className="text-xs text-slate-500 mt-1">Standard OAuth2 Basic Authentication using a static client secret.</p>
                  </div>
                </div>
              </label>

              <label className={`cursor-pointer rounded-xl border-2 p-4 transition-all ${tokenAuthMethod === 'PRIVATE_KEY_JWT' ? 'border-primary-600 bg-primary-50' : 'border-slate-200 hover:border-slate-300'}`}>
                <div className="flex items-start gap-3">
                  <input 
                    type="radio" 
                    name="authMethod" 
                    value="PRIVATE_KEY_JWT"
                    checked={tokenAuthMethod === 'PRIVATE_KEY_JWT'}
                    onChange={() => setTokenAuthMethod('PRIVATE_KEY_JWT')}
                    className="mt-1 text-primary-600 focus:ring-primary-600" 
                  />
                  <div>
                    <h3 className="font-medium text-slate-900">Private Key JWT</h3>
                    <p className="text-xs text-slate-500 mt-1">Highly secure authentication using asymmetric cryptographic signatures (e.g., RS256).</p>
                  </div>
                </div>
              </label>

              <label className={`cursor-pointer rounded-xl border-2 p-4 transition-all ${tokenAuthMethod === 'NONE' ? 'border-primary-600 bg-primary-50' : 'border-slate-200 hover:border-slate-300'}`}>
                <div className="flex items-start gap-3">
                  <input 
                    type="radio" 
                    name="authMethod" 
                    value="NONE"
                    checked={tokenAuthMethod === 'NONE'}
                    onChange={() => setTokenAuthMethod('NONE')}
                    className="mt-1 text-primary-600 focus:ring-primary-600" 
                  />
                  <div>
                    <h3 className="font-medium text-slate-900">None (Public Client)</h3>
                    <p className="text-xs text-slate-500 mt-1">For SPAs or Mobile apps that cannot securely store secrets. Requires PKCE.</p>
                  </div>
                </div>
              </label>
            </div>

            {/* Dynamic Auth Method Settings */}
            <div className="mt-4 p-5 rounded-xl bg-slate-50 border border-slate-200">
              {tokenAuthMethod === 'CLIENT_SECRET_BASIC' && (
                <div className="max-w-md">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {isEditing ? 'New Client Secret' : 'Client Secret'}
                  </label>
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    required={!isEditing}
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
                    placeholder="••••••••"
                  />
                  {isEditing && <p className="mt-1 text-xs text-slate-500">Leave blank to keep the existing secret.</p>}
                </div>
              )}

              {tokenAuthMethod === 'NONE' && (
                <div className="text-sm text-slate-600">
                  <p><strong>Note:</strong> Since no authentication is required, it is highly recommended to ensure your Authorization Code flows utilize <strong>PKCE (Proof Key for Code Exchange)</strong> to prevent interception attacks.</p>
                </div>
              )}

              {tokenAuthMethod === 'PRIVATE_KEY_JWT' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium text-slate-900 text-sm">JWKS (JSON Web Key Set)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Supply the public keys that the server will use to verify client assertions.</p>
                    </div>
                    <button
                      type="button"
                      onClick={generateKeyPair}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 text-xs font-medium hover:bg-indigo-100 transition-colors"
                    >
                      <Key className="h-3.5 w-3.5" />
                      Generate RSA256 Key Pair
                    </button>
                  </div>
                  
                  {generatedPrivateKey && (
                    <div className="mb-4 p-4 rounded-lg border border-amber-200 bg-amber-50">
                      <h5 className="text-sm font-bold text-amber-800 mb-2">⚠️ Save your Private Key</h5>
                      <p className="text-xs text-amber-700 mb-2">This is the only time the private key will be shown. The server does not save this key. Download or copy it now for your application to use.</p>
                      <textarea 
                        readOnly 
                        value={generatedPrivateKey} 
                        rows={6}
                        className="w-full text-xs font-mono p-2 rounded border border-amber-300 bg-white" 
                      />
                    </div>
                  )}

                  <textarea
                    required
                    value={jwks}
                    onChange={(e) => setJwks(e.target.value)}
                    rows={6}
                    className="w-full font-mono text-xs rounded-lg border border-slate-300 px-4 py-2 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 bg-white"
                    placeholder='{"keys": [{"kty": "RSA", "n": "...", "e": "AQAB"}]}'
                  />
                </div>
              )}
            </div>
          </div>
          
          <div className="space-y-6 pt-2">
            <h2 className="text-lg font-medium text-slate-900 border-b border-slate-200 pb-2">2. Client Details</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Client ID</label>
                <input
                  type="text"
                  required
                  value={clientId}
                  disabled={isEditing}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-slate-50 disabled:text-slate-500"
                  placeholder="e.g. my-app-client"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-3">Grant Types</label>
                <div className="space-y-3">
                  {AVAILABLE_GRANT_TYPES.map(gt => {
                    // Disable client_credentials for public clients
                    const isDisabled = gt.id === 'client_credentials' && tokenAuthMethod === 'NONE';
                    
                    return (
                      <div key={gt.id} className="relative flex items-start">
                        <div className="flex h-6 items-center">
                          <input 
                            type="checkbox"
                            checked={grantTypes.includes(gt.id)}
                            disabled={isDisabled}
                            onChange={() => {
                              if (!isDisabled) toggleGrantType(gt.id);
                            }}
                            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-600 disabled:bg-slate-100"
                          />
                        </div>
                        <div className="ml-3 text-sm leading-6">
                          <label className={`font-medium ${isDisabled ? 'text-slate-400' : 'text-slate-700 cursor-pointer'} flex items-center gap-1.5`}
                                 onClick={() => { if (!isDisabled) toggleGrantType(gt.id); }}>
                            {gt.label}
                            <div className="group relative flex items-center" onClick={e => e.stopPropagation()}>
                              <HelpCircle className="h-4 w-4 text-slate-400 hover:text-slate-500 cursor-help" />
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-56 p-2 bg-slate-800 text-white text-xs rounded shadow-lg z-10 text-center">
                                {gt.desc}
                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                              </div>
                            </div>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {tokenAuthMethod === 'NONE' && 'Client Credentials grant is disabled for Public Clients.'}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Scopes (comma separated)</label>
                <input
                  type="text"
                  required
                  value={scopes}
                  onChange={(e) => setScopes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  placeholder="openid, profile, email"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Audiences (aud, comma separated)</label>
                <input
                  type="text"
                  value={audiences}
                  onChange={(e) => setAudiences(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  placeholder="e.g. api://default"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Redirect URIs (one per line)</label>
                <textarea
                  required
                  value={redirectUris}
                  onChange={(e) => setRedirectUris(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  placeholder="https://app.example.com/callback&#10;http://localhost:3000/callback"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-6 border-t border-slate-200">
            <Link
              to="/clients"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {mutation.isPending ? 'Saving...' : 'Save Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
