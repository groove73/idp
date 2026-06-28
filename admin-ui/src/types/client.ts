export type TokenAuthMethod = 'NONE' | 'CLIENT_SECRET_BASIC' | 'PRIVATE_KEY_JWT';

export interface Client {
  clientId: string;
  clientName: string;
  tokenAuthMethod: TokenAuthMethod;
  createdAt: string;
  redirectUris: string[];
  allowedScopes: string[];
  grantTypes?: string[];
  audiences?: string[];
  jwks?: string;
  tokenSettings: string;
  email?: string;
}

export interface CreateClientRequest {
  clientId: string;
  clientName: string;
  tokenAuthMethod: string;
  clientSecret?: string;
  redirectUris: string[];
  allowedScopes: string[];
  grantTypes?: string[];
  audiences?: string[];
  jwks?: string;
}
