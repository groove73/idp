import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { usersApi } from '../../api/users';
import { clientsApi } from '../../api/clients';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Key, Trash2 } from 'lucide-react';
import type { UserStatus } from '../../types/user';

export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [newPassword, setNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const { data: user, isLoading } = useQuery({
    queryKey: ['user', id],
    queryFn: () => usersApi.getUser(id!),
    enabled: !!id,
  });

  const statusMutation = useMutation({
    mutationFn: (status: UserStatus) => usersApi.updateStatus(id!, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', id] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: () => usersApi.unlockUser(id!),
    onSuccess: () => {
      alert('User credential unlocked successfully.');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (hard: boolean) => {
      await usersApi.deleteUser(id!, hard);
      try {
        await clientsApi.deleteClient(id!);
      } catch (err) {
        console.log('No associated client to delete or failed to delete client');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/users');
    }
  });

  const passwordMutation = useMutation({
    mutationFn: (password: string) => usersApi.updatePassword(id!, password),
    onSuccess: () => {
      alert('Password updated successfully.');
      setNewPassword('');
      setIsChangingPassword(false);
    },
    onError: (err: any) => {
      alert('Failed to update password: ' + (err.response?.data || err.message));
    }
  });

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">Loading user...</div>;
  }

  if (!user) {
    return <div className="p-8 text-center text-red-500">User not found.</div>;
  }

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (confirm(`Are you sure you want to change the status to ${e.target.value}?`)) {
      statusMutation.mutate(e.target.value as UserStatus);
    }
  };

  const handleDelete = () => {
    const isWithdrawn = user?.status === 'WITHDRAWN';
    const message = isWithdrawn
      ? 'Are you sure you want to PERMANENTLY delete this user? This will remove the record from the database completely.'
      : 'Are you sure you want to withdraw this user? (Logical delete)';
      
    if (confirm(message)) {
      deleteMutation.mutate(isWithdrawn);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/users" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">User Details</h1>
        </div>
        
        <button
          onClick={handleDelete}
          disabled={deleteMutation.isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-red-50 text-red-600 px-4 py-2 text-sm font-medium hover:bg-red-100 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" />
          {user.status === 'WITHDRAWN' ? 'Permanently Delete' : 'Withdraw User'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-6">
            <h2 className="text-lg font-medium text-slate-900">General Information</h2>
            
            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-sm font-medium text-slate-500">User ID</p>
                <p className="mt-1 font-mono text-sm text-slate-900">{user.id}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Created At</p>
                <p className="mt-1 text-sm text-slate-900">{new Date(user.createdAt).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Email Address</p>
                <p className="mt-1 text-sm text-slate-900">{user.email || 'Not provided'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Phone Number</p>
                <p className="mt-1 text-sm text-slate-900">{user.phone || 'Not provided'}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-medium text-slate-900">Account Status</h2>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Current Status</label>
              <select
                value={user.status}
                onChange={handleStatusChange}
                disabled={statusMutation.isPending || user.status === 'WITHDRAWN'}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="LOCKED">LOCKED</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="WITHDRAWN">WITHDRAWN</option>
              </select>
              <p className="mt-2 text-xs text-slate-500">
                Status transitions are strictly enforced by the backend. Once WITHDRAWN, it cannot be reversed.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <button
                onClick={() => unlockMutation.mutate()}
                disabled={unlockMutation.isPending}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Key className="h-4 w-4" />
                Unlock Credential
              </button>
            </div>
          </div>
          
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-medium text-slate-900">Security</h2>
            
            {!isChangingPassword ? (
              <button
                onClick={() => setIsChangingPassword(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Key className="h-4 w-4" />
                Reset Password
              </button>
            ) : (
              <div className="space-y-3">
                <input
                  type="password"
                  placeholder="New Password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      if (newPassword.trim().length < 8) {
                        alert('Password must be at least 8 characters long');
                        return;
                      }
                      passwordMutation.mutate(newPassword);
                    }}
                    disabled={passwordMutation.isPending || !newPassword}
                    className="flex-1 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setIsChangingPassword(false);
                      setNewPassword('');
                    }}
                    className="flex-1 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
