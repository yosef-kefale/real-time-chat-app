import { Component, Input, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { ChatService } from '../../../services/chat';
import { AuthService } from '../../../services/auth';
import { Message } from '../../../models/message.model';
import { User } from '../../../models/user.model';

@Component({
  selector: 'app-message-list',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatTooltipModule
  ],
  templateUrl: './message-list.html',
  styleUrl: './message-list.scss'
})
export class MessageListComponent implements OnInit, OnDestroy {
  @Input() roomId!: string;
  
  messages = signal<Message[]>([]);
  currentUser = signal<User | null>(null);
  typingUsers = signal<string[]>([]);
  
  private subscriptions: Subscription[] = [];

  constructor(
    private chatService: ChatService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.currentUser.set(this.authService.getCurrentUser());
    
    if (this.roomId) {
      this.loadMessages();
      this.listenToTyping();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private loadMessages(): void {
    const messagesSub = this.chatService.getMessages(this.roomId).subscribe(messages => {
      this.messages.set(messages);
      this.scrollToBottom();
    });
    this.subscriptions.push(messagesSub);
  }

  private listenToTyping(): void {
    const typingSub = this.chatService.getTypingUsers(this.roomId).subscribe(users => {
      this.typingUsers.set(users);
    });
    this.subscriptions.push(typingSub);
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const messagesContainer = document.querySelector('.messages-container');
      if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
      }
    }, 100);
  }

  isOwnMessage(message: Message): boolean {
    return message.senderId === this.currentUser()?.uid;
  }

  getMessageTime(message: Message): string {
    const date = new Date(message.timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  async addReaction(messageId: string, emoji: string): Promise<void> {
    try {
      await this.chatService.addReaction(this.roomId, messageId, emoji);
    } catch (error) {
      console.error('Error adding reaction:', error);
    }
  }

  async editMessage(message: Message): Promise<void> {
    const newContent = prompt('Edit message:', message.content);
    if (newContent && newContent !== message.content) {
      try {
        await this.chatService.editMessage(this.roomId, message.id, newContent);
      } catch (error) {
        console.error('Error editing message:', error);
      }
    }
  }

  async deleteMessage(messageId: string): Promise<void> {
    if (confirm('Are you sure you want to delete this message?')) {
      try {
        await this.chatService.deleteMessage(this.roomId, messageId);
      } catch (error) {
        console.error('Error deleting message:', error);
      }
    }
  }

  getReactionCount(reactions: any[], emoji: string): number {
    const reaction = reactions.find(r => r.emoji === emoji);
    return reaction ? reaction.userIds.length : 0;
  }

  hasUserReacted(reactions: any[], emoji: string): boolean {
    const reaction = reactions.find(r => r.emoji === emoji);
    return reaction ? reaction.userIds.includes(this.currentUser()?.uid) : false;
  }

  getMessageTypeIcon(message: Message): string {
    switch (message.type) {
      case 'image': return 'image';
      case 'file': return 'attach_file';
      case 'emoji': return 'emoji_emotions';
      default: return 'chat';
    }
  }
}
