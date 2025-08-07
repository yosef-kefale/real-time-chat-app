import { Injectable, signal } from '@angular/core';
import { Firestore, collection, doc, addDoc, updateDoc, deleteDoc, query, orderBy, limit, onSnapshot, where, serverTimestamp, getDoc, setDoc } from '@angular/fire/firestore';
import { Observable, BehaviorSubject, combineLatest } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { Message, ChatRoom, MessageReaction } from '../models/message.model';
import { User } from '../models/user.model';
import { AuthService } from './auth';

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  private messages = signal<Message[]>([]);
  private chatRooms = signal<ChatRoom[]>([]);
  private currentRoom = signal<ChatRoom | null>(null);
  private typingUsers = signal<Set<string>>(new Set());
  private messageQueue = signal<Message[]>([]);

  constructor(
    private firestore: Firestore,
    private authService: AuthService
  ) {}

  // Create a new chat room
  async createChatRoom(name: string, participants: string[], type: 'direct' | 'group' = 'group'): Promise<string> {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) throw new Error('User not authenticated');

    const roomData: any = {
      name,
      type,
      participants: [...participants, currentUser.uid],
      lastActivity: serverTimestamp(),
      createdAt: serverTimestamp(),
      createdBy: currentUser.uid,
      isActive: true
    };

    const roomRef = await addDoc(collection(this.firestore, 'chatRooms'), roomData);
    return roomRef.id;
  }

  // Get real-time messages for a chat room
  getMessages(roomId: string): Observable<Message[]> {
    const messagesRef = collection(this.firestore, `chatRooms/${roomId}/messages`);
    const q = query(messagesRef, orderBy('timestamp', 'desc'), limit(50));

    return new Observable(observer => {
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const messages: Message[] = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          messages.push({
            id: doc.id,
            content: data['content'],
            senderId: data['senderId'],
            senderName: data['senderName'],
            senderPhotoURL: data['senderPhotoURL'],
            timestamp: data['timestamp']?.toDate() || new Date(),
            type: data['type'] || 'text',
            fileUrl: data['fileUrl'],
            fileName: data['fileName'],
            fileSize: data['fileSize'],
            reactions: data['reactions'] || [],
            isEdited: data['isEdited'] || false,
            editedAt: data['editedAt']?.toDate(),
            replyTo: data['replyTo']
          });
        });
        this.messages.set(messages.reverse());
        observer.next(messages);
      });

      return unsubscribe;
    });
  }

  // Send a message
  async sendMessage(roomId: string, content: string, type: 'text' | 'image' | 'file' | 'emoji' = 'text', fileData?: { url: string, name: string, size: number }): Promise<void> {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) throw new Error('User not authenticated');

    // Prepare message data without undefined values
    const messageData: any = {
      content,
      senderId: currentUser.uid,
      senderName: currentUser.displayName,
      timestamp: serverTimestamp(),
      type,
      reactions: [],
      isEdited: false
    };

    // Only add fields if they have values
    if (currentUser.photoURL) {
      messageData.senderPhotoURL = currentUser.photoURL;
    }
    if (fileData?.url) {
      messageData.fileUrl = fileData.url;
    }
    if (fileData?.name) {
      messageData.fileName = fileData.name;
    }
    if (fileData?.size) {
      messageData.fileSize = fileData.size;
    }

    try {
      const messagesRef = collection(this.firestore, `chatRooms/${roomId}/messages`);
      await addDoc(messagesRef, messageData);

      // Update room's last activity
      await this.updateRoomActivity(roomId);
    } catch (error) {
      console.error('Error sending message:', error);
      // Add to offline queue
      this.addToMessageQueue({ ...messageData, id: Date.now().toString(), timestamp: new Date() });
      throw error;
    }
  }

  // Update typing status
  async updateTypingStatus(roomId: string, isTyping: boolean): Promise<void> {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return;

    const typingRef = doc(this.firestore, `chatRooms/${roomId}/typing/${currentUser.uid}`);
    
    if (isTyping) {
      await setDoc(typingRef, {
        isTyping: true,
        timestamp: serverTimestamp()
      });
    } else {
      await setDoc(typingRef, {
        isTyping: false,
        timestamp: serverTimestamp()
      });
    }
  }

  // Listen to typing indicators
  getTypingUsers(roomId: string): Observable<string[]> {
    const currentUser = this.authService.getCurrentUser();
    const typingRef = collection(this.firestore, `chatRooms/${roomId}/typing`);
    const q = query(typingRef, where('isTyping', '==', true));

    return new Observable(observer => {
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const typingUsers: string[] = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          // Only include other users who are typing, not the current user
          if (data['isTyping'] && doc.id !== currentUser?.uid) {
            typingUsers.push(doc.id);
          }
        });
        this.typingUsers.set(new Set(typingUsers));
        observer.next(typingUsers);
      });

      return unsubscribe;
    });
  }

  // Get user's chat rooms
  getUserChatRooms(): Observable<ChatRoom[]> {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return new Observable(observer => observer.next([]));

    const roomsRef = collection(this.firestore, 'chatRooms');
    const q = query(roomsRef, where('participants', 'array-contains', currentUser.uid));

    return new Observable(observer => {
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const rooms: ChatRoom[] = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          rooms.push({
            id: doc.id,
            name: data['name'],
            type: data['type'],
            participants: data['participants'],
            lastMessage: data['lastMessage'],
            lastActivity: data['lastActivity']?.toDate() || new Date(),
            createdAt: data['createdAt']?.toDate() || new Date(),
            createdBy: data['createdBy'],
            isActive: data['isActive']
          });
        });
        this.chatRooms.set(rooms);
        observer.next(rooms);
      });

      return unsubscribe;
    });
  }

  // Edit a message
  async editMessage(roomId: string, messageId: string, newContent: string): Promise<void> {
    const messageRef = doc(this.firestore, `chatRooms/${roomId}/messages/${messageId}`);
    await updateDoc(messageRef, {
      content: newContent,
      isEdited: true,
      editedAt: serverTimestamp()
    });
  }

  // Delete a message
  async deleteMessage(roomId: string, messageId: string): Promise<void> {
    const messageRef = doc(this.firestore, `chatRooms/${roomId}/messages/${messageId}`);
    await deleteDoc(messageRef);
  }

  // Add reaction to message
  async addReaction(roomId: string, messageId: string, emoji: string): Promise<void> {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return;

    const messageRef = doc(this.firestore, `chatRooms/${roomId}/messages/${messageId}`);
    const messageDoc = await getDoc(messageRef);
    
    if (messageDoc.exists()) {
      const data = messageDoc.data();
      const reactions = data['reactions'] || [];
      const existingReaction = reactions.find((r: MessageReaction) => r.emoji === emoji);
      
      if (existingReaction) {
        if (existingReaction.userIds.includes(currentUser.uid)) {
          // Remove reaction
          existingReaction.userIds = existingReaction.userIds.filter((id: string) => id !== currentUser.uid);
          if (existingReaction.userIds.length === 0) {
            reactions.splice(reactions.indexOf(existingReaction), 1);
          }
        } else {
          // Add reaction
          existingReaction.userIds.push(currentUser.uid);
        }
      } else {
        // Create new reaction
        reactions.push({ emoji, userIds: [currentUser.uid] });
      }
      
      await updateDoc(messageRef, { reactions });
    }
  }

  // Update room activity
  private async updateRoomActivity(roomId: string): Promise<void> {
    const roomRef = doc(this.firestore, 'chatRooms', roomId);
    await updateDoc(roomRef, {
      lastActivity: serverTimestamp()
    });
  }

  // Offline message queue management
  private addToMessageQueue(message: Message): void {
    const queue = this.messageQueue();
    queue.push(message);
    this.messageQueue.set(queue);
  }

  // Process offline message queue when back online
  async processMessageQueue(): Promise<void> {
    const queue = this.messageQueue();
    if (queue.length === 0) return;

    for (const message of queue) {
      try {
        // Try to send each queued message
        // This would need to be implemented based on your offline strategy
    
      } catch (error) {
        console.error('Failed to process queued message:', error);
      }
    }

    // Clear the queue after processing
    this.messageQueue.set([]);
  }

  // Getters for signals
  getMessagesSignal() {
    return this.messages;
  }

  getChatRoomsSignal() {
    return this.chatRooms;
  }

  getCurrentRoomSignal() {
    return this.currentRoom;
  }

  getTypingUsersSignal() {
    return this.typingUsers;
  }

  setCurrentRoom(room: ChatRoom | null): void {
    this.currentRoom.set(room);
  }
}
