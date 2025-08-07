import { Injectable, signal, effect } from '@angular/core';
import { Firestore, collection, query, onSnapshot, where, orderBy } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { User } from '../models/user.model';
import { AuthService } from './auth';

@Injectable({
  providedIn: 'root'
})
export class UserListService {
  private users = signal<User[]>([]);
  private currentUser = signal<User | null>(null);

  constructor(
    private firestore: Firestore,
    private authService: AuthService
  ) {
    // Listen to current user changes using effect
    effect(() => {
      const user = this.authService.getCurrentUserSignal()();
      this.currentUser.set(user);
    });
  }

  // Get all users except current user
  getAllUsers(): Observable<User[]> {
    const currentUser = this.authService.getCurrentUser();
    console.log('UserListService: getAllUsers called, currentUser:', currentUser);
    
    if (!currentUser) {
      console.log('UserListService: No current user, returning empty array');
      return new Observable(observer => observer.next([]));
    }

    const usersRef = collection(this.firestore, 'users');
    const q = query(usersRef);

    return new Observable(observer => {
      console.log('UserListService: Starting Firestore query...');
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        console.log('UserListService: Firestore snapshot received, size:', snapshot.size);
        const users: User[] = [];
        
        snapshot.forEach(doc => {
          const data = doc.data();
          console.log('UserListService: Processing user document:', { id: doc.id, data });
          
          // Filter out current user in the code instead of query
          if (data['uid'] !== currentUser.uid) {
            users.push({
              uid: data['uid'],
              email: data['email'],
              displayName: data['displayName'],
              photoURL: data['photoURL'],
              status: data['status'] || 'offline',
              lastSeen: data['lastSeen']?.toDate(),
              isTyping: false
            });
          } else {
            console.log('UserListService: Skipping current user:', data['displayName']);
          }
        });
        
        console.log('UserListService: Final users array:', users);
        this.users.set(users);
        observer.next(users);
      }, (error) => {
        console.error('UserListService: Error fetching users:', error);
        observer.error(error);
      });

      return unsubscribe;
    });
  }

  // Get online users
  getOnlineUsers(): Observable<User[]> {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return new Observable(observer => observer.next([]));

    const usersRef = collection(this.firestore, 'users');
    const q = query(usersRef, where('status', '==', 'online'), where('uid', '!=', currentUser.uid));

    return new Observable(observer => {
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const users: User[] = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          users.push({
            uid: data['uid'],
            email: data['email'],
            displayName: data['displayName'],
            photoURL: data['photoURL'],
            status: data['status'],
            lastSeen: data['lastSeen']?.toDate(),
            isTyping: false
          });
        });
        observer.next(users);
      });

      return unsubscribe;
    });
  }

  // Get users signal
  getUsersSignal() {
    return this.users;
  }

  // Get current user signal
  getCurrentUserSignal() {
    return this.currentUser;
  }
} 