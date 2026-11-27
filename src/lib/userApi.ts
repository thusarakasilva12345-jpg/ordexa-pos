import { apiFetch } from './api';

export interface User {
  id: string; // UUID
  username: string;
  fullName: string;
  email?: string;
  role: 'Admin' | 'Manager' | 'Cashier';
  active: boolean;
  locked?: boolean;
  createdAt: string;
}

export interface CreateUserRequest {
  username: string;
  fullName: string;
  password: string;
  role: 'Admin' | 'Manager' | 'Cashier';
  email?: string;
}

export interface UpdateUserRequest {
  username: string;
  fullName: string;
  password?: string;
  role: 'Admin' | 'Manager' | 'Cashier';
  email?: string;
  active?: boolean;
}

export async function getUsers(): Promise<{ users: User[], maxUsers: number, packageName: string }> {
  return apiFetch<{ users: User[], maxUsers: number, packageName: string }>('/users');
}

export async function createUser(data: CreateUserRequest): Promise<{ user: User }> {
  return apiFetch<{ user: User }>('/users', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateUser(id: string, data: UpdateUserRequest): Promise<{ user: User }> {
  return apiFetch<{ user: User }>(`/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteUser(id: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(`/users/${id}`, {
    method: 'DELETE',
  });
}

export async function lockUser(id: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(`/users/${id}/lock`, {
    method: 'POST',
  });
}

export async function unlockUser(id: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(`/users/${id}/unlock`, {
    method: 'POST',
  });
}
