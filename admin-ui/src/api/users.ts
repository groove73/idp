import apiClient from './client';
import type { User, CreateUserRequest, UserStatusUpdate } from '../types/user';

export const usersApi = {
  getUsers: async (page = 0, size = 20, status?: string, query?: string) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (status) params.append('status', status);
    if (query) params.append('q', query);
    
    const response = await apiClient.get<{ content: User[], totalElements: number }>(`/admin/users?${params.toString()}`);
    return response.data;
  },

  getUser: async (id: string) => {
    const response = await apiClient.get<User>(`/admin/users/${id}`);
    return response.data;
  },

  createUser: async (data: CreateUserRequest) => {
    const response = await apiClient.post<User>('/admin/users', data);
    return response.data;
  },

  updateStatus: async (id: string, data: UserStatusUpdate) => {
    const response = await apiClient.put(`/admin/users/${id}/status`, data);
    return response.data;
  },
  
  unlockUser: async (id: string) => {
    const response = await apiClient.post(`/admin/users/${id}/credential/unlock`);
    return response.data;
  },

  deleteUser: async (id: string, hard: boolean = false) => {
    const response = await apiClient.delete(`/admin/users/${id}${hard ? '?hard=true' : ''}`);
    return response.data;
  },

  updatePassword: async (id: string, password: string) => {
    const response = await apiClient.put(`/admin/users/${id}/password`, { password });
    return response.data;
  }
};
