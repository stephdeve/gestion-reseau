import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { AuthLayout } from './components/layout/AuthLayout';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import { ChatLayout } from './components/layout/ChatLayout';
import { ConversationsPage } from './pages/chat/ConversationsPage';
import ChatPage from './pages/chat/ChatPage';
import NetworkDashboard from './pages/network/NetworkDashboard';
import DevicesPage from './pages/network/DevicesPage';
import MikrotikPage from './pages/network/MikrotikPage';
import NetworkAccessPage from './pages/network/NetworkAccessPage';
import RoutersPage from './pages/network/RoutersPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import NotFoundPage from './pages/NotFoundPage';
import { DashboardLayout } from './components/layout/DashboardLayout';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      // Routes publiques
      {
        element: <AuthLayout />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      
      // Routes protégées
      {
        element: <ProtectedRoute><DashboardLayout /></ProtectedRoute>,
        children: [
          { index: true, element: <ConversationsPage /> },
          {
            element: <ChatLayout />,
            children: [
              { path: 'chat/:conversationId', element: <ChatPage /> },
            ],
          },
          { path: 'network', element: <NetworkDashboard /> },
          { path: 'devices', element: <DevicesPage /> },
          { path: 'network-access', element: <NetworkAccessPage /> },
          { path: 'routers', element: <RoutersPage /> },
          { path: 'mikrotik', element: <MikrotikPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
      
      // 404
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
