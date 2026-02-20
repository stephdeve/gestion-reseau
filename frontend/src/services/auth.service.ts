import axios from 'axios';
import { API_BASE_URL, AUTH_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../config';
import type { LoginFormData, RegisterFormData, ApiResponse, User } from '../types';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Ajout d'un intercepteur pour inclure le token JWT dans les en-têtes des requêtes
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Gestion des erreurs de réponse
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    
    // Si l'erreur est 401 et que ce n'est pas une tentative de rafraîchissement
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
        if (refreshToken) {
          const response = await api.post('/auth/refresh-token', { refreshToken });
          const { accessToken, refreshToken: newRefreshToken } = response.data.data;
          
          localStorage.setItem(AUTH_TOKEN_KEY, accessToken);
          if (newRefreshToken) {
            localStorage.setItem(REFRESH_TOKEN_KEY, newRefreshToken);
          }
          
          // Répéter la requête originale avec le nouveau token
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return api(originalRequest);
        }
      } catch (error) {
        // Échec du rafraîchissement du token, déconnexion
        logout();
        return Promise.reject(error);
      }
    }
    
    return Promise.reject(error);
  }
);

export const authService = {
  // Connexion
  async login(credentials: LoginFormData): Promise<{ user: User; accessToken: string; refreshToken: string }> {
    const response = await api.post<ApiResponse<{ user: User; accessToken: string; refreshToken: string }>>(
      '/auth/login',
      credentials
    );
    
    if (response.data.success && response.data.data) {
      const { accessToken, refreshToken, user } = response.data.data;
      localStorage.setItem(AUTH_TOKEN_KEY, accessToken);
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      return { user, accessToken, refreshToken };
    }
    
    throw new Error(response.data.error?.message || 'Échec de la connexion');
  },
  
  // Inscription
  async register(userData: RegisterFormData): Promise<User> {
    const response = await api.post<ApiResponse<{ user: User }>>(
      '/auth/register',
      userData
    );
    
    if (response.data.success && response.data.data) {
      return response.data.data.user;
    }
    
    throw new Error(response.data.error?.message || 'Échec de l\'inscription');
  },
  
  // Récupérer l'utilisateur connecté
  async getCurrentUser(): Promise<User> {
    const response = await api.get<ApiResponse<{ user: User }>>('/auth/me');
    
    if (response.data.success && response.data.data) {
      return response.data.data.user;
    }
    
    throw new Error(response.data.error?.message || 'Impossible de récupérer les informations de l\'utilisateur');
  },
  
  // Déconnexion
  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Erreur lors de la déconnexion:', error);
    } finally {
      logout();
    }
  },
  
  // Vérifier si l'utilisateur est authentifié
  isAuthenticated(): boolean {
    return !!localStorage.getItem(AUTH_TOKEN_KEY);
  },
  
  // Obtenir le token JWT
  getToken(): string | null {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  },
};

// Fonction de déconnexion utilitaire
export function logout(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  // Rediriger vers la page de connexion
  window.location.href = '/login';
}

export default api;
