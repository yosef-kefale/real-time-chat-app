import { Injectable, signal } from '@angular/core';
import { AuthService } from './auth';
import { Message } from '../models/message.model';

export interface NotificationData {
  id: string;
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: any;
  timestamp: Date;
  read: boolean;
  type: 'message' | 'mention' | 'reaction' | 'system';
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private notifications = signal<NotificationData[]>([]);
  private unreadCount = signal(0);
  private permission = signal<NotificationPermission>('default');

  constructor(private authService: AuthService) {
    this.initializeNotifications();
  }

  private async initializeNotifications(): Promise<void> {
    // Check if browser supports notifications
    if ('Notification' in window) {
      this.permission.set(Notification.permission);
      
      // Request permission if not granted
      if (Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        this.permission.set(permission);
      }
    }
  }

  // Send browser notification
  async sendBrowserNotification(title: string, options: NotificationOptions = {}): Promise<void> {
    if (this.permission() !== 'granted') {
      console.warn('Notification permission not granted');
      return;
    }

    try {
      const notification = new Notification(title, {
        icon: '/assets/icons/chat-icon.png',
        badge: '/assets/icons/badge-icon.png',
        tag: 'chat-notification',
        requireInteraction: false,
        silent: false,
        ...options
      });

      // Auto close after 5 seconds
      setTimeout(() => {
        notification.close();
      }, 5000);

      // Handle notification click
      notification.onclick = () => {
        window.focus();
        notification.close();
        // You can add navigation logic here
      };
    } catch (error) {
      console.error('Error sending browser notification:', error);
    }
  }

  // Send in-app notification
  sendInAppNotification(notification: Omit<NotificationData, 'id' | 'timestamp' | 'read'>): void {
    const newNotification: NotificationData = {
      ...notification,
      id: Date.now().toString(),
      timestamp: new Date(),
      read: false
    };

    const currentNotifications = this.notifications();
    currentNotifications.unshift(newNotification);
    this.notifications.set(currentNotifications);
    this.updateUnreadCount();
  }

  // Handle new message notification
  handleNewMessage(message: Message, roomName: string): void {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser || message.senderId === currentUser.uid) {
      return; // Don't notify for own messages
    }

    const title = `New message from ${message.senderName}`;
    const body = message.content.length > 50 
      ? message.content.substring(0, 50) + '...' 
      : message.content;

    // Send browser notification
    this.sendBrowserNotification(title, {
      body: `${body} (${roomName})`,
      icon: message.senderPhotoURL || '/assets/icons/default-avatar.png',
      tag: `message-${message.id}`
    });

    // Send in-app notification
    this.sendInAppNotification({
      title,
      body,
      icon: message.senderPhotoURL,
      type: 'message',
      data: { messageId: message.id, roomName }
    });
  }

  // Handle mention notification
  handleMention(message: Message, roomName: string): void {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser) return;

    const title = `You were mentioned by ${message.senderName}`;
    const body = message.content;

    this.sendBrowserNotification(title, {
      body: `${body} (${roomName})`,
      icon: message.senderPhotoURL || '/assets/icons/default-avatar.png',
      tag: `mention-${message.id}`,
      requireInteraction: true
    });

    this.sendInAppNotification({
      title,
      body,
      icon: message.senderPhotoURL,
      type: 'mention',
      data: { messageId: message.id, roomName }
    });
  }

  // Handle reaction notification
  handleReaction(message: Message, emoji: string, reactorName: string): void {
    const currentUser = this.authService.getCurrentUser();
    if (!currentUser || message.senderId !== currentUser.uid) {
      return; // Only notify message author
    }

    const title = `${reactorName} reacted to your message`;
    const body = `${emoji} ${message.content.substring(0, 30)}...`;

    this.sendBrowserNotification(title, {
      body,
      icon: '/assets/icons/reaction-icon.png',
      tag: `reaction-${message.id}`
    });

    this.sendInAppNotification({
      title,
      body,
      icon: '/assets/icons/reaction-icon.png',
      type: 'reaction',
      data: { messageId: message.id, emoji, reactorName }
    });
  }

  // Mark notification as read
  markAsRead(notificationId: string): void {
    const notifications = this.notifications();
    const notification = notifications.find(n => n.id === notificationId);
    
    if (notification && !notification.read) {
      notification.read = true;
      this.notifications.set([...notifications]);
      this.updateUnreadCount();
    }
  }

  // Mark all notifications as read
  markAllAsRead(): void {
    const notifications = this.notifications();
    notifications.forEach(n => n.read = true);
    this.notifications.set([...notifications]);
    this.updateUnreadCount();
  }

  // Delete notification
  deleteNotification(notificationId: string): void {
    const notifications = this.notifications();
    const filteredNotifications = notifications.filter(n => n.id !== notificationId);
    this.notifications.set(filteredNotifications);
    this.updateUnreadCount();
  }

  // Clear all notifications
  clearAllNotifications(): void {
    this.notifications.set([]);
    this.updateUnreadCount();
  }

  // Update unread count
  private updateUnreadCount(): void {
    const count = this.notifications().filter(n => !n.read).length;
    this.unreadCount.set(count);
  }

  // Request notification permission
  async requestPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) {
      console.warn('This browser does not support notifications');
      return 'denied';
    }

    const permission = await Notification.requestPermission();
    this.permission.set(permission);
    return permission;
  }

  // Check if notifications are supported
  isSupported(): boolean {
    return 'Notification' in window;
  }

  // Check if permission is granted
  isPermissionGranted(): boolean {
    return this.permission() === 'granted';
  }

  // Getters for signals
  getNotificationsSignal() {
    return this.notifications;
  }

  getUnreadCountSignal() {
    return this.unreadCount;
  }

  getPermissionSignal() {
    return this.permission;
  }

  // Get unread notifications
  getUnreadNotifications(): NotificationData[] {
    return this.notifications().filter(n => !n.read);
  }

  // Get notifications by type
  getNotificationsByType(type: NotificationData['type']): NotificationData[] {
    return this.notifications().filter(n => n.type === type);
  }
}
