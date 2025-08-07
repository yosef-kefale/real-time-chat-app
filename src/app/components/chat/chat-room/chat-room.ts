import { Component, OnInit, OnDestroy, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Subscription, firstValueFrom } from 'rxjs';
import { AuthService } from '../../../services/auth';
import { ChatService } from '../../../services/chat';
import { NotificationService } from '../../../services/notification';
import { UserListService } from '../../../services/user-list';
import { User } from '../../../models/user.model';
import { ChatRoom } from '../../../models/message.model';
import { MessageListComponent } from '../message-list/message-list';
import { MessageInputComponent } from '../message-input/message-input';
import { UserSelectionDialogComponent } from '../user-selection-dialog/user-selection-dialog';

@Component({
  selector: 'app-chat-room',
  standalone: true,
  imports: [
    CommonModule,
    MatSidenavModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatDialogModule,
    MessageListComponent,
    MessageInputComponent
  ],
  templateUrl: './chat-room.html',
  styleUrl: './chat-room.scss'
})
export class ChatRoomComponent implements OnInit, OnDestroy {
  currentUser = signal<User | null>(null);
  chatRooms = signal<ChatRoom[]>([]);
  currentRoom = signal<ChatRoom | null>(null);
  isOnline = signal(true);
  unreadCount = signal(0);
  isDemoMode = signal(false);
  
  private subscriptions: Subscription[] = [];

  constructor(
    private authService: AuthService,
    private chatService: ChatService,
    private notificationService: NotificationService,
    private userListService: UserListService,
    private router: Router,
    private snackBar: MatSnackBar,
    private dialog: MatDialog
  ) {
    // Set up effects for signal changes
    effect(() => {
      const user = this.authService.getCurrentUserSignal()();
      this.currentUser.set(user);
      
      // If no user is authenticated, enable demo mode
      if (!user) {
        this.isDemoMode.set(true);
        this.setupDemoUser();
      } else {
        this.isDemoMode.set(false);
      }
    });

    effect(() => {
      const count = this.notificationService.getUnreadCountSignal()();
      this.unreadCount.set(count);
    });
  }

  ngOnInit(): void {
    this.initializeChat();
    this.checkOnlineStatus();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private setupDemoUser(): void {
    // Create a demo user for demonstration purposes
    const demoUser: User = {
      uid: 'demo-user-123',
      email: 'demo@example.com',
      displayName: 'Demo User',
      photoURL: undefined,
      status: 'online',
      lastSeen: new Date(),
      isTyping: false
    };
    this.currentUser.set(demoUser);
  }

  private initializeChat(): void {
    const user = this.authService.getCurrentUser();
    
    if (!user && !this.isDemoMode()) {
      // If no user and not in demo mode, redirect to login
      this.router.navigate(['/login']);
      return;
    }

    if (this.isDemoMode()) {
      this.setupDemoUser();
      this.setupDemoRooms();
    } else {
      this.currentUser.set(user);
      
      // Load user's chat rooms
      const roomsSub = this.chatService.getUserChatRooms().subscribe(rooms => {
        this.chatRooms.set(rooms);
        
        // Set first room as current if no room is selected
        if (rooms.length > 0 && !this.currentRoom()) {
          this.selectRoom(rooms[0]);
        }
      });

      this.subscriptions.push(roomsSub);
    }
  }

  private setupDemoRooms(): void {
    // Create demo chat rooms for demonstration
    const demoRooms: ChatRoom[] = [
      {
        id: 'demo-room-1',
        name: 'General Chat',
        type: 'group',
        participants: ['demo-user-123'],
        lastActivity: new Date(),
        createdAt: new Date(),
        createdBy: 'demo-user-123',
        isActive: true
      },
      {
        id: 'demo-room-2',
        name: 'Tech Discussion',
        type: 'group',
        participants: ['demo-user-123'],
        lastActivity: new Date(Date.now() - 3600000), // 1 hour ago
        createdAt: new Date(),
        createdBy: 'demo-user-123',
        isActive: true
      },
      {
        id: 'demo-room-3',
        name: 'Project Team',
        type: 'group',
        participants: ['demo-user-123'],
        lastActivity: new Date(Date.now() - 7200000), // 2 hours ago
        createdAt: new Date(),
        createdBy: 'demo-user-123',
        isActive: true
      }
    ];

    this.chatRooms.set(demoRooms);
    
    // Set first room as current
    if (demoRooms.length > 0) {
      this.selectRoom(demoRooms[0]);
    }
  }

  private checkOnlineStatus(): void {
    window.addEventListener('online', () => {
      this.isOnline.set(true);
      this.snackBar.open('You are back online!', 'Close', { duration: 3000 });
      if (!this.isDemoMode()) {
        this.chatService.processMessageQueue();
      }
    });

    window.addEventListener('offline', () => {
      this.isOnline.set(false);
      this.snackBar.open('You are offline. Messages will be queued.', 'Close', { duration: 5000 });
    });
  }

  selectRoom(room: ChatRoom): void {
    this.currentRoom.set(room);
    if (!this.isDemoMode()) {
      this.chatService.setCurrentRoom(room);
    }
  }

  async createNewRoom(): Promise<void> {
    if (this.isDemoMode()) {
      this.snackBar.open('Demo mode: Room creation requires authentication', 'Close', { duration: 3000 });
      return;
    }

    try {
      // For now, let's create a simple group chat
      // In a real app, you'd have a proper UI for this
      const roomName = prompt('Enter room name:');
      if (!roomName) return;

      const roomId = await this.chatService.createChatRoom(roomName, [], 'group');
      this.snackBar.open('Room created successfully!', 'Close', { duration: 3000 });
      
      // Refresh chat rooms
      this.initializeChat();
      this.snackBar.open('Room created successfully!', 'Close', { duration: 3000 });
    } catch (error) {
      console.error('Error creating room:', error);
      this.snackBar.open('Failed to create room. Please try again.', 'Close', { duration: 5000 });
    }
  }

  async logout(): Promise<void> {
    if (this.isDemoMode()) {
      this.router.navigate(['/login']);
      this.snackBar.open('Demo mode ended. Please log in to continue.', 'Close', { duration: 3000 });
      return;
    }

    try {
      await this.authService.logout();
      this.router.navigate(['/login']);
      this.snackBar.open('Logged out successfully!', 'Close', { duration: 3000 });
    } catch (error) {
      console.error('Logout error:', error);
      this.snackBar.open('Logout failed. Please try again.', 'Close', { duration: 5000 });
    }
  }

  getRoomDisplayName(room: ChatRoom): string {
    if (room.type === 'direct') {
      // For direct messages, show the other user's name
      const otherParticipantId = room.participants.find(p => p !== this.currentUser()?.uid);
      
      if (otherParticipantId) {
        // Try to get the user's display name from the user list
        const users = this.userListService.getUsersSignal()();
        const otherUser = users.find(u => u.uid === otherParticipantId);
        
        if (otherUser) {
          return otherUser.displayName;
        }
      }
      // Fallback to room name if we can't find the user
      return room.name.replace('DM: ', '');
    }
    return room.name;
  }

  getLastMessagePreview(room: ChatRoom): string {
    if (room.lastMessage) {
      const content = room.lastMessage.content;
      return content.length > 30 ? content.substring(0, 30) + '...' : content;
    }
    return 'No messages yet';
  }

  getLastActivityTime(room: ChatRoom): string {
    const now = new Date();
    const lastActivity = room.lastActivity;
    const diffInMinutes = Math.floor((now.getTime() - lastActivity.getTime()) / (1000 * 60));

    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return `${Math.floor(diffInMinutes / 1440)}d ago`;
  }

  isCurrentRoom(room: ChatRoom): boolean {
    return this.currentRoom()?.id === room.id;
  }

  getUnreadCountForRoom(room: ChatRoom): number {
    // This would need to be implemented based on your unread message tracking
    return 0;
  }

  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  async startDirectMessage(): Promise<void> {
    if (this.isDemoMode()) {
      this.snackBar.open('Demo mode: Direct messaging requires authentication', 'Close', { duration: 3000 });
      return;
    }

    try {
      // Get all users using firstValueFrom
      const users = await firstValueFrom(this.userListService.getAllUsers());
      
      if (!users || users.length === 0) {
        this.snackBar.open('No other users found', 'Close', { duration: 3000 });
        return;
      }

      // Open user selection dialog
      const dialogRef = this.dialog.open(UserSelectionDialogComponent, {
        width: '400px',
        data: {
          users: users,
          currentUserId: this.currentUser()?.uid || ''
        }
      });

      dialogRef.afterClosed().subscribe((selectedUser: User | undefined) => {
        if (selectedUser) {
          this.createDirectMessageRoom(selectedUser);
        }
      });
    } catch (error) {
      console.error('Error starting direct message:', error);
      this.snackBar.open('Failed to start direct message', 'Close', { duration: 3000 });
    }
  }

  private async createDirectMessageRoom(selectedUser: User): Promise<void> {
    try {
      // Create a direct message room
      const roomName = `DM: ${selectedUser.displayName}`;
      const roomId = await this.chatService.createChatRoom(roomName, [selectedUser.uid], 'direct');
      
      this.snackBar.open(`Direct message created with ${selectedUser.displayName}!`, 'Close', { duration: 3000 });
      
      // Refresh chat rooms
      this.initializeChat();
    } catch (error) {
      console.error('Error creating direct message room:', error);
      this.snackBar.open('Failed to create direct message room', 'Close', { duration: 3000 });
    }
  }


}
