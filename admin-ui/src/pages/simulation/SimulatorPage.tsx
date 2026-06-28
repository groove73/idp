import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '../../api/clients';
import { Play, CheckCircle2, Circle, ArrowRight, Server, Key, KeyRound, ArrowDown } from 'lucide-react';
import type { TokenAuthMethod } from '../../types/client';

// PKCE Utilities
const generateRandomString = (length = 43) => {
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  return Array.from(array, dec => ('0' + dec.toString(16)).substr(-2)).join('').substring(0, length);
};

const base64UrlEncode = (str: string) => btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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
  for (let i = 0; i < binaryDerString.length; i++) { bytes[i] = binaryDerString.charCodeAt(i); }
  return window.crypto.subtle.importKey("pkcs8", binaryDer, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["sign"]);
};

export default function SimulatorPage() {
  const { data: clientsData } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsApi.getClients(0, 100),
  });

  const [currentStep, setCurrentStep] = useState(1);
  const [grantType, setGrantType] = useState('authorization_code');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [authMethod, setAuthMethod] = useState<TokenAuthMethod>('CLIENT_SECRET_BASIC');
  const [clientSecret, setClientSecret] = useState('');
  const [privateKey, setPrivateKey] = useState('');

  // PKCE State
  const [stateParam, setStateParam] = useState('');
  const [codeVerifier, setCodeVerifier] = useState('');
  const [codeChallenge, setCodeChallenge] = useState('');
  const [authUrl, setAuthUrl] = useState('');
  
  // Received State
  const [authCode, setAuthCode] = useState('');
  const [clientAssertion, setClientAssertion] = useState('');
  const [tokenRequestPayload, setTokenRequestPayload] = useState<any>(null);
  const [tokenResponse, setTokenResponse] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedClient = clientsData?.content?.find(c => c.clientId === selectedClientId);

  // Restore State from Redirect
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const code = searchParams.get('code');
    const returnedState = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      setErrorMsg(`Auth Error: ${error} - ${searchParams.get('error_description') || ''}`);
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
      const savedGrant = localStorage.getItem('sim_grant_type');

      window.history.replaceState({}, document.title, window.location.pathname);

      if (returnedState !== savedState) {
        setErrorMsg('State mismatch error. Request aborted.');
        return;
      }

      if (savedClientId) setSelectedClientId(savedClientId);
      if (savedAuthMethod) setAuthMethod(savedAuthMethod);
      if (savedSecret) setClientSecret(savedSecret);
      if (savedPk) setPrivateKey(savedPk);
      if (savedGrant) setGrantType(savedGrant);
      
      setStateParam(returnedState || '');
      setCodeVerifier(verifier || '');
      setAuthCode(code);
      
      // Fast forward to Step 3
      setCurrentStep(3);

      // Cleanup
      localStorage.removeItem('sim_state');
      localStorage.removeItem('sim_verifier');
      localStorage.removeItem('sim_client_id');
      localStorage.removeItem('sim_auth_method');
      localStorage.removeItem('sim_client_secret');
      localStorage.removeItem('sim_private_key');
      localStorage.removeItem('sim_grant_type');
    }
  }, []);

  const generateClientAssertionJWT = async (clientId: string, privateKeyPem: string, jwksStr?: string) => {
    if (!privateKeyPem) throw new Error("Private Key is required");
    const key = await importPrivateKey(privateKeyPem);
    let kid = undefined;
    if (jwksStr) {
      try {
        const jwksJson = JSON.parse(jwksStr);
        if (jwksJson.keys && jwksJson.keys.length > 0) kid = jwksJson.keys[0].kid;
      } catch (e) {}
    }
    const header = { alg: "RS256", typ: "JWT", ...(kid ? { kid } : {}) };
    const payload = {
      iss: clientId, sub: clientId, aud: "https://localhost:8443/auth/token",
      exp: Math.floor(Date.now() / 1000) + 300, iat: Math.floor(Date.now() / 1000), jti: Math.random().toString(36).substring(2)
    };
    const dataToSign = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
    const signatureBuffer = await window.crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(dataToSign));
    return `${dataToSign}.${base64UrlEncodeBuffer(signatureBuffer)}`;
  };

  const handleNextStep1 = async () => {
    if (!selectedClientId) {
      alert("Please select a client.");
      return;
    }
    
    if (grantType === 'authorization_code') {
      const verifier = generateRandomString();
      const challenge = await generateCodeChallenge(verifier);
      const state = generateRandomString(16);
      
      setCodeVerifier(verifier);
      setCodeChallenge(challenge);
      setStateParam(state);
      
      const redirectUri = encodeURIComponent(`${window.location.origin}/simulation`);
      const url = `/authorize?response_type=code&client_id=${selectedClientId}&redirect_uri=${redirectUri}&scope=openid profile email&state=${state}&code_challenge=${challenge}&code_challenge_method=S256`;
      setAuthUrl(url);
      setCurrentStep(2);
    } else {
      // Client Credentials Prep
      if (authMethod === 'PRIVATE_KEY_JWT') {
        try {
          const assertion = await generateClientAssertionJWT(selectedClientId, privateKey, selectedClient?.jwks);
          setClientAssertion(assertion);
          setCurrentStep(2);
        } catch (e: any) {
          setErrorMsg(e.message);
        }
      } else {
        // Direct to Step 3 for Basic/None
        prepareTokenRequest();
        setCurrentStep(3);
      }
    }
  };

  const executeRedirect = () => {
    localStorage.setItem('sim_state', stateParam);
    localStorage.setItem('sim_verifier', codeVerifier);
    localStorage.setItem('sim_client_id', selectedClientId);
    localStorage.setItem('sim_auth_method', authMethod);
    if (clientSecret) localStorage.setItem('sim_client_secret', clientSecret);
    if (privateKey) localStorage.setItem('sim_private_key', privateKey);
    localStorage.setItem('sim_grant_type', grantType);

    window.location.href = authUrl;
  };

  const prepareTokenRequest = async () => {
    const url = '/auth/token';
    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
    const bodyParams = new URLSearchParams();
    
    bodyParams.append('grant_type', grantType);

    if (grantType === 'authorization_code') {
      bodyParams.append('code', authCode);
      bodyParams.append('redirect_uri', `${window.location.origin}/simulation`);
      bodyParams.append('code_verifier', codeVerifier);
    } else {
      bodyParams.append('scope', 'client'); // M2M default
    }

    if (authMethod === 'CLIENT_SECRET_BASIC') {
      if (clientSecret) {
          headers['Authorization'] = `Basic ${btoa(`${selectedClientId}:${clientSecret}`)}`;
      } else {
          bodyParams.append('client_id', selectedClientId);
      }
    } else if (authMethod === 'PRIVATE_KEY_JWT') {
      let assertion = clientAssertion;
      if (!assertion) {
        assertion = await generateClientAssertionJWT(selectedClientId, privateKey, selectedClient?.jwks);
      }
      bodyParams.append('client_id', selectedClientId);
      bodyParams.append('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
      bodyParams.append('client_assertion', assertion);
    } else if (authMethod === 'NONE') {
      bodyParams.append('client_id', selectedClientId);
    }

    setTokenRequestPayload({ url, method: 'POST', headers, body: Object.fromEntries(bodyParams.entries()) });
  };

  const executeTokenRequest = async () => {
    setIsSending(true);
    setErrorMsg('');
    try {
      const bodyParams = new URLSearchParams();
      Object.entries(tokenRequestPayload.body).forEach(([k, v]) => bodyParams.append(k, v as string));
      const reqBody = bodyParams.toString();

      const response = await fetch(tokenRequestPayload.url, {
        method: tokenRequestPayload.method,
        headers: tokenRequestPayload.headers,
        body: reqBody
      });
      
      const contentType = response.headers.get('content-type');
      let data = contentType && contentType.includes('application/json') ? await response.json() : await response.text();
      setTokenResponse({ status: response.status, statusText: response.statusText, data });
      setCurrentStep(grantType === 'authorization_code' ? 5 : 4);
    } catch (e: any) {
      setErrorMsg(e.message || 'Unknown error occurred');
    } finally {
      setIsSending(false);
    }
  };

  const resetFlow = () => {
    setCurrentStep(1);
    setAuthCode('');
    setCodeVerifier('');
    setCodeChallenge('');
    setStateParam('');
    setAuthUrl('');
    setClientAssertion('');
    setTokenRequestPayload(null);
    setTokenResponse(null);
    setErrorMsg('');
  };

  // --- Step Rendering Helpers ---
  const StepIcon = ({ stepNum }: { stepNum: number }) => {
    if (currentStep > stepNum) return <CheckCircle2 className="h-6 w-6 text-green-500 fill-green-50" />;
    if (currentStep === stepNum) return <div className="h-6 w-6 rounded-full bg-primary-600 text-white flex items-center justify-center text-xs font-bold ring-4 ring-primary-100">{stepNum}</div>;
    return <Circle className="h-6 w-6 text-slate-300" />;
  };

  const StepLine = ({ active }: { active: boolean }) => (
    <div className={`w-0.5 h-full absolute left-3 top-6 -ml-px ${active ? 'bg-primary-600' : 'bg-slate-200'}`} style={{ height: 'calc(100% + 2rem)' }} />
  );

  return (
    <div className="max-w-4xl mx-auto pb-24">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">OAuth 2.0 Flow Simulator</h1>
        <p className="text-slate-500 mt-2">Visualize and execute standard OAuth 2.0 flows step-by-step to understand how authentication works under the hood.</p>
      </div>

      {errorMsg && (
        <div className="mb-8 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200 flex items-start gap-3">
          <Server className="h-5 w-5 mt-0.5 shrink-0" />
          <div className="text-sm">{errorMsg}</div>
        </div>
      )}

      <div className="space-y-12 relative">
        {/* Step 1: Configuration */}
        <div className="relative">
          <StepLine active={currentStep > 1} />
          <div className="flex gap-6">
            <div className="relative z-10 bg-slate-50 py-1"><StepIcon stepNum={1} /></div>
            <div className={`flex-1 rounded-2xl border ${currentStep === 1 ? 'border-primary-500 shadow-md bg-white' : 'border-slate-200 bg-slate-50 opacity-70'} overflow-hidden transition-all duration-300`}>
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-slate-900">Step 1: Simulator Configuration</h2>
                {currentStep > 1 && <button onClick={resetFlow} className="text-xs font-medium text-primary-600 hover:underline">Edit</button>}
              </div>
              <div className="p-6 space-y-6">
                {currentStep === 1 ? (
                  <>
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Target OAuth Client</label>
                        <select value={selectedClientId} onChange={(e) => {
                          setSelectedClientId(e.target.value);
                          const client = clientsData?.content?.find(c => c.clientId === e.target.value);
                          if (client) {
                            const method = client.tokenAuthMethod as TokenAuthMethod || 'CLIENT_SECRET_BASIC';
                            setAuthMethod(method);
                            if (method === 'NONE') {
                              setGrantType('authorization_code');
                            } else if (client.grantTypes && client.grantTypes.length > 0) {
                              setGrantType(client.grantTypes[0]);
                            }
                          }
                        }} className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                          <option value="">-- Select a Client --</option>
                          {clientsData?.content?.map(c => <option key={c.clientId} value={c.clientId}>{c.clientName} ({c.clientId})</option>)}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Client Authentication Method</label>
                        <select value={authMethod} onChange={(e) => {
                          const method = e.target.value as TokenAuthMethod;
                          setAuthMethod(method);
                          if (method === 'NONE') {
                            setGrantType('authorization_code');
                          }
                        }} className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                          <option value="CLIENT_SECRET_BASIC">Client Secret (Basic Auth)</option>
                          <option value="PRIVATE_KEY_JWT">Private Key JWT</option>
                          <option value="NONE">None (Public Client)</option>
                        </select>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Grant Type (Flow)</label>
                        {authMethod === 'NONE' ? (
                          <div className="text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg px-4 py-2.5">
                            Authorization Code (with PKCE)
                            <span className="block text-xs font-normal text-indigo-600 mt-1">
                              * Public clients (Auth Method: None) are restricted to Authorization Code with PKCE (OAuth 2.1 best practice).
                            </span>
                          </div>
                        ) : (
                          <select value={grantType} onChange={(e) => setGrantType(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                            <option value="authorization_code">Authorization Code</option>
                            <option value="client_credentials">Client Credentials (M2M)</option>
                          </select>
                        )}
                      </div>
                      
                      {authMethod === 'CLIENT_SECRET_BASIC' && (
                        <div className="pt-2">
                          <label className="block text-xs font-medium text-slate-500 mb-1">Client Secret</label>
                          <input type="password" value={clientSecret} onChange={e => setClientSecret(e.target.value)} className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" placeholder="••••••••" />
                        </div>
                      )}
                      {authMethod === 'PRIVATE_KEY_JWT' && (
                        <div className="pt-2">
                          <label className="block text-xs font-medium text-slate-500 mb-1">Private Key (PEM)</label>
                          <textarea value={privateKey} onChange={e => setPrivateKey(e.target.value)} rows={4} className="w-full font-mono text-xs rounded-lg border border-slate-300 px-3 py-2 bg-white" placeholder="-----BEGIN PRIVATE KEY-----" />
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <button onClick={handleNextStep1} disabled={!selectedClientId} className="inline-flex items-center gap-2 bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors">
                        Proceed to {grantType === 'authorization_code' ? 'Authorization' : 'Token Exchange'} <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div><span className="block text-xs text-slate-500 mb-1">Flow</span><span className="font-medium text-slate-900">{grantType}</span></div>
                    <div><span className="block text-xs text-slate-500 mb-1">Client</span><span className="font-medium text-slate-900 font-mono text-xs">{selectedClientId}</span></div>
                    <div><span className="block text-xs text-slate-500 mb-1">Auth Method</span><span className="font-medium text-slate-900">{authMethod}</span></div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Step 2: Auth Code Flow -> Authorization Request OR Client Creds -> Prep */}
        {(grantType === 'authorization_code' || authMethod === 'PRIVATE_KEY_JWT') && (
          <div className="relative">
            <StepLine active={currentStep > 2} />
            <div className="flex gap-6">
              <div className="relative z-10 bg-slate-50 py-1"><StepIcon stepNum={2} /></div>
              <div className={`flex-1 rounded-2xl border ${currentStep === 2 ? 'border-primary-500 shadow-md bg-white' : 'border-slate-200 bg-slate-50 opacity-70'} overflow-hidden transition-all duration-300`}>
                <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
                  <h2 className="text-lg font-semibold text-slate-900">
                    {grantType === 'authorization_code' ? 'Step 2: Authorization Request (Browser Redirect)' : 'Step 2: Client Authentication Prep'}
                  </h2>
                </div>
                <div className="p-6">
                  {currentStep >= 2 && grantType === 'authorization_code' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-3 gap-4">
                        <div className="p-4 rounded-xl bg-blue-50 border border-blue-100">
                          <div className="text-xs font-semibold text-blue-700 mb-1 uppercase tracking-wider">code_verifier</div>
                          <div className="font-mono text-xs text-blue-900 break-all">{codeVerifier}</div>
                        </div>
                        <div className="p-4 rounded-xl bg-purple-50 border border-purple-100">
                          <div className="text-xs font-semibold text-purple-700 mb-1 uppercase tracking-wider">code_challenge (S256)</div>
                          <div className="font-mono text-xs text-purple-900 break-all">{codeChallenge}</div>
                        </div>
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
                          <div className="text-xs font-semibold text-emerald-700 mb-1 uppercase tracking-wider">state</div>
                          <div className="font-mono text-xs text-emerald-900 break-all">{stateParam}</div>
                        </div>
                      </div>
                      
                      <div>
                        <div className="text-sm font-medium text-slate-900 mb-2">Constructed Authorization URL:</div>
                        <div className="p-4 bg-slate-900 rounded-xl text-green-400 font-mono text-xs break-all leading-relaxed shadow-inner">
                          {authUrl}
                        </div>
                        <p className="mt-3 text-sm text-slate-500">When you click the button below, the simulator will redirect your entire browser to the Identity Provider's login page, passing the PKCE challenge and state in the URL.</p>
                      </div>

                      {currentStep === 2 && (
                        <div className="flex justify-end">
                          <button onClick={executeRedirect} className="inline-flex items-center gap-2 bg-indigo-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-indigo-700 transition-colors">
                            Execute Redirect to Login <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {currentStep >= 2 && grantType === 'client_credentials' && authMethod === 'PRIVATE_KEY_JWT' && (
                    <div className="space-y-6">
                      <p className="text-sm text-slate-600">To authenticate with `PRIVATE_KEY_JWT`, the client must generate a signed JWT (client_assertion) using its private key before calling the token endpoint.</p>
                      <div>
                        <div className="text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wider">Generated client_assertion (JWT)</div>
                        <div className="p-4 bg-slate-900 rounded-xl text-yellow-300 font-mono text-xs break-all leading-relaxed shadow-inner">
                          {clientAssertion}
                        </div>
                      </div>
                      {currentStep === 2 && (
                        <div className="flex justify-end">
                          <button onClick={() => { prepareTokenRequest(); setCurrentStep(3); }} className="inline-flex items-center gap-2 bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-700 transition-colors">
                            Next: Prepare Token Request <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Receive Auth Code OR Prepare Token Request */}
        <div className="relative">
          <StepLine active={currentStep > 3} />
          <div className="flex gap-6">
            <div className="relative z-10 bg-slate-50 py-1">
              <StepIcon stepNum={grantType === 'authorization_code' ? 3 : (authMethod === 'PRIVATE_KEY_JWT' ? 3 : 2)} />
            </div>
            <div className={`flex-1 rounded-2xl border ${currentStep === 3 || (currentStep === 2 && grantType === 'client_credentials' && authMethod !== 'PRIVATE_KEY_JWT') ? 'border-primary-500 shadow-md bg-white' : 'border-slate-200 bg-slate-50 opacity-70'} overflow-hidden transition-all duration-300`}>
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
                <h2 className="text-lg font-semibold text-slate-900">
                  {grantType === 'authorization_code' ? 'Step 3: Receive Authorization Code' : 'Step 3: Token Request Payload'}
                </h2>
              </div>
              <div className="p-6">
                {currentStep >= 3 && grantType === 'authorization_code' && (
                  <div className="space-y-6">
                    <div className="flex items-center gap-3 text-green-600 bg-green-50 p-4 rounded-xl border border-green-200">
                      <CheckCircle2 className="h-6 w-6 shrink-0" />
                      <div>
                        <div className="font-semibold text-sm">Successfully Returned from Identity Provider</div>
                        <div className="text-xs mt-1 text-green-700">The browser was redirected back to the Simulator with the `code` and `state`.</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-100">
                        <div className="text-xs font-semibold text-amber-700 mb-1 uppercase tracking-wider">Authorization Code</div>
                        <div className="font-mono text-xs text-amber-900 break-all">{authCode}</div>
                      </div>
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
                        <div className="text-xs font-semibold text-emerald-700 mb-1 uppercase tracking-wider">Returned State (Verified)</div>
                        <div className="font-mono text-xs text-emerald-900 break-all">{stateParam}</div>
                      </div>
                    </div>
                    {currentStep === 3 && (
                      <div className="flex justify-end">
                        <button onClick={() => { prepareTokenRequest(); setCurrentStep(4); }} className="inline-flex items-center gap-2 bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-700 transition-colors">
                          Next: Prepare Token Exchange <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
                
                {grantType === 'client_credentials' && (currentStep >= 3 || (currentStep >= 2 && authMethod !== 'PRIVATE_KEY_JWT')) && (
                  <div className="space-y-6">
                     <p className="text-sm text-slate-600">The following POST request will be sent to the `/auth/token` endpoint to exchange the credentials for an access token.</p>
                     
                     {tokenRequestPayload && (
                       <div className="rounded-xl overflow-hidden border border-slate-700 shadow-xl">
                         <div className="bg-slate-800 px-4 py-2 flex items-center gap-2 border-b border-slate-700">
                           <span className="px-2 py-0.5 rounded text-xs font-bold bg-green-500/20 text-green-400">POST</span>
                           <span className="font-mono text-sm text-slate-300">{tokenRequestPayload.url}</span>
                         </div>
                         <div className="bg-slate-900 p-4 font-mono text-xs text-slate-300 space-y-4">
                           <div>
                             <div className="text-slate-500 mb-1">// Headers</div>
                             {Object.entries(tokenRequestPayload.headers).map(([k, v]) => <div key={k}><span className="text-blue-400">{k}</span>: {v as string}</div>)}
                           </div>
                           <div>
                             <div className="text-slate-500 mb-1">// Form Body</div>
                             {Object.entries(tokenRequestPayload.body).map(([k, v]) => (
                               <div key={k} className="flex"><span className="text-yellow-300 w-40 shrink-0">{k}</span> <span className="text-slate-400">=</span> <span className="text-green-300 ml-2 break-all">{v as string}</span></div>
                             ))}
                           </div>
                         </div>
                       </div>
                     )}

                     {(currentStep === 3 || (currentStep === 2 && authMethod !== 'PRIVATE_KEY_JWT')) && (
                        <div className="flex justify-end">
                          <button onClick={executeTokenRequest} disabled={isSending} className="inline-flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50">
                            <Play className="h-4 w-4 fill-current" />
                            {isSending ? 'Sending POST Request...' : 'Execute Token Request'}
                          </button>
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Step 4: Token Request (Auth Code) OR Token Response (Client Creds) */}
        <div className="relative">
          <StepLine active={currentStep > 4} />
          <div className="flex gap-6">
            <div className="relative z-10 bg-slate-50 py-1">
              <StepIcon stepNum={grantType === 'authorization_code' ? 4 : (authMethod === 'PRIVATE_KEY_JWT' ? 4 : 3)} />
            </div>
            <div className={`flex-1 rounded-2xl border ${currentStep === 4 || (currentStep === 3 && grantType === 'client_credentials' && authMethod !== 'PRIVATE_KEY_JWT') ? 'border-primary-500 shadow-md bg-white' : 'border-slate-200 bg-slate-50 opacity-70'} overflow-hidden transition-all duration-300`}>
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
                <h2 className="text-lg font-semibold text-slate-900">
                  {grantType === 'authorization_code' ? 'Step 4: Token Exchange Request' : 'Step 4: Token Response'}
                </h2>
              </div>
              <div className="p-6">
                {currentStep >= 4 && grantType === 'authorization_code' && (
                  <div className="space-y-6">
                     <p className="text-sm text-slate-600">The simulator will now POST the `code` and the `code_verifier` to the Token endpoint to prove it was the original initiator of the flow.</p>
                     
                     {tokenRequestPayload && (
                       <div className="rounded-xl overflow-hidden border border-slate-700 shadow-xl">
                         <div className="bg-slate-800 px-4 py-2 flex items-center gap-2 border-b border-slate-700">
                           <span className="px-2 py-0.5 rounded text-xs font-bold bg-green-500/20 text-green-400">POST</span>
                           <span className="font-mono text-sm text-slate-300">{tokenRequestPayload.url}</span>
                         </div>
                         <div className="bg-slate-900 p-4 font-mono text-xs text-slate-300 space-y-4">
                           <div>
                             <div className="text-slate-500 mb-1">// Headers</div>
                             {Object.entries(tokenRequestPayload.headers).map(([k, v]) => <div key={k}><span className="text-blue-400">{k}</span>: {v as string}</div>)}
                           </div>
                           <div>
                             <div className="text-slate-500 mb-1">// Form Body</div>
                             {Object.entries(tokenRequestPayload.body).map(([k, v]) => (
                               <div key={k} className="flex"><span className="text-yellow-300 w-40 shrink-0">{k}</span> <span className="text-slate-400">=</span> <span className="text-green-300 ml-2 break-all">{v as string}</span></div>
                             ))}
                           </div>
                         </div>
                       </div>
                     )}

                     {currentStep === 4 && (
                        <div className="flex justify-end">
                          <button onClick={executeTokenRequest} disabled={isSending} className="inline-flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50">
                            <Play className="h-4 w-4 fill-current" />
                            {isSending ? 'Sending POST Request...' : 'Execute Token Request'}
                          </button>
                        </div>
                      )}
                  </div>
                )}

                {grantType === 'client_credentials' && (currentStep >= 4 || (currentStep >= 3 && authMethod !== 'PRIVATE_KEY_JWT')) && (
                  <div className="space-y-4">
                    {tokenResponse ? (
                      <div className="rounded-xl overflow-hidden border border-slate-700 shadow-xl">
                        <div className="bg-slate-800 px-4 py-2 flex items-center gap-3 border-b border-slate-700">
                          <span className={`px-2 py-0.5 rounded text-xs font-bold ${tokenResponse.status >= 200 && tokenResponse.status < 300 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                            {tokenResponse.status} {tokenResponse.statusText}
                          </span>
                          <span className="text-xs text-slate-400">Response Body</span>
                        </div>
                        <div className="bg-slate-900 p-4 font-mono text-xs text-slate-300 overflow-x-auto">
                          <pre className={tokenResponse.status >= 400 ? 'text-red-300' : 'text-green-300'}>
                            {JSON.stringify(tokenResponse.data, null, 2)}
                          </pre>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500 italic">Waiting for token response...</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Step 5: Token Response (Auth Code only) */}
        {grantType === 'authorization_code' && (
          <div className="relative">
            <div className="flex gap-6">
              <div className="relative z-10 bg-slate-50 py-1"><StepIcon stepNum={5} /></div>
              <div className={`flex-1 rounded-2xl border ${currentStep === 5 ? 'border-primary-500 shadow-md bg-white' : 'border-slate-200 bg-slate-50 opacity-70'} overflow-hidden transition-all duration-300`}>
                <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
                  <h2 className="text-lg font-semibold text-slate-900">Step 5: Token Response</h2>
                </div>
                <div className="p-6">
                  {currentStep >= 5 && (
                    <div className="space-y-4">
                      {tokenResponse ? (
                        <div className="rounded-xl overflow-hidden border border-slate-700 shadow-xl">
                          <div className="bg-slate-800 px-4 py-2 flex items-center gap-3 border-b border-slate-700">
                            <span className={`px-2 py-0.5 rounded text-xs font-bold ${tokenResponse.status >= 200 && tokenResponse.status < 300 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                              {tokenResponse.status} {tokenResponse.statusText}
                            </span>
                            <span className="text-xs text-slate-400">Response Body</span>
                          </div>
                          <div className="bg-slate-900 p-4 font-mono text-xs text-slate-300 overflow-x-auto">
                            <pre className={tokenResponse.status >= 400 ? 'text-red-300' : 'text-green-300'}>
                              {JSON.stringify(tokenResponse.data, null, 2)}
                            </pre>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">Waiting for token response...</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
