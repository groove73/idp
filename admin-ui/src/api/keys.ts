import apiClient from './client';
import type { Key, GenerateKeyRequest } from '../types/key';

export const keysApi = {
  getKeys: async () => {
    const response = await apiClient.get<Key[]>('/admin/keys');
    return response.data;
  },

  getJwks: async () => {
    // Gateway proxies /jwks to the token service
    const response = await apiClient.get('/jwks');
    return response.data;
  },

  getKey: async (kid: string) => {
    const response = await apiClient.get<Key>(`/admin/keys/${kid}`);
    return response.data;
  },

  generateKey: async (data: GenerateKeyRequest) => {
    const response = await apiClient.post<Key>('/admin/keys/generate', data);
    return response.data;
  },

  deactivateKey: async (kid: string) => {
    const response = await apiClient.put(`/admin/keys/${kid}/deactivate`);
    return response.data;
  },

  deleteKey: async (kid: string) => {
    const response = await apiClient.delete(`/admin/keys/${kid}`);
    return response.data;
  }
};
