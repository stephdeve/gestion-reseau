// Export des pages de l'application
export { default as HomePage } from './HomePage';
export { default as NotFoundPage } from './NotFoundPage';

// Export des pages d'authentification
export { LoginPage, RegisterPage } from './auth';

// Export des pages de chat
export { default as ChatPage } from './chat';

// Ce fichier permet d'importer les pages de manière plus propre :
// import { HomePage, ChatPage, LoginPage, RegisterPage, NotFoundPage } from '../pages';
