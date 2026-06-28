import apiClient from './client';
import type { Client, CreateClientRequest } from '../types/client';

export const clientsApi = {
  getClients: async (page = 0, size = 20, query?: string) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (query) params.append('q', query);
    
    const response = await apiClient.get<{ content: Client[], totalElements: number }>(`/admin/clients?${params.toString()}`);
    return response.data;
  },

  getClient: async (clientId: string) => {
    const response = await apiClient.get<Client>(`/admin/clients/${clientId}`);
    return response.data;
  },

  createClient: async (data: CreateClientRequest) => {
    const response = await apiClient.post<Client>('/admin/clients', data);
    return response.data;
  },

  updateClient: async (clientId: string, data: Partial<CreateClientRequest>) => {
    const response = await apiClient.put<Client>(`/admin/clients/${clientId}`, data);
    return response.data;
  },

  deleteClient: async (clientId: string) => {
    const response = await apiClient.delete(`/admin/clients/${clientId}`);
    return response.data;
  }
};
