export interface Message {
  id: string;
  content: string;
  senderId: string;
  senderName: string;
  senderPhotoURL?: string;
  timestamp: Date;
  type: 'text' | 'image' | 'file' | 'emoji';
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  reactions?: MessageReaction[];
  isEdited?: boolean;
  editedAt?: Date;
  replyTo?: string; // ID of the message being replied to
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface ChatRoom {
  id: string;
  name: string;
  type: 'direct' | 'group';
  participants: string[];
  lastMessage?: Message;
  lastActivity: Date;
  createdAt: Date;
  createdBy: string;
  isActive: boolean;
} 