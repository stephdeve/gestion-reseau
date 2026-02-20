interface EnvConfig {
  apiUrl: string;
  wsUrl: string;
  appName: string;
  tokenKey: string;
  refreshTokenKey: string;
  uploadEndpoint: string;
  maxFileSize: number;
  vapidPublicKey?: string;
}

// Utiliser les variables d'environnement Vite (VITE_*)
const env = import.meta.env as Record<string, string | undefined>;

// Configuration par défaut pour le développement
const config: EnvConfig = {
  apiUrl: env.VITE_API_URL ?? '/api',
  wsUrl: env.VITE_WS_URL ?? '',
  appName: env.VITE_APP_NAME ?? 'Messenger',
  tokenKey: env.VITE_TOKEN_KEY ?? 'user_token',
  refreshTokenKey: env.VITE_REFRESH_TOKEN_KEY ?? 'refresh_token',
  uploadEndpoint: env.VITE_UPLOAD_ENDPOINT ?? '/api/upload',
  maxFileSize: parseInt(env.VITE_MAX_FILE_SIZE ?? '5242880', 10), // 5MB par défaut
  vapidPublicKey: env.VITE_VAPID_PUBLIC_KEY,
};

// Validation des variables d'environnement requises
const requiredEnvVars = ['VITE_API_URL', 'VITE_WS_URL'];

requiredEnvVars.forEach((envVar) => {
  if (!env[envVar]) {
    console.warn(`Attention: La variable d'environnement ${envVar} n'est pas définie.`);
  }
});

export default config;
