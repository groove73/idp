import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '../../api/clients';
import { usersApi } from '../../api/users';
import { Play, CheckCircle2, Circle, ArrowRight, Server, RefreshCw, Trash2, LogOut, KeyRound, Eye, EyeOff, AlertTriangle, RotateCcw } from 'lucide-react';
import type { TokenAuthMethod } from '../../types/client';

// Pure JS SHA-256 Fallback
const sha256Fallback = (str: string): ArrayBuffer => {
  const rightRotate = (value: number, amount: number) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  let ascii = str;
  const asciiLength = ascii.length;
  
  ascii += '\x80';
  while ((ascii.length % 64) !== 56) ascii += '\x00';
  
  const words: number[] = [];
  for (let i = 0; i < ascii.length; i++) {
    const charCode = ascii.charCodeAt(i);
    const wordIndex = i >> 2;
    words[wordIndex] = (words[wordIndex] || 0) | (charCode << ((3 - (i % 4)) * 8));
  }
  
  words[words.length] = ((asciiLength * 8) / maxWord) | 0;
  words[words.length] = (asciiLength * 8);

  for (let j = 0; j < words.length; j += 16) {
    const w = words.slice(j, j + 16);
    const oldH = [...h];
    
    for (let i = 0; i < 64; i++) {
      let wItem = w[i];
      if (i >= 16) {
        const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        wItem = w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      
      const ch = (h[4] & h[5]) ^ (~h[4] & h[6]);
      const maj = (h[0] & h[1]) ^ (h[0] & h[2]) ^ (h[1] & h[2]);
      const a = (rightRotate(h[0], 2) ^ rightRotate(h[0], 13) ^ rightRotate(h[0], 22)) | 0;
      const e = (rightRotate(h[4], 6) ^ rightRotate(h[4], 11) ^ rightRotate(h[4], 25)) | 0;
      const temp1 = (h[7] + e + ch + k[i] + wItem) | 0;
      const temp2 = (a + maj) | 0;
      
      h[7] = h[6];
      h[6] = h[5];
      h[5] = h[4];
      h[4] = (h[3] + temp1) | 0;
      h[3] = h[2];
      h[2] = h[1];
      h[1] = h[0];
      h[0] = (temp1 + temp2) | 0;
    }
    
    for (let i = 0; i < 8; i++) {
      h[i] = (h[i] + oldH[i]) | 0;
    }
  }

  const buffer = new ArrayBuffer(32);
  const view = new DataView(buffer);
  for (let i = 0; i < 8; i++) {
    view.setInt32(i * 4, h[i]);
  }
  return buffer;
};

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
  if (!window.crypto || !window.crypto.subtle) {
    console.warn("Subtle crypto not available. Using JS fallback.");
    const hash = sha256Fallback(verifier);
    return base64UrlEncodeBuffer(hash);
  }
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

// JWT Parser Utility
const parseJwt = (token: string) => {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const header = JSON.parse(atob(parts[0].replace(/-/g, '+').replace(/_/g, '/')));
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return { header, payload };
  } catch (e) {
    return null;
  }
};

// JWT Decoder component
function JwtDecoder({ jwt, label }: { jwt: string; label?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const parsed = useMemo(() => parseJwt(jwt), [jwt]);

  if (!parsed) return null;

  return (
    <div className="mt-3 text-xs bg-slate-900 border border-slate-700/50 rounded-xl p-3 shadow-inner">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-300 font-mono text-[11px]">{label || 'JWT Token'}</span>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded text-[11px] font-medium border border-slate-700 transition-colors"
        >
          {isOpen ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          {isOpen ? 'Hide Plaintext' : 'Decode JWT'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-3 grid grid-cols-2 gap-4 border-t border-slate-800 pt-3 font-mono text-[11px] text-slate-300">
          <div>
            <div className="text-red-400 font-bold mb-1">// Header</div>
            <pre className="overflow-x-auto text-red-300 leading-relaxed">{JSON.stringify(parsed.header, null, 2)}</pre>
          </div>
          <div>
            <div className="text-blue-400 font-bold mb-1">// Payload</div>
            <pre className="overflow-x-auto text-blue-300 leading-relaxed">{JSON.stringify(parsed.payload, null, 2)}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SimulatorPage() {
  const { data: clientsData } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsApi.getClients(0, 100),
  });

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.getUsers(0, 100),
  });

  // Active Tab: NONE | CLIENT_SECRET_BASIC | PRIVATE_KEY_JWT
  const [activeTab, setActiveTab] = useState<TokenAuthMethod>('NONE');

  const [currentStep, setCurrentStep] = useState(1);
  const [grantType, setGrantType] = useState('authorization_code');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [privateKey, setPrivateKey] = useState('');

  // Inline User Credentials
  const [selectedUserEmail, setSelectedUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [loginError, setLoginError] = useState('');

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

  // Lifecycle Action Logs
  const [lifecycleRequest, setLifecycleRequest] = useState<any>(null);
  const [lifecycleResponse, setLifecycleResponse] = useState<any>(null);
  const [isLifecycleSending, setIsLifecycleSending] = useState(false);

  // Filter clients by active tab auth method
  const filteredClients = useMemo(() => {
    return clientsData?.content?.filter(c => c.tokenAuthMethod === activeTab) || [];
  }, [clientsData, activeTab]);

  const selectedClient = clientsData?.content?.find(c => c.clientId === selectedClientId);

  const availableGrants = useMemo(() => {
    const clientGrants = selectedClient?.grantTypes || ['authorization_code', 'client_credentials'];
    return clientGrants.filter(gt => {
      if (activeTab === 'NONE' && gt === 'client_credentials') return false;
      return gt === 'authorization_code' || gt === 'client_credentials';
    });
  }, [selectedClient, activeTab]);

  // Dynamic scenario steps based on activeTab and grantType
  const steps = useMemo(() => {
    if (grantType === 'authorization_code') {
      return [
        { id: 1, key: 'config', label: `Step 1: Simulator Configuration (${activeTab})` },
        { id: 2, key: 'login', label: 'Step 2: User Authentication (SSO Login)' },
        { id: 3, key: 'code', label: 'Step 3: Client Authorization (Receive Code)' },
        { id: 4, key: 'token_req', label: 'Step 4: Token Exchange Request' },
        { id: 5, key: 'token_res', label: 'Step 5: Token Response' }
      ];
    } else {
      // client_credentials
      if (activeTab === 'PRIVATE_KEY_JWT') {
        return [
          { id: 1, key: 'config', label: `Step 1: Simulator Configuration (${activeTab})` },
          { id: 2, key: 'client_assertion', label: 'Step 2: Client Authentication Prep (JWT Assertion)' },
          { id: 3, key: 'token_req', label: 'Step 3: Token Request' },
          { id: 4, key: 'token_res', label: 'Step 4: Token Response' }
        ];
      } else {
        // CLIENT_SECRET_BASIC
        return [
          { id: 1, key: 'config', label: `Step 1: Simulator Configuration (${activeTab})` },
          { id: 2, key: 'token_req', label: 'Step 2: Token Exchange Request' },
          { id: 3, key: 'token_res', label: 'Step 3: Token Response' }
        ];
      }
    }
  }, [grantType, activeTab]);

  // Sync client selection when tab changes
  useEffect(() => {
    setSelectedClientId('');
    setClientSecret('');
    setPrivateKey('');
    resetFlow();
  }, [activeTab]);

  // Sync default grant types
  useEffect(() => {
    if (availableGrants.length > 0 && !availableGrants.includes(grantType)) {
      setGrantType(availableGrants[0]);
    }
  }, [availableGrants, grantType]);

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

      if (savedAuthMethod) setActiveTab(savedAuthMethod);
      if (savedClientId) setSelectedClientId(savedClientId);
      if (savedSecret) setClientSecret(savedSecret);
      if (savedPk) setPrivateKey(savedPk);
      if (savedGrant) setGrantType(savedGrant);
      
      setStateParam(returnedState || '');
      setCodeVerifier(verifier || '');
      setAuthCode(code);
      
      // Fast forward to Step 3 (Client Authorization step in Auth Code flow)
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
    setErrorMsg('');
    
    try {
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
        if (activeTab === 'PRIVATE_KEY_JWT') {
          const assertion = await generateClientAssertionJWT(selectedClientId, privateKey, selectedClient?.jwks);
          setClientAssertion(assertion);
          setCurrentStep(2);
        } else {
          // CLIENT_SECRET_BASIC immediately goes to step 2 (Token Exchange Request)
          prepareTokenRequest();
          setCurrentStep(2);
        }
      }
    } catch (e: any) {
      setErrorMsg(`Failed to initialize configuration: ${e.message || e}`);
    }
  };

  const executeRedirect = () => {
    localStorage.setItem('sim_state', stateParam);
    localStorage.setItem('sim_verifier', codeVerifier);
    localStorage.setItem('sim_client_id', selectedClientId);
    localStorage.setItem('sim_auth_method', activeTab);
    if (clientSecret) localStorage.setItem('sim_client_secret', clientSecret);
    if (privateKey) localStorage.setItem('sim_private_key', privateKey);
    localStorage.setItem('sim_grant_type', grantType);

    window.location.href = authUrl;
  };

  // Perform inline Login POST to receive code without leaving page
  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserEmail || !userPassword) {
      alert("Please select a user and enter password.");
      return;
    }
    setIsAuthorizing(true);
    setLoginError('');
    setErrorMsg('');
    try {
      const bodyParams = new URLSearchParams();
      bodyParams.append('email', selectedUserEmail);
      bodyParams.append('password', userPassword);
      bodyParams.append('client_id', selectedClientId);
      bodyParams.append('redirect_uri', `${window.location.origin}/simulation`);
      bodyParams.append('scope', 'openid profile email');
      bodyParams.append('state', stateParam);
      bodyParams.append('code_challenge', codeChallenge);

      const response = await fetch('/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: bodyParams.toString()
      });

      if (response.status >= 400) {
        setLoginError(`Authentication failed (HTTP ${response.status} ${response.statusText}). Please verify credentials.`);
        return;
      }

      const finalUrl = response.url;
      const urlObj = new URL(finalUrl);
      const code = urlObj.searchParams.get('code');
      const returnedState = urlObj.searchParams.get('state');

      if (returnedState !== stateParam) {
        setLoginError('Security state mismatch. Request hijacked or invalid.');
        return;
      }

      if (code) {
        setAuthCode(code);
        setCurrentStep(3);
      } else {
        setLoginError('Authentication succeeded, but the authorization code was not returned.');
      }
    } catch (e: any) {
      setLoginError(`Connection error: ${e.message || 'Identity Provider server is offline.'}`);
    } finally {
      setIsAuthorizing(false);
    }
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

    if (activeTab === 'CLIENT_SECRET_BASIC') {
      if (clientSecret) {
          headers['Authorization'] = `Basic ${btoa(`${selectedClientId}:${clientSecret}`)}`;
      } else {
          bodyParams.append('client_id', selectedClientId);
      }
    } else if (activeTab === 'PRIVATE_KEY_JWT') {
      let assertion = clientAssertion;
      if (!assertion) {
        assertion = await generateClientAssertionJWT(selectedClientId, privateKey, selectedClient?.jwks);
      }
      bodyParams.append('client_id', selectedClientId);
      bodyParams.append('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
      bodyParams.append('client_assertion', assertion);
    } else if (activeTab === 'NONE') {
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
      
      // Determine final step based on scenario
      const finalStep = steps.length;
      setCurrentStep(finalStep);
    } catch (e: any) {
      setErrorMsg(e.message || 'Unknown error occurred');
    } finally {
      setIsSending(false);
    }
  };

  // --- Advanced Token Lifecycle Actions ---
  
  const handleRefreshToken = async () => {
    if (!tokenResponse?.data?.refresh_token) return;
    setIsLifecycleSending(true);
    setLifecycleRequest(null);
    setLifecycleResponse(null);

    try {
      const url = '/auth/token';
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
      const bodyParams = new URLSearchParams();

      bodyParams.append('grant_type', 'refresh_token');
      bodyParams.append('refresh_token', tokenResponse.data.refresh_token);

      if (activeTab === 'CLIENT_SECRET_BASIC') {
        if (clientSecret) {
          headers['Authorization'] = `Basic ${btoa(`${selectedClientId}:${clientSecret}`)}`;
        } else {
          bodyParams.append('client_id', selectedClientId);
        }
      } else if (activeTab === 'PRIVATE_KEY_JWT') {
        const assertion = await generateClientAssertionJWT(selectedClientId, privateKey, selectedClient?.jwks);
        bodyParams.append('client_id', selectedClientId);
        bodyParams.append('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
        bodyParams.append('client_assertion', assertion);
      } else if (activeTab === 'NONE') {
        bodyParams.append('client_id', selectedClientId);
      }

      setLifecycleRequest({ url, method: 'POST', headers, body: Object.fromEntries(bodyParams.entries()) });

      const response = await fetch(url, { method: 'POST', headers, body: bodyParams.toString() });
      const contentType = response.headers.get('content-type');
      let data = contentType && contentType.includes('application/json') ? await response.json() : await response.text();
      
      setLifecycleResponse({ action: 'Refresh Token', status: response.status, statusText: response.statusText, data });
      
      if (response.status === 200 && data.access_token) {
        setTokenResponse((prev: any) => ({
          ...prev,
          data: {
            ...prev.data,
            access_token: data.access_token,
            refresh_token: data.refresh_token || prev.data.refresh_token,
            expires_in: data.expires_in
          }
        }));
      }
    } catch (e: any) {
      setLifecycleResponse({ error: e.message || 'Refresh failed' });
    } finally {
      setIsLifecycleSending(false);
    }
  };

  const handleRevokeToken = async (type: 'access' | 'refresh') => {
    const token = type === 'access' ? tokenResponse?.data?.access_token : tokenResponse?.data?.refresh_token;
    if (!token) return;
    setIsLifecycleSending(true);
    setLifecycleRequest(null);
    setLifecycleResponse(null);

    try {
      const url = '/auth/token/revoke';
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
      const bodyParams = new URLSearchParams();

      bodyParams.append('token', token);
      bodyParams.append('token_type_hint', type === 'access' ? 'access_token' : 'refresh_token');

      if (activeTab === 'CLIENT_SECRET_BASIC' && clientSecret) {
        headers['Authorization'] = `Basic ${btoa(`${selectedClientId}:${clientSecret}`)}`;
      }

      setLifecycleRequest({ url, method: 'POST', headers, body: Object.fromEntries(bodyParams.entries()) });

      const response = await fetch(url, { method: 'POST', headers, body: bodyParams.toString() });
      const contentType = response.headers.get('content-type');
      let data = contentType && contentType.includes('application/json') ? await response.json() : await response.text();

      setLifecycleResponse({ action: `Revoke ${type.toUpperCase()} Token`, status: response.status, statusText: response.statusText, data });
      
      if (response.status === 200) {
        setTokenResponse((prev: any) => {
          const newData = { ...prev.data };
          if (type === 'access') delete newData.access_token;
          if (type === 'refresh') delete newData.refresh_token;
          return { ...prev, data: newData };
        });
      }
    } catch (e: any) {
      setLifecycleResponse({ error: e.message || 'Revocation failed' });
    } finally {
      setIsLifecycleSending(false);
    }
  };

  const handleSsoLogout = () => {
    const redirectUri = encodeURIComponent(`${window.location.origin}/simulation`);
    window.location.href = `/logout?redirect_uri=${redirectUri}`;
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
    setLifecycleRequest(null);
    setLifecycleResponse(null);
    setSelectedUserEmail('');
    setUserPassword('');
    setLoginError('');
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
      {/* Page Header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">OAuth 2.0 Flow Simulator</h1>
          <p className="text-slate-500 mt-2">Test and visualize the complete token lifecycle including user authorization, basic & private key authentication, token refresh, and SSO logout.</p>
        </div>
        
        {/* Global Toolbar */}
        <div className="flex items-center gap-2 bg-slate-100/80 backdrop-blur-md p-1.5 rounded-xl border border-slate-200/60 shadow-sm shrink-0">
          <button
            onClick={resetFlow}
            className="inline-flex items-center gap-1.5 text-xs text-slate-700 hover:text-slate-900 font-semibold px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition-all duration-200 whitespace-nowrap active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" /> Start Over
          </button>
          <button
            onClick={handleSsoLogout}
            className="inline-flex items-center gap-1.5 text-xs text-rose-700 hover:text-rose-800 font-semibold px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100/80 border border-rose-200/60 transition-all duration-200 whitespace-nowrap active:scale-95"
          >
            <LogOut className="h-3.5 w-3.5 text-rose-500" /> Force SSO Logout
          </button>
        </div>
      </div>

      {/* 3 Tabs for Client Authentication Methods */}
      <div className="flex border-b border-slate-200 mb-8 bg-white rounded-t-xl overflow-hidden shadow-sm">
        {(['NONE', 'CLIENT_SECRET_BASIC', 'PRIVATE_KEY_JWT'] as TokenAuthMethod[]).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-4 text-center font-medium text-sm border-b-2 transition-all ${
              activeTab === tab 
                ? 'border-primary-600 text-primary-600 bg-primary-50/50' 
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab === 'NONE' ? 'None (Public Client)' : tab === 'CLIENT_SECRET_BASIC' ? 'Client Secret (Basic Auth)' : 'Private Key JWT'}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="mb-8 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200 flex items-start gap-3">
          <Server className="h-5 w-5 mt-0.5 shrink-0" />
          <div className="text-sm">{errorMsg}</div>
        </div>
      )}

      <div className="space-y-12 relative">
        
        {/* Render Dynamic Steps */}
        {steps.map((step, idx) => {
          const stepNum = idx + 1;
          const isLast = stepNum === steps.length;
          
          return (
            <div key={step.key} className="relative">
              {!isLast && <StepLine active={currentStep > stepNum} />}
              <div className="flex gap-6">
                <div className="relative z-10 bg-slate-50 py-1"><StepIcon stepNum={stepNum} /></div>
                <div className={`flex-1 rounded-2xl border ${currentStep === stepNum ? 'border-primary-500 shadow-md bg-white' : 'border-slate-200 bg-slate-50 opacity-70'} overflow-hidden transition-all duration-300`}>
                  
                  {/* Step Title Header */}
                  <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-slate-900">{step.label}</h2>
                    {stepNum === 1 && currentStep > 1 && (
                      <button onClick={resetFlow} className="text-xs font-medium text-primary-600 hover:underline">Edit</button>
                    )}
                  </div>

                  <div className="p-6">
                    {/* STEP 1: CONFIGURATION */}
                    {step.key === 'config' && (
                      <div className="space-y-6">
                        {currentStep === 1 ? (
                          <>
                            <div className="grid grid-cols-2 gap-6">
                              <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Target OAuth Client</label>
                                <select value={selectedClientId} onChange={(e) => {
                                  setSelectedClientId(e.target.value);
                                }} className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                                  <option value="">-- Select a Client --</option>
                                  {filteredClients.map(c => (
                                    <option key={c.clientId} value={c.clientId}>
                                      {c.clientName} {c.email ? `(${c.email})` : ''} [{c.grantTypes?.join(', ') || ''}]
                                    </option>
                                  ))}
                                </select>
                                {filteredClients.length === 0 && (
                                  <p className="mt-1 text-xs text-red-500">No clients configured with {activeTab} in DB.</p>
                                )}
                              </div>

                              <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Grant Type (Flow)</label>
                                {availableGrants.length === 1 ? (
                                  <div className="text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg px-4 py-2.5">
                                    {availableGrants[0] === 'authorization_code' ? 'Authorization Code (with PKCE)' : 'Client Credentials (M2M)'}
                                    {activeTab === 'NONE' && availableGrants[0] === 'authorization_code' && (
                                      <span className="block text-xs font-normal text-indigo-600 mt-1">
                                        * Public clients are restricted to Authorization Code with PKCE (OAuth 2.1 best practice).
                                      </span>
                                    )}
                                  </div>
                                ) : availableGrants.length > 1 ? (
                                  <select value={grantType} onChange={(e) => setGrantType(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm focus:ring-1 focus:ring-primary-500 focus:border-primary-500">
                                    {availableGrants.map(gt => (
                                      <option key={gt} value={gt}>
                                        {gt === 'authorization_code' ? 'Authorization Code' : 'Client Credentials (M2M)'}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                                    No compatible grant types available.
                                  </div>
                                )}
                              </div>
                            </div>

                            {activeTab !== 'NONE' && (
                              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                                {activeTab === 'CLIENT_SECRET_BASIC' && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Client Secret</label>
                                    <input type="password" value={clientSecret} onChange={e => setClientSecret(e.target.value)} className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" placeholder="••••••••" />
                                  </div>
                                )}
                                {activeTab === 'PRIVATE_KEY_JWT' && (
                                  <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Private Key (PEM)</label>
                                    <textarea value={privateKey} onChange={e => setPrivateKey(e.target.value)} rows={4} className="w-full font-mono text-xs rounded-lg border border-slate-300 px-3 py-2 bg-white" placeholder="-----BEGIN PRIVATE KEY-----" />
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="flex justify-end">
                              <button onClick={handleNextStep1} disabled={!selectedClientId} className="inline-flex items-center gap-2 bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors">
                                Proceed to Next Step <ArrowRight className="h-4 w-4" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="grid grid-cols-3 gap-4 text-sm">
                            <div><span className="block text-xs text-slate-500 mb-1">Flow</span><span className="font-medium text-slate-900">{grantType}</span></div>
                            <div>
                              <span className="block text-xs text-slate-500 mb-1">Client</span>
                              <span className="font-medium text-slate-900 text-xs">
                                {selectedClient?.clientName} {selectedClient?.email ? `(${selectedClient.email})` : ''}
                              </span>
                            </div>
                            <div><span className="block text-xs text-slate-500 mb-1">Auth Method</span><span className="font-medium text-slate-900">{activeTab}</span></div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* STEP 2: USER LOGIN (Auth Code Flow only) */}
                    {step.key === 'login' && (
                      <div className="space-y-6">
                        {loginError && (
                          <div className="p-4 rounded-xl bg-red-50 text-red-700 border border-red-200 flex items-start gap-3">
                            <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
                            <div className="text-xs font-semibold">{loginError}</div>
                          </div>
                        )}

                        {currentStep === 2 ? (
                          <div className="space-y-4">
                            <p className="text-sm text-slate-600">The user must authenticate with their credentials to establish a central Single Sign-On (SSO) session on the Identity Provider server.</p>
                            <form onSubmit={handleInlineLogin} className="p-5 border border-indigo-100 rounded-xl bg-indigo-50/50 space-y-4 max-w-md">
                              <h3 className="font-semibold text-sm text-indigo-950 flex items-center gap-2">
                                <KeyRound className="h-4 w-4 text-indigo-600" /> Inline User Login (Authentication Server)
                              </h3>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Select User Account</label>
                                <select
                                  value={selectedUserEmail}
                                  onChange={(e) => setSelectedUserEmail(e.target.value)}
                                  className="w-full bg-white rounded-lg border border-slate-300 px-3 py-2 text-xs focus:ring-1 focus:ring-primary-500"
                                  required
                                >
                                  <option value="">-- Select a User --</option>
                                  {usersData?.content?.map(u => <option key={u.id} value={u.email}>{u.email}</option>)}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">User Password</label>
                                <input
                                  type="password"
                                  value={userPassword}
                                  onChange={(e) => setUserPassword(e.target.value)}
                                  className="w-full bg-white rounded-lg border border-slate-300 px-3 py-2 text-xs focus:ring-1 focus:ring-primary-500"
                                  placeholder="Type password..."
                                  required
                                />
                              </div>
                              <div className="flex items-center justify-between pt-2">
                                <button
                                  type="button"
                                  onClick={executeRedirect}
                                  className="text-xs text-indigo-700 hover:underline font-medium"
                                >
                                  Or test via browser redirect
                                </button>
                                <button
                                  type="submit"
                                  disabled={isAuthorizing}
                                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
                                >
                                  {isAuthorizing ? 'Logging in...' : 'Log In & Authenticate'}
                                </button>
                              </div>
                            </form>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3 text-green-700 bg-green-50 p-4 rounded-xl border border-green-200">
                            <CheckCircle2 className="h-5 w-5 shrink-0" />
                            <div className="text-xs font-semibold">SSO Session established successfully for: <span className="underline font-bold">{selectedUserEmail}</span></div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* STEP 3: RECEIVE AUTH CODE (Auth Code Flow only) */}
                    {step.key === 'code' && (
                      <div className="space-y-6">
                        {currentStep >= 3 && (
                          <>
                            <div className="flex items-center gap-3 text-green-600 bg-green-50 p-4 rounded-xl border border-green-200">
                              <CheckCircle2 className="h-6 w-6 shrink-0" />
                              <div>
                                <div className="font-semibold text-sm">Authorization Code Issued</div>
                                <div className="text-xs mt-1 text-green-700">The Identity Provider verified the SSO session and issued an authorization code back to the client redirect URI.</div>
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

                            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100">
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
                              <div className="text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wider">Constructed Authorization URL:</div>
                              <div className="p-3 bg-slate-900 rounded-xl text-green-400 font-mono text-xs break-all leading-relaxed shadow-inner">
                                {authUrl}
                              </div>
                            </div>

                            {currentStep === 3 && (
                              <div className="flex justify-end">
                                <button onClick={() => { prepareTokenRequest(); setCurrentStep(4); }} className="inline-flex items-center gap-2 bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-700 transition-colors">
                                  Next: Prepare Token Exchange <ArrowRight className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* CLIENT ASSERTION PREP (Private Key JWT Client Credentials only) */}
                    {step.key === 'client_assertion' && (
                      <div className="space-y-6">
                        {currentStep >= 2 && (
                          <>
                            <p className="text-sm text-slate-600">To authenticate with `PRIVATE_KEY_JWT`, the client must generate a signed JWT (client_assertion) using its private key before calling the token endpoint.</p>
                            <div>
                              <div className="text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wider">Generated client_assertion (JWT)</div>
                              <div className="p-4 bg-slate-900 rounded-xl text-yellow-300 font-mono text-xs break-all leading-relaxed shadow-inner">
                                {clientAssertion}
                              </div>
                            </div>
                            {clientAssertion && <JwtDecoder jwt={clientAssertion} label="Decoded client_assertion JWT" />}
                            {currentStep === 2 && (
                              <div className="flex justify-end">
                                <button onClick={() => { prepareTokenRequest(); setCurrentStep(3); }} className="inline-flex items-center gap-2 bg-primary-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-700 transition-colors">
                                  Next: Prepare Token Request <ArrowRight className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* TOKEN REQUEST PAYLOAD */}
                    {step.key === 'token_req' && (
                      <div className="space-y-6">
                        {currentStep >= stepNum && (
                          <>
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

                            {tokenRequestPayload?.body?.client_assertion && (
                              <JwtDecoder jwt={tokenRequestPayload.body.client_assertion} label="Decoded client_assertion in Token Request Payload" />
                            )}

                            {currentStep === stepNum && (
                              <div className="flex justify-end">
                                <button onClick={executeTokenRequest} disabled={isSending} className="inline-flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50">
                                  <Play className="h-4 w-4 fill-current" />
                                  {isSending ? 'Sending POST Request...' : 'Execute Token Request'}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* TOKEN RESPONSE */}
                    {step.key === 'token_res' && (
                      <div className="space-y-4">
                        {currentStep >= stepNum && (
                          <>
                            {tokenResponse ? (
                              <div className="space-y-4">
                                <div className="rounded-xl overflow-hidden border border-slate-700 shadow-xl">
                                  <div className="bg-slate-800 px-4 py-2 flex items-center gap-3 border-b border-slate-700">
                                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${tokenResponse.status >= 200 && tokenResponse.status < 300 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                                      {tokenResponse.status} {tokenResponse.statusText}
                                    </span>
                                  </div>
                                  <div className="bg-slate-900 p-4 font-mono text-xs text-slate-300 overflow-x-auto">
                                    <pre className={tokenResponse.status >= 400 ? 'text-red-300' : 'text-green-300'}>
                                      {JSON.stringify(tokenResponse.data, null, 2)}
                                    </pre>
                                  </div>
                                </div>

                                {tokenResponse.status === 200 && tokenResponse.data?.access_token && (
                                  <JwtDecoder jwt={tokenResponse.data.access_token} label="Decoded Access Token JWT" />
                                )}
                                {tokenResponse.status === 200 && tokenResponse.data?.refresh_token && (
                                  <JwtDecoder jwt={tokenResponse.data.refresh_token} label="Decoded Refresh Token JWT" />
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500 italic">Waiting for token response...</span>
                            )}
                          </>
                        )}
                      </div>
                    )}

                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Always visible Token Lifecycle Actions Panel (if Token Response has been made, or on demand) */}
        {tokenResponse && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6 shadow-sm">
            <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-2">Token Lifecycle Actions</h3>
            
            <div className="flex flex-wrap gap-3">
              {tokenResponse.status === 200 && tokenResponse.data?.refresh_token && (
                <button
                  onClick={handleRefreshToken}
                  disabled={isLifecycleSending}
                  className="inline-flex items-center gap-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className="h-4 w-4" /> Refresh Token
                </button>
              )}
              {tokenResponse.status === 200 && tokenResponse.data?.access_token && (
                <button
                  onClick={() => handleRevokeToken('access')}
                  disabled={isLifecycleSending}
                  className="inline-flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="h-4 w-4" /> Revoke Access Token
                </button>
              )}
              {tokenResponse.status === 200 && tokenResponse.data?.refresh_token && (
                <button
                  onClick={() => handleRevokeToken('refresh')}
                  disabled={isLifecycleSending}
                  className="inline-flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="h-4 w-4" /> Revoke Refresh Token
                </button>
              )}
              
              {/* Force SSO Logout & Reset always available in lifecycle actions */}
              <button
                onClick={handleSsoLogout}
                className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors ml-auto"
              >
                <LogOut className="h-4 w-4" /> Force SSO Logout
              </button>
            </div>

            {/* Lifecycle Action Request & Response Logs */}
            {(lifecycleRequest || lifecycleResponse) && (
              <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Lifecycle Request</div>
                  <div className="bg-slate-900 rounded-xl p-4 font-mono text-xs text-slate-300 min-h-[120px] overflow-x-auto">
                    {lifecycleRequest ? (
                      <div>
                        <div className="text-green-400 font-bold mb-2">{lifecycleRequest.method} {lifecycleRequest.url}</div>
                        {lifecycleRequest.headers && (
                          <div className="text-blue-300 mb-2">
                            {Object.entries(lifecycleRequest.headers).map(([k, v]) => (
                              <div key={k}>{k}: {v as string}</div>
                            ))}
                          </div>
                        )}
                        <div className="text-yellow-200 whitespace-pre-wrap break-all">
                          {new URLSearchParams(lifecycleRequest.body).toString().replace(/&/g, '\n&')}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-500 italic">No lifecycle request sent yet.</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Lifecycle Response {lifecycleResponse?.action && `(${lifecycleResponse.action})`}
                  </div>
                  <div className="bg-slate-900 rounded-xl p-4 font-mono text-xs text-slate-300 min-h-[120px] overflow-x-auto">
                    {lifecycleResponse ? (
                      <div>
                        <div className="mb-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${lifecycleResponse.status >= 200 && lifecycleResponse.status < 300 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                            {lifecycleResponse.status} {lifecycleResponse.statusText}
                          </span>
                        </div>
                        <pre className={lifecycleResponse.status >= 400 ? 'text-red-300' : 'text-green-300'}>
                          {JSON.stringify(lifecycleResponse.data, null, 2)}
                        </pre>
                        
                        {lifecycleResponse.status === 200 && lifecycleResponse.data?.access_token && (
                          <JwtDecoder jwt={lifecycleResponse.data.access_token} label="Decoded Access Token JWT" />
                        )}
                        {lifecycleResponse.status === 200 && lifecycleResponse.data?.refresh_token && (
                          <JwtDecoder jwt={lifecycleResponse.data.refresh_token} label="Decoded Refresh Token JWT" />
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-500 italic">Waiting for response...</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
