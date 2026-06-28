import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { usersApi } from '../../api/users';
import { clientsApi } from '../../api/clients';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import type { CreateUserRequest } from '../../types/user';

export default function UserForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  
  // React state for form
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [createM2m, setCreateM2m] = React.useState(false);
  const [m2mSecret, setM2mSecret] = React.useState('');
  
  const mutation = useMutation({
    mutationFn: async (data: CreateUserRequest) => {
      const user = await usersApi.createUser(data);
      if (createM2m) {
        await clientsApi.createClient({
          clientId: user.id,
          clientName: `${email || 'user'}-m2m`,
          tokenAuthMethod: 'CLIENT_SECRET_BASIC',
          clientSecret: m2mSecret,
          redirectUris: ['http://localhost:5713/simulation'],
          allowedScopes: ['openid', 'profile', 'email'],
          grantTypes: ['authorization_code', 'client_credentials', 'refresh_token']
        });
      }
      return user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/users');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      email: email || undefined,
      phone: phone || undefined,
      password: password || undefined,
    });
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-4">
        <Link to="/users" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Add New User</h1>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          
          {mutation.isError && (
            <div className="p-4 rounded-lg bg-red-50 text-red-600 text-sm">
              Failed to create user. Please check the inputs.
            </div>
          )}
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                placeholder="user@example.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                placeholder="+1234567890"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Temporary Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                placeholder="••••••••"
              />
              <p className="mt-1 text-xs text-slate-500">Leave blank if the user will set it themselves via federation/reset.</p>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">M2M Client Integration</h3>
            <div className="space-y-4">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={createM2m}
                  onChange={(e) => setCreateM2m(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-600"
                />
                <div className="text-sm">
                  <p className="font-medium text-slate-900">Create an associated M2M Client</p>
                  <p className="text-slate-500">Registers an OAuth Client with the exact same ID as the user ID for Machine-to-Machine communication.</p>
                </div>
              </label>

              {createM2m && (
                <div className="pl-7">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Client Secret</label>
                  <input
                    type="password"
                    value={m2mSecret}
                    required={createM2m}
                    onChange={(e) => setM2mSecret(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                    placeholder="••••••••"
                  />
                  <p className="mt-1 text-xs text-slate-500">Auth Method is defaulted to CLIENT_SECRET_BASIC.</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Link
              to="/users"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {mutation.isPending ? 'Saving...' : 'Save User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
