import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clientsApi } from '../../api/clients';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Edit, Trash2 } from 'lucide-react';

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: client, isLoading } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientsApi.getClient(id!),
    enabled: !!id,
  });

  const deleteMutation = useMutation({
    mutationFn: () => clientsApi.deleteClient(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/clients');
    }
  });

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">Loading client...</div>;
  }

  if (!client) {
    return <div className="p-8 text-center text-red-500">Client not found.</div>;
  }

  const handleDelete = () => {
    if (confirm('Are you sure you want to permanently delete this client? This action cannot be undone.')) {
      deleteMutation.mutate();
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/clients" className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Client Details</h1>
        </div>
        
        <div className="flex items-center gap-3">
          <Link
            to={`/clients/${id}/simulator`}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 text-indigo-700 px-4 py-2 text-sm font-medium hover:bg-indigo-100"
          >
            Token Simulator
          </Link>
          <Link
            to={`/clients/${id}/edit`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Edit className="h-4 w-4" />
            Edit Client
          </Link>
          <button
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-red-50 text-red-600 px-4 py-2 text-sm font-medium hover:bg-red-100 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-6">
            <h2 className="text-lg font-medium text-slate-900">General Information</h2>
            
            <div className="grid grid-cols-2 gap-6">
              <div className="col-span-2">
                <p className="text-sm font-medium text-slate-500">Client Name</p>
                <p className="mt-1 font-medium text-slate-900">{client.clientName}</p>
              </div>
              <div className="col-span-2">
                <p className="text-sm font-medium text-slate-500">Client ID</p>
                <p className="mt-1 font-mono text-sm text-slate-900">{client.clientId}</p>
              </div>
              <div className="col-span-2">
                <p className="text-sm font-medium text-slate-500">Created At</p>
                <p className="mt-1 text-sm text-slate-900">{new Date(client.createdAt).toLocaleString()}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-6">
            <h2 className="text-lg font-medium text-slate-900">OAuth Settings</h2>
            
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-500">Redirect URIs</p>
                <ul className="mt-2 space-y-1">
                  {client.redirectUris.length > 0 ? (
                    client.redirectUris.map((uri, idx) => (
                      <li key={idx} className="font-mono text-sm text-slate-700 bg-slate-50 px-2 py-1 rounded inline-block mr-2 mb-2 break-all">
                        {uri}
                      </li>
                    ))
                  ) : (
                    <li className="text-sm text-slate-400">None</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-medium text-slate-900">Authorization</h2>
            
            <div>
              <p className="text-sm font-medium text-slate-500">Token Auth Method</p>
              <span className="mt-2 inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                {client.tokenAuthMethod}
              </span>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <p className="text-sm font-medium text-slate-500">Allowed Scopes</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {client.allowedScopes && client.allowedScopes.length > 0 ? (
                  client.allowedScopes.map((scope, idx) => (
                    <span key={idx} className="inline-flex items-center rounded-md bg-primary-50 px-2 py-1 text-xs font-medium text-primary-700 ring-1 ring-inset ring-primary-700/10">
                      {scope}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-slate-400">None</span>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <p className="text-sm font-medium text-slate-500">Grant Types</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {client.grantTypes && client.grantTypes.length > 0 ? (
                  client.grantTypes.map((gt, idx) => (
                    <span key={idx} className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                      {gt}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-slate-400">None</span>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <p className="text-sm font-medium text-slate-500">Audiences</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {client.audiences && client.audiences.length > 0 ? (
                  client.audiences.map((aud, idx) => (
                    <span key={idx} className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                      {aud}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-slate-400">None</span>
                )}
              </div>
            </div>


          </div>
        </div>
      </div>
    </div>
  );
}
