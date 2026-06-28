import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '../../api/clients';
import { Play, AlertCircle, RefreshCw } from 'lucide-react';
import type { TokenAuthMethod } from '../../types/client';

// PKCE Utilities
const generateRandomString = (length = 43) => {
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  return Array.from(array, dec => ('0' + dec.toString(16)).substr(-2)).join('').substring(0, length);
};

const base64UrlEncode = (str: string) => {
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const base64UrlEncodeBuffer = (buffer: ArrayBuffer) => {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const generateCodeChallenge = async (verifier: string) => {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await window.crypto.subtle.digest('SHA-256', data);
  return base64UrlEncodeBuffer(hash);
};

const importPrivateKey = async (pem: string) => {
  const pemHeader = "-----BEGIN PRIVATE KEY-----";
  const pemFooter = "-----END PRIVATE KEY-----";
  const pemContents = pem.substring(pem.indexOf(pemHeader) + pemHeader.length, pem.indexOf(pemFooter)).replace(/\s/g, '');
  const binaryDerString = window.atob(pemContents);
  const binaryDer = new ArrayBuffer(binaryDerString.length);
  const bytes = new Uint8Array(binaryDer);
  for (let i = 0; i < binaryDerString.length; i++) {
    bytes[i] = binaryDerString.charCodeAt(i);
  }
  return window.crypto.subtle.importKey(
    "pkcs8",
    binaryDer,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    true,
    ["sign"]
  );
};

export default function SimulatorPage() {
  const [selectedClientId, setSelectedClientId] = useState('');
  
  const { data: clientsData, isLoading: isLoadingClients } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsApi.getClients(0, 100), // Get all clients
  });

  const selectedClient = clientsData?.content?.find(c => c.clientId === selectedClientId);

  const [authMethod, setAuthMethod] = useState<TokenAuthMethod>('CLIENT_SECRET_BASIC');
  const [grantType, setGrantType] = useState('client_credentials');
  const [clientSecret, setClientSecret] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  
  const [requestData, setRequestData] = useState<any>(null);
  const [responseData, setResponseData] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (selectedClient) {
      setAuthMethod(selectedClient.tokenAuthMethod as TokenAuthMethod);
      if (selectedClient.grantTypes && selectedClient.grantTypes.length > 0) {
        setGrantType(selectedClient.grantTypes[0]);
      }
    }
  }, [selectedClient]);

  // Handle incoming OAuth redirect with code
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      setResponseData({ error: `Auth Error: ${error} - ${searchParams.get('error_description') || ''}` });
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    if (code) {
      const savedState = localStorage.getItem('sim_state');
      const verifier = localStorage.getItem('sim_verifier');
      const savedClientId = localStorage.getItem('sim_client_id');
      const savedAuthMethod = localStorage.getItem('sim_auth_method') as TokenAuthMethod;
      const savedSecret = localStorage.getItem('sim_client_secret');
      const savedPk = localStorage.getItem('sim_private_key');
      
      // Cleanup URL immediately
      window.history.replaceState({}, document.title, window.location.pathname);

      if (state !== savedState) {
        setResponseData({ error: 'State mismatch error. Request aborted.' });
        return;
      }

      // Restore UI state
      if (savedClientId) setSelectedClientId(savedClientId);
      if (savedAuthMethod) setAuthMethod(savedAuthMethod);
      if (savedSecret) setClientSecret(savedSecret);
      if (savedPk) setPrivateKey(savedPk);
      setGrantType('authorization_code');

      // Exchange code for token
      exchangeCodeForToken(code, verifier || '', savedClientId || '', savedAuthMethod, savedSecret, savedPk);
    }
  }, []);

  const generateClientAssertion = async (clientId: string, privateKeyPem: string, jwksStr?: string) => {
    if (!privateKeyPem) throw new Error("Private Key is required");
    const key = await importPrivateKey(privateKeyPem);
    
    let kid = undefined;
    if (jwksStr) {
      try {
        const jwksJson = JSON.parse(jwksStr);
        if (jwksJson.keys && jwksJson.keys.length > 0) {
          kid = jwksJson.keys[0].kid;
        }
      } catch (e) {
        console.error("Failed to parse JWKS for kid", e);
      }
    }

    const header = { alg: "RS256", typ: "JWT", ...(kid ? { kid } : {}) };
    const payload = {
      iss: clientId,
      sub: clientId,
      aud: "https://localhost:8443/auth/token",
      exp: Math.floor(Date.now() / 1000) + 300,
      iat: Math.floor(Date.now() / 1000),
      jti: Math.random().toString(36).substring(2)
    };

    const headerB64 = base64UrlEncode(JSON.stringify(header));
    const payloadB64 = base64UrlEncode(JSON.stringify(payload));
    const dataToSign = `${headerB64}.${payloadB64}`;
    
    const encoder = new TextEncoder();
    const signatureBuffer = await window.crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(dataToSign));

    return `${dataToSign}.${base64UrlEncodeBuffer(signatureBuffer)}`;
  };

  const exchangeCodeForToken = async (code: string, verifier: string, clientId: string, method: TokenAuthMethod, secret?: string | null, pk?: string | null) => {
    setIsSending(true);
    try {
      const url = '/auth/token';
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
      const bodyParams = new URLSearchParams();
      
      bodyParams.append('grant_type', 'authorization_code');
      bodyParams.append('code', code);
      bodyParams.append('redirect_uri', `${window.location.origin}/simulation`);
      bodyParams.append('code_verifier', verifier);

      if (method === 'CLIENT_SECRET_BASIC') {
        if (secret) {
            headers['Authorization'] = `Basic ${btoa(`${clientId}:${secret}`)}`;
        } else {
            bodyParams.append('client_id', clientId);
        }
      } else if (method === 'PRIVATE_KEY_JWT') {
        const assertion = await generateClientAssertion(clientId, pk || '');
        bodyParams.append('client_id', clientId);
        bodyParams.append('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
        bodyParams.append('client_assertion', assertion);
      } else if (method === 'NONE') {
        bodyParams.append('client_id', clientId);
      }

      const reqBody = bodyParams.toString();
      setRequestData({ url, method: 'POST', headers, body: Object.fromEntries(bodyParams.entries()) });

      const response = await fetch(url, { method: 'POST', headers, body: reqBody });
      const contentType = response.headers.get('content-type');
      let data;
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }
      setResponseData({ status: response.status, statusText: response.statusText, data });
    } catch (e: any) {
      setResponseData({ error: e.message || 'Unknown error occurred' });
    } finally {
      setIsSending(false);
      // Cleanup localStorage
      localStorage.removeItem('sim_state');
      localStorage.removeItem('sim_verifier');
      localStorage.removeItem('sim_client_id');
      localStorage.removeItem('sim_auth_method');
      localStorage.removeItem('sim_client_secret');
      localStorage.removeItem('sim_private_key');
    }
  };

  const handleTestToken = async () => {
    if (!selectedClient) {
      alert("Please select a client first.");
      return;
    }

    if (grantType === 'authorization_code') {
      // 1. Generate PKCE params
      const verifier = generateRandomString();
      const challenge = await generateCodeChallenge(verifier);
      const state = generateRandomString(16);

      // 2. Save session
      localStorage.setItem('sim_state', state);
      localStorage.setItem('sim_verifier', verifier);
      localStorage.setItem('sim_client_id', selectedClient.clientId);
      localStorage.setItem('sim_auth_method', authMethod);
      if (clientSecret) localStorage.setItem('sim_client_secret', clientSecret);
      if (privateKey) localStorage.setItem('sim_private_key', privateKey);

      // 3. Build authorize URL and redirect
      // Assuming authorize endpoint is proxied to auth-core
      const redirectUri = encodeURIComponent(`${window.location.origin}/simulation`);
      const authUrl = `/authorize?response_type=code&client_id=${selectedClient.clientId}&redirect_uri=${redirectUri}&scope=openid profile email&state=${state}&code_challenge=${challenge}&code_challenge_method=S256`;
      
      window.location.href = authUrl;
      return; // Stop here, browser will redirect
    }

    // Client Credentials Flow
    setIsSending(true);
    setResponseData(null);
    setRequestData(null);

    try {
      const url = '/auth/token';
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
      const bodyParams = new URLSearchParams();
      
      bodyParams.append('grant_type', grantType);
      bodyParams.append('scope', 'client'); // default M2M scope

      if (authMethod === 'CLIENT_SECRET_BASIC') {
        if (clientSecret) {
            headers['Authorization'] = `Basic ${btoa(`${selectedClient.clientId}:${clientSecret}`)}`;
        } else {
            bodyParams.append('client_id', selectedClient.clientId);
        }
      } else if (authMethod === 'PRIVATE_KEY_JWT') {
        const assertion = await generateClientAssertion(selectedClient.clientId, privateKey, selectedClient.jwks);
        bodyParams.append('client_id', selectedClient.clientId);
        bodyParams.append('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
        bodyParams.append('client_assertion', assertion);
      } else if (authMethod === 'NONE') {
        bodyParams.append('client_id', selectedClient.clientId);
      }

      const reqBody = bodyParams.toString();
      setRequestData({ url, method: 'POST', headers, body: Object.fromEntries(bodyParams.entries()) });

      const response = await fetch(url, { method: 'POST', headers, body: reqBody });
      const contentType = response.headers.get('content-type');
      let data;
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      setResponseData({ status: response.status, statusText: response.statusText, data });
    } catch (e: any) {
      setResponseData({ error: e.message || 'Unknown error occurred' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">OAuth 2.0 Simulator</h1>
        <p className="text-sm text-slate-500 mt-1">Test token issuance and authorization flows directly from the browser.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Configuration Panel */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-6 h-fit">
          <h2 className="text-lg font-medium text-slate-900 border-b border-slate-100 pb-2">Simulator Configuration</h2>
          
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Target OAuth Client</label>
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            >
              <option value="">-- Select a Client --</option>
              {clientsData?.content?.map(c => (
                <option key={c.clientId} value={c.clientId}>{c.clientName} ({c.clientId})</option>
              ))}
            </select>
            {isLoadingClients && <p className="text-xs text-slate-500 mt-1">Loading clients...</p>}
          </div>

          <div className={`space-y-6 ${!selectedClientId ? 'opacity-50 pointer-events-none' : ''}`}>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Grant Type</label>
              <select
                value={grantType}
                onChange={(e) => setGrantType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="client_credentials">Client Credentials</option>
                <option value="authorization_code">Authorization Code</option>
              </select>
              {grantType === 'authorization_code' && (
                <p className="mt-1 text-xs text-indigo-600 flex items-start gap-1">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  This will redirect your browser to the Authorize page to authenticate, then redirect back here.
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Authentication Method</label>
              <select
                value={authMethod}
                onChange={(e) => setAuthMethod(e.target.value as TokenAuthMethod)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="CLIENT_SECRET_BASIC">Client Secret</option>
                <option value="PRIVATE_KEY_JWT">Private Key JWT</option>
                <option value="NONE">None (Public Client)</option>
              </select>
            </div>

            <div className="pt-4 border-t border-slate-100">
              {authMethod === 'CLIENT_SECRET_BASIC' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Client Secret</label>
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    placeholder="Enter the client secret..."
                  />
                </div>
              )}

              {authMethod === 'PRIVATE_KEY_JWT' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Private Key (PEM)</label>
                  <textarea
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    rows={8}
                    className="w-full font-mono text-xs rounded-lg border border-slate-300 px-4 py-2 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    placeholder="-----BEGIN PRIVATE KEY-----&#10;...&#10;-----END PRIVATE KEY-----"
                  />
                </div>
              )}
              
              {authMethod === 'NONE' && (
                <p className="text-sm text-slate-600 italic">No authentication credentials required.</p>
              )}
            </div>

            <button
              onClick={handleTestToken}
              disabled={isSending || !selectedClientId}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {grantType === 'authorization_code' ? (
                <><RefreshCw className="h-4 w-4" /> {isSending ? 'Sending...' : 'Start Auth Code Flow'}</>
              ) : (
                <><Play className="h-4 w-4 fill-current" /> {isSending ? 'Sending Request...' : 'Send Token Request'}</>
              )}
            </button>
          </div>
        </div>

        {/* Results Panel */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col h-full">
            <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Token Request</span>
            </div>
            <div className="p-4 bg-slate-900 text-slate-300 text-xs font-mono overflow-x-auto min-h-[150px]">
              {!requestData ? (
                <span className="text-slate-500 italic">No request sent yet.</span>
              ) : (
                <div>
                  <div className="text-green-400 font-bold mb-2">{requestData.method} {requestData.url}</div>
                  <div className="text-blue-300 mb-4">
                    {Object.entries(requestData.headers).map(([k, v]) => (
                      <div key={k}>{k}: {v as string}</div>
                    ))}
                  </div>
                  <div className="text-yellow-200 whitespace-pre-wrap break-all">
                    {new URLSearchParams(requestData.body).toString().replace(/&/g, '\n&')}
                  </div>
                </div>
              )}
            </div>
            
            <div className="bg-slate-50 px-4 py-2 border-y border-slate-200 flex justify-between items-center mt-auto">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Token Response</span>
              {responseData && responseData.status && (
                <span className={`px-2 py-0.5 rounded text-xs font-bold ${responseData.status >= 200 && responseData.status < 300 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {responseData.status} {responseData.statusText}
                </span>
              )}
            </div>
            <div className="p-4 bg-slate-900 text-slate-300 text-xs font-mono overflow-x-auto min-h-[250px]">
              {!responseData ? (
                <span className="text-slate-500 italic">Waiting for response...</span>
              ) : responseData.error ? (
                <div className="text-red-400">Error: {responseData.error}</div>
              ) : (
                <pre className={responseData.status >= 400 ? 'text-red-300' : 'text-green-300'}>
                  {JSON.stringify(responseData.data, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
