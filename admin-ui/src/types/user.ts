export type UserStatus = 'ACTIVE' | 'LOCKED' | 'SUSPENDED' | 'WITHDRAWN';

export interface User {
  id: string;
  email?: string;
  phone?: string;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserRequest {
  email?: string;
  phone?: string;
  password?: string;
}

export interface UserStatusUpdate {
  status: UserStatus;
}
