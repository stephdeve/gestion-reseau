import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { FC, ReactNode } from 'react';
import type { User } from '../types';
import { authService } from '../services/auth.service';
import { webSocketService } from '../services/websocket.service';
import { AUTH_TOKEN_KEY } from '../config';

type AuthContextType = {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  register: (userData: { username: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: Partial<User>) => void;
  getToken: () => Promise<string | null>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const isAuthenticated = !!user;

  // Check authentication status on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = localStorage.getItem(AUTH_TOKEN_KEY);
        if (token) {
          const userData = await authService.getCurrentUser();
          setUser(userData);
          webSocketService.connect();
        }
      } catch (error) {
        console.error('Authentication check failed:', error);
        await authService.logout();
        setUser(null);
        localStorage.removeItem(AUTH_TOKEN_KEY);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();

    return () => {
      webSocketService.disconnect();
    };
  }, []);

  const login = useCallback(async (credentials: { email: string; password: string }) => {
    try {
      setIsLoading(true);
      const { user: loggedInUser, accessToken } = await authService.login(credentials);
      setUser(loggedInUser);
      localStorage.setItem(AUTH_TOKEN_KEY, accessToken);
      webSocketService.connect();
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (userData: { username: string; email: string; password: string }) => {
    try {
      setIsLoading(true);
      const registerData = {
        username: userData.username,
        email: userData.email,
        password: userData.password,
        confirmPassword: userData.password,
      };

      // Crée le compte (retourne l'utilisateur, pas les tokens)
      await authService.register(registerData);

      // Puis connecte l'utilisateur pour récupérer les tokens et initialiser WS
      await login({ email: userData.email, password: userData.password });
    } catch (error) {
      console.error('Registration failed:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [login]);

  const logout = useCallback(async () => {
    try {
      setIsLoading(true);
      await authService.logout();
    } finally {
      setUser(null);
      localStorage.removeItem(AUTH_TOKEN_KEY);
      webSocketService.disconnect();
      setIsLoading(false);
    }
  }, []);

  const updateUser = useCallback((updatedUser: Partial<User>) => {
    setUser(prev => prev ? { ...prev, ...updatedUser } : null);
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }, []);

  const value: AuthContextType = {
    user,
    isAuthenticated,
    isLoading,
    login,
    register,
    logout,
    updateUser,
    getToken,
  };

  return (
    <AuthContext.Provider value={value}>
      {!isLoading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
