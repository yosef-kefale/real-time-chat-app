import { Injectable, signal } from '@angular/core';
import { Auth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, User as FirebaseUser, GoogleAuthProvider, signInWithPopup } from '@angular/fire/auth';
import { Firestore, doc, setDoc, getDoc, updateDoc } from '@angular/fire/firestore';
import { Observable, from, map } from 'rxjs';
import { User, UserProfile } from '../models/user.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private currentUser = signal<User | null>(null);
  private isAuthenticated = signal(false);

  constructor(
    private auth: Auth,
    private firestore: Firestore
  ) {
    this.initializeAuthState();
  }

  private initializeAuthState(): void {
    onAuthStateChanged(this.auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userProfile = await this.getUserProfile(firebaseUser.uid);
          this.currentUser.set(userProfile);
          this.isAuthenticated.set(true);
          await this.updateUserStatus(firebaseUser.uid, 'online');
        } catch (error) {
          console.error('Error setting up user profile:', error);
          this.currentUser.set(null);
          this.isAuthenticated.set(false);
        }
      } else {
        this.currentUser.set(null);
        this.isAuthenticated.set(false);
      }
    });
  }

  async register(email: string, password: string, displayName: string): Promise<void> {
    try {
      const credential = await createUserWithEmailAndPassword(this.auth, email, password);
      const user: UserProfile = {
        uid: credential.user.uid,
        email: email,
        displayName: displayName,
        photoURL: credential.user.photoURL || undefined,
        bio: '',
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      await this.createUserProfile(user);
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  }

  async login(email: string, password: string): Promise<void> {
    try {
      console.log('Attempting login with email:', email);
      await signInWithEmailAndPassword(this.auth, email, password);
      
      // Wait for the auth state to be updated
      return new Promise<void>((resolve, reject) => {
        const unsubscribe = onAuthStateChanged(this.auth, async (firebaseUser) => {
          if (firebaseUser) {
            try {
              // Try to get existing profile, create if doesn't exist
              let userProfile: User;
              try {
                userProfile = await this.getUserProfile(firebaseUser.uid);
              } catch (error) {
                // Profile doesn't exist, create it
                await this.createProfileForExistingUser();
                userProfile = await this.getUserProfile(firebaseUser.uid);
              }
              
              this.currentUser.set(userProfile);
              this.isAuthenticated.set(true);
              await this.updateUserStatus(firebaseUser.uid, 'online');
              unsubscribe();
              resolve();
            } catch (error) {
              console.error('Error setting up user profile during login:', error);
              unsubscribe();
              reject(error);
            }
          }
        });
        
        // Timeout after 10 seconds
        setTimeout(() => {
          unsubscribe();
          reject(new Error('Login timeout'));
        }, 10000);
      });
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  }

  async loginWithGoogle(): Promise<void> {
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(this.auth, provider);
      
      // Wait for the auth state to be updated
      return new Promise<void>((resolve, reject) => {
        const unsubscribe = onAuthStateChanged(this.auth, async (firebaseUser) => {
          if (firebaseUser) {
            try {
              // Check if user profile exists, create if it doesn't
              let userProfile: User;
              try {
                userProfile = await this.getUserProfile(firebaseUser.uid);
                // Update profile with latest Google info
                await this.updateUserProfileFromGoogle(firebaseUser);
              } catch (error) {
                // Profile doesn't exist, create it with Google info
                await this.createUserProfileFromGoogle(firebaseUser);
                userProfile = await this.getUserProfile(firebaseUser.uid);
              }
              
              this.currentUser.set(userProfile);
              this.isAuthenticated.set(true);
              await this.updateUserStatus(firebaseUser.uid, 'online');
              unsubscribe();
              resolve();
            } catch (error) {
              console.error('Error setting up user profile during Google login:', error);
              unsubscribe();
              reject(error);
            }
          }
        });
        
        // Timeout after 10 seconds
        setTimeout(() => {
          unsubscribe();
          reject(new Error('Google login timeout'));
        }, 10000);
      });
    } catch (error) {
      console.error('Google login error:', error);
      throw error;
    }
  }

  async logout(): Promise<void> {
    try {
      if (this.currentUser()) {
        await this.updateUserStatus(this.currentUser()!.uid, 'offline');
      }
      await signOut(this.auth);
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  }

  private async createUserProfile(user: UserProfile): Promise<void> {
    const userRef = doc(this.firestore, 'users', user.uid);
    
    // Remove undefined values before saving to Firestore
    const userData: any = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      bio: user.bio || '',
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    };
    
    // Only add photoURL if it's not undefined
    if (user.photoURL) {
      userData.photoURL = user.photoURL;
    }
    
    await setDoc(userRef, userData);
  }

  private async createUserProfileFromGoogle(firebaseUser: FirebaseUser): Promise<void> {
    const userRef = doc(this.firestore, 'users', firebaseUser.uid);
    const userData: any = {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: firebaseUser.displayName,
      bio: '',
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'online'
    };
    
    // Only add photoURL if it's defined
    if (firebaseUser.photoURL) {
      userData.photoURL = firebaseUser.photoURL;
    }
    
    await setDoc(userRef, userData);
  }

  private async updateUserProfileFromGoogle(firebaseUser: FirebaseUser): Promise<void> {
    const userRef = doc(this.firestore, 'users', firebaseUser.uid);
    const updateData: any = {
      displayName: firebaseUser.displayName,
      email: firebaseUser.email,
      updatedAt: new Date()
    };
    
    // Only add photoURL if it's defined
    if (firebaseUser.photoURL) {
      updateData.photoURL = firebaseUser.photoURL;
    }
    
    await updateDoc(userRef, updateData);
  }

  private async getUserProfile(uid: string): Promise<User> {
    const userRef = doc(this.firestore, 'users', uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      const data = userSnap.data();
      return {
        uid: data['uid'],
        email: data['email'],
        displayName: data['displayName'],
        photoURL: data['photoURL'],
        status: data['status'] || 'offline',
        lastSeen: data['lastSeen']?.toDate(),
        isTyping: false
      };
    } else {
      // If user profile doesn't exist, create a basic one
      const firebaseUser = this.auth.currentUser;
      if (firebaseUser) {
        const basicUser: User = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
          photoURL: firebaseUser.photoURL || undefined,
          status: 'online',
          lastSeen: new Date(),
          isTyping: false
        };
        
        // Create the user profile in Firestore
        const userProfileData: UserProfile = {
          uid: basicUser.uid,
          email: basicUser.email,
          displayName: basicUser.displayName,
          bio: '',
          createdAt: new Date(),
          updatedAt: new Date()
        };
        
        // Only add photoURL if it's not undefined
        if (basicUser.photoURL) {
          userProfileData.photoURL = basicUser.photoURL;
        }
        
        await this.createUserProfile(userProfileData);
        
        return basicUser;
      } else {
        throw new Error('No authenticated user found');
      }
    }
  }

  private async updateUserStatus(uid: string, status: 'online' | 'offline' | 'away'): Promise<void> {
    const userRef = doc(this.firestore, 'users', uid);
    await updateDoc(userRef, {
      status: status,
      lastSeen: new Date()
    });
  }

  getCurrentUser(): User | null {
    return this.currentUser();
  }

  getCurrentUserSignal() {
    return this.currentUser;
  }

  isUserAuthenticated(): boolean {
    return this.isAuthenticated();
  }

  getAuthStateSignal() {
    return this.isAuthenticated;
  }

  getCurrentUserObservable(): Observable<User | null> {
    return from(this.auth.currentUser ? Promise.resolve(this.currentUser()) : Promise.resolve(null));
  }

  // Method to create user profile for existing Firebase Auth users
  async createProfileForExistingUser(): Promise<void> {
    const firebaseUser = this.auth.currentUser;
    if (!firebaseUser) {
      throw new Error('No authenticated user');
    }

    try {
      // Check if profile already exists
      const userRef = doc(this.firestore, 'users', firebaseUser.uid);
      const userSnap = await getDoc(userRef);
      
      if (!userSnap.exists()) {
        // Create profile for existing user
        const user: UserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
          photoURL: firebaseUser.photoURL || undefined,
          bio: '',
          createdAt: new Date(),
          updatedAt: new Date()
        };
        
        await this.createUserProfile(user);
      }
    } catch (error) {
      console.error('Error creating profile for existing user:', error);
      throw error;
    }
  }
}
