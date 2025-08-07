import { Component, OnInit, OnDestroy, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Subscription } from 'rxjs';
import { CallService, CallOffer } from '../../services/call';
import { AuthService } from '../../services/auth';
import { AudioService } from '../../services/audio.service';
import { User } from '../../models/user.model';

@Component({
  selector: 'app-call',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatSnackBarModule
  ],
  templateUrl: './call.component.html',
  styleUrl: './call.component.scss'
})
export class CallComponent implements OnInit, OnDestroy {
  currentUser = signal<User | null>(null);
  localStream = signal<MediaStream | null>(null);
  remoteStream = signal<MediaStream | null>(null);
  currentCall = signal<CallOffer | null>(null);
  isInCall = signal(false);
  isCaller = signal(false);
  isMuted = signal(false);
  isVideoEnabled = signal(true);
  isScreenSharing = signal(false);
  callDuration = signal(0);
  incomingCalls = signal<CallOffer[]>([]);
  
  private subscriptions: Subscription[] = [];
  private callTimer: any;

  constructor(
    private callService: CallService,
    private authService: AuthService,
    private audioService: AudioService,
    private snackBar: MatSnackBar
  ) {
    // Set up effects for signal changes
    effect(() => {
      const user = this.authService.getCurrentUserSignal()();
      this.currentUser.set(user);
    });

    effect(() => {
      const localStream = this.callService.getLocalStream()();
      this.localStream.set(localStream);
    });

    effect(() => {
      const remoteStream = this.callService.getRemoteStream()();
      this.remoteStream.set(remoteStream);
    });

    effect(() => {
      const currentCall = this.callService.getCurrentCall()();
      this.currentCall.set(currentCall);
    });

    effect(() => {
      const isInCall = this.callService.isInCallSignal()();
      this.isInCall.set(isInCall);
      
      if (isInCall) {
        this.startCallTimer();
      } else {
        this.stopCallTimer();
      }
    });

    effect(() => {
      const isCaller = this.callService.isCallerSignal()();
      this.isCaller.set(isCaller);
    });
  }

  ngOnInit(): void {
    this.setupCallListeners();
    this.requestNotificationPermission();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
    this.stopCallTimer();
  }

  private requestNotificationPermission(): void {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  private setupCallListeners(): void {
    const user = this.currentUser();
    if (!user) return;

    // Listen for incoming calls
    const incomingCallsSub = this.callService.listenForIncomingCalls(user.uid)
      .subscribe(calls => {
        console.log('CallComponent: Received incoming calls:', calls);
        this.incomingCalls.set(calls);
        
        // Play ringtone for new incoming calls
        if (calls.length > 0) {
          console.log('CallComponent: Playing ringtone for incoming call');
          this.audioService.playRingtone();
          
          // Show browser notification
          if ('Notification' in window && Notification.permission === 'granted') {
            const call = calls[0];
            new Notification('Incoming Call', {
              body: `${call.callerName} is calling you`,
              icon: '/assets/icons/icon-192x192.png',
              tag: 'incoming-call'
            });
          }
          
          // Auto-reject after 30 seconds if not answered
          setTimeout(() => {
            if (this.incomingCalls().length > 0) {
              console.log('CallComponent: Auto-rejecting unanswered call');
              this.rejectCall(calls[0]);
            }
          }, 30000);
        } else {
          this.audioService.stopAudio();
        }
      });

    // Listen for WebRTC signals
    const signalsSub = this.callService.listenForSignals(user.uid)
      .subscribe(signal => {
        console.log('CallComponent: Signal received in subscription:', signal);
        this.handleSignal(signal);
      });

    this.subscriptions.push(incomingCallsSub, signalsSub);
  }

  private handleSignal(signal: any): void {
    console.log('CallComponent: Received signal:', signal);
    
    switch (signal.type) {
      case 'answer':
        const pc = this.callService.getPeerConnection()();
        if (pc) {
          pc.setRemoteDescription(new RTCSessionDescription(signal.data));
        }
        break;
      case 'ice-candidate':
        const pc2 = this.callService.getPeerConnection()();
        if (pc2) {
          // Deserialize ICE candidate
          const candidate = new RTCIceCandidate({
            candidate: signal.data.candidate,
            sdpMLineIndex: signal.data.sdpMLineIndex,
            sdpMid: signal.data.sdpMid
          });
          pc2.addIceCandidate(candidate);
        }
        break;
      case 'hangup':
        this.endCall();
        break;
    }
  }

  // Start audio call
  async startAudioCall(receiverId: string, receiverName: string): Promise<void> {
    try {
      await this.callService.startCall(receiverId, receiverName, 'audio');
      this.snackBar.open('Audio call started', 'Close', {
        duration: 2000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    } catch (error) {
      console.error('Error starting audio call:', error);
      this.snackBar.open('Failed to start audio call', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  // Start video call
  async startVideoCall(receiverId: string, receiverName: string): Promise<void> {
    try {
      await this.callService.startCall(receiverId, receiverName, 'video');
      this.snackBar.open('Video call started', 'Close', {
        duration: 2000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    } catch (error) {
      console.error('Error starting video call:', error);
      this.snackBar.open('Failed to start video call', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  // Answer incoming call
  async answerCall(call: CallOffer): Promise<void> {
    try {
      // Stop ringtone
      this.audioService.stopAudio();
      
      await this.callService.answerCall(call.id, call.callerId, call.callerName);
      this.snackBar.open('Call answered', 'Close', {
        duration: 2000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    } catch (error) {
      console.error('Error answering call:', error);
      this.snackBar.open('Failed to answer call', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  // Reject incoming call
  async rejectCall(call: CallOffer): Promise<void> {
    try {
      // Stop ringtone
      this.audioService.stopAudio();
      
      await this.callService.rejectCall(call.id);
      this.snackBar.open('Call rejected', 'Close', {
        duration: 2000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    } catch (error) {
      console.error('Error rejecting call:', error);
      this.snackBar.open('Failed to reject call', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  // End current call
  async endCall(): Promise<void> {
    try {
      // Stop audio
      this.audioService.stopAudio();
      
      await this.callService.endCall();
      this.snackBar.open('Call ended', 'Close', {
        duration: 2000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    } catch (error) {
      console.error('Error ending call:', error);
      this.snackBar.open('Failed to end call', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  // Toggle mute
  toggleMute(): void {
    const localStream = this.localStream();
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        this.isMuted.set(!audioTrack.enabled);
      }
    }
  }

  // Toggle video
  toggleVideo(): void {
    const localStream = this.localStream();
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        this.isVideoEnabled.set(videoTrack.enabled);
      }
    }
  }

  // Toggle screen sharing
  async toggleScreenSharing(): Promise<void> {
    try {
      if (this.isScreenSharing()) {
        // Stop screen sharing
        const localStream = this.localStream();
        if (localStream) {
          const videoTrack = localStream.getVideoTracks()[0];
          if (videoTrack) {
            videoTrack.stop();
          }
        }
        this.isScreenSharing.set(false);
      } else {
        // Start screen sharing
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const localStream = this.localStream();
        if (localStream) {
          const videoTrack = screenStream.getVideoTracks()[0];
          const oldVideoTrack = localStream.getVideoTracks()[0];
          if (oldVideoTrack) {
            localStream.removeTrack(oldVideoTrack);
          }
          localStream.addTrack(videoTrack);
        }
        this.isScreenSharing.set(true);
      }
    } catch (error) {
      console.error('Error toggling screen sharing:', error);
      this.snackBar.open('Failed to toggle screen sharing', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  // Call timer
  private startCallTimer(): void {
    this.callDuration.set(0);
    this.callTimer = setInterval(() => {
      this.callDuration.set(this.callDuration() + 1);
    }, 1000);
  }

  private stopCallTimer(): void {
    if (this.callTimer) {
      clearInterval(this.callTimer);
      this.callTimer = null;
    }
  }

  // Format call duration
  formatCallDuration(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  }
} 