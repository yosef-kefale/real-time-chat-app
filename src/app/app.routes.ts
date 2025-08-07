import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './services/auth';
import { map } from 'rxjs/operators';

// Auth guard function
const authGuard = () => {
  const authService = inject(AuthService);
  return authService.getAuthStateSignal()();
};

const authGuardFn = () => {
  const authService = inject(AuthService);
  return map(() => authService.isUserAuthenticated());
};

export const routes: Routes = [
  {
    path: '',
    redirectTo: '/login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    loadComponent: () => import('./components/auth/login/login').then(m => m.LoginComponent)
  },
  {
    path: 'register',
    loadComponent: () => import('./components/auth/register/register').then(m => m.RegisterComponent)
  },
  {
    path: 'chat',
    loadComponent: () => import('./components/chat/chat-room/chat-room').then(m => m.ChatRoomComponent),
    canActivate: [() => authGuard()]
  },
  {
    path: '**',
    redirectTo: '/login'
  }
];
