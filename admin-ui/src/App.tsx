
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/dashboard/Dashboard';
import UsersList from './pages/users/UsersList';
import UserForm from './pages/users/UserForm';
import UserDetail from './pages/users/UserDetail';
import ClientsList from './pages/clients/ClientsList';
import ClientForm from './pages/clients/ClientForm';
import ClientDetail from './pages/clients/ClientDetail';
import SimulatorPage from './pages/simulation/SimulatorPage';
import KeysList from './pages/keys/KeysList';
import KeyForm from './pages/keys/KeyForm';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          
          <Route path="users">
            <Route index element={<UsersList />} />
            <Route path="new" element={<UserForm />} />
            <Route path=":id" element={<UserDetail />} />
          </Route>
          
          <Route path="clients">
            <Route index element={<ClientsList />} />
            <Route path="new" element={<ClientForm />} />
            <Route path=":id" element={<ClientDetail />} />
            <Route path=":id/edit" element={<ClientForm />} />
          </Route>
          
          <Route path="simulation" element={<SimulatorPage />} />

          <Route path="jwks">
            <Route index element={<KeysList />} />
            <Route path="new" element={<KeyForm />} />
          </Route>
          <Route path="audit" element={<div>Audit Logs (Not implemented)</div>} />
          <Route path="settings" element={<div>Settings (Not implemented)</div>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
