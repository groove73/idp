export type KeyAlgorithm = 'RS256' | 'ES256' | 'ML-DSA-65';

export interface Key {
  kid: string;
  algorithm: KeyAlgorithm;
  active: boolean;
  createdAt: string;
  tenantId: string;
  publicKey?: string;
  privateKey?: string;
  expiresAt?: string;
}

export interface GenerateKeyRequest {
  kid?: string;
  algorithm?: KeyAlgorithm;
  tenantId?: string;
  expiresInDays?: number;
  publicKey?: string;
  privateKey?: string;
}
