import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class AudioService {
  private ringtone: HTMLAudioElement | null = null;
  private ringback: HTMLAudioElement | null = null;
  private isRinging = false;

  constructor() {
    this.initializeAudio();
  }

  private initializeAudio(): void {
    // Create ringtone (for incoming calls)
    this.ringtone = new Audio();
    this.ringtone.src = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
    this.ringtone.loop = true;
    this.ringtone.volume = 0.3;

    // Create ringback (for outgoing calls)
    this.ringback = new Audio();
    this.ringback.src = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
    this.ringback.loop = true;
    this.ringback.volume = 0.2;
  }

  // Play ringtone for incoming calls
  playRingtone(): void {
    if (this.ringtone && !this.isRinging) {
      this.ringtone.play().catch(error => {
        console.log('Could not play ringtone:', error);
      });
      this.isRinging = true;
    }
  }

  // Play ringback for outgoing calls
  playRingback(): void {
    if (this.ringback && !this.isRinging) {
      this.ringback.play().catch(error => {
        console.log('Could not play ringback:', error);
      });
      this.isRinging = true;
    }
  }

  // Stop all audio
  stopAudio(): void {
    if (this.ringtone) {
      this.ringtone.pause();
      this.ringtone.currentTime = 0;
    }
    if (this.ringback) {
      this.ringback.pause();
      this.ringback.currentTime = 0;
    }
    this.isRinging = false;
  }

  // Play a short notification sound
  playNotification(): void {
    const notification = new Audio();
    notification.src = 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT';
    notification.volume = 0.4;
    notification.play().catch(error => {
      console.log('Could not play notification:', error);
    });
  }
} 