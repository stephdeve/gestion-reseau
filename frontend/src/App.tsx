import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ChakraProvider, Box, Flex, Spinner, useColorMode, useColorModeValue } from '@chakra-ui/react';
import { QueryClient, QueryClientProvider } from 'react-query';
import { ReactQueryDevtools } from 'react-query/devtools';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import theme from './theme';

// Composants de mise en page
const Navbar = lazy(() => import('./components/layout/Navbar'));
const Sidebar = lazy(() => import('./components/layout/Sidebar'));

// Pages
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ChatPage = lazy(() => import('./pages/chat/ChatPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

// Créer un client React Query
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});

// Composant pour gérer le chargement paresseux
const LoadingSpinner = () => (
  <Flex minH="100vh" align="center" justify="center">
    <Spinner size="xl" thickness="4px" />
  </Flex>
);

// Composant de mise en page protégée
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

// Composant de mise en page principale
const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { colorMode } = useColorMode();
  const bgColor = useColorModeValue('gray.50', 'gray.900');
  const { isAuthenticated } = useAuth();

  return (
    <Flex direction="column" minH="100vh" bg={bgColor}>
      {isAuthenticated && <Navbar />}
      
      <Flex flex="1" overflow="hidden">
        {isAuthenticated && <Sidebar />}
        
        <Box
          as="main"
          flex="1"
          overflowY="auto"
          p={{ base: 4, md: 6 }}
          ml={{ base: 0, md: isAuthenticated ? '240px' : 0 }}
          mt={{ base: isAuthenticated ? '60px' : 0, md: 0 }}
        >
          <Suspense fallback={<LoadingSpinner />}>
            {children}
          </Suspense>
        </Box>
      </Flex>
      
      {/* Pied de page optionnel */}
      {/* {isAuthenticated && <Footer />} */}
    </Flex>
  );
};

// Composant d'application avec les routes
const AppContent: React.FC = () => {
  return (
    <Router>
      <Routes>
        {/* Routes publiques */}
        <Route
          path="/login"
          element={
            <Suspense fallback={<LoadingSpinner />}>
              <LoginPage />
            </Suspense>
          }
        />
        <Route
          path="/register"
          element={
            <Suspense fallback={<LoadingSpinner />}>
              <RegisterPage />
            </Suspense>
          }
        />
        
        {/* Routes protégées */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout>
                <HomePage />
              </Layout>
            </ProtectedRoute>
          }
        />
        
        <Route
          path="/chat"
          element={
            <ProtectedRoute>
              <Layout>
                <ChatPage />
              </Layout>
            </ProtectedRoute>
          }
        >
          <Route path=":conversationId" element={<ChatPage />} />
        </Route>
        
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Layout>
                <ProfilePage />
              </Layout>
            </ProtectedRoute>
          }
        />
        
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Layout>
                <SettingsPage />
              </Layout>
            </ProtectedRoute>
          }
        />
        
        {/* 404 - Page non trouvée */}
        <Route
          path="*"
          element={
            <Suspense fallback={<LoadingSpinner />}>
              <NotFoundPage />
            </Suspense>
          }
        />
      </Routes>
    </Router>
  );
};

// Composant racine de l'application
const App: React.FC = () => {
  return (
    <ChakraProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppContent />
          {import.meta.env.DEV && (
            <ReactQueryDevtools initialIsOpen={false} position="bottom-right" />
          )}
        </AuthProvider>
      </QueryClientProvider>
    </ChakraProvider>
  );
};

export default App;
