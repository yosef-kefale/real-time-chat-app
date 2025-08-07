import { Injectable, signal } from '@angular/core';
import { Firestore, doc, setDoc, updateDoc, onSnapshot, deleteDoc, getDoc, collection, DocumentChange } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { User } from '../models/user.model';
import { AuthService } from './auth';
import { AudioService } from './audio.service';

export interface CallOffer {
  id: string;
  callerId: string;
  callerName: string;
  receiverId: string;
  receiverName: string;
  type: 'audio' | 'video';
  status: 'pending' | 'accepted' | 'rejected' | 'ended';
  timestamp: Date;
  roomId?: string;
  offer?: RTCSessionDescriptionInit;
}

export interface CallSignal {
  type: 'offer' | 'answer' | 'ice-candidate' | 'hangup';
  data: any;
  from: string;
  to: string;
  callId?: string;
}

@Injectable({
  providedIn: 'root'
})
export class CallService {
  private localStream = signal<MediaStream | null>(null);
  private remoteStream = signal<MediaStream | null>(null);
  private peerConnection = signal<RTCPeerConnection | null>(null);
  private currentCall = signal<CallOffer | null>(null);
  private isInCall = signal(false);
  private isCaller = signal(false);

  constructor(
    private firestore: Firestore,
    private authService: AuthService,
    private audioService: AudioService
  ) {}

  // Initialize WebRTC peer connection
  private createPeerConnection(): RTCPeerConnection {
    const configuration: RTCConfiguration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    const pc = new RTCPeerConnection(configuration);

    // Add local stream tracks to peer connection
    const localStream = this.localStream();
    if (localStream) {
      localStream.getTracks().forEach(track => {
        pc.addTrack(track, localStream);
      });
    }

    // Handle incoming remote stream
    pc.ontrack = (event) => {
      this.remoteStream.set(event.streams[0]);
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        // Serialize the ICE candidate for Firestore
        const candidateData = {
          candidate: event.candidate.candidate,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          sdpMid: event.candidate.sdpMid
        };
        
        this.sendSignal({
          type: 'ice-candidate',
          data: candidateData,
          from: this.currentCall()?.callerId || '',
          to: this.currentCall()?.receiverId || ''
        });
      }
    };

    return pc;
  }

  // Start a call (as caller)
  async startCall(receiverId: string, receiverName: string, type: 'audio' | 'video'): Promise<string> {
    try {
      console.log('CallService: Starting call', { receiverId, receiverName, type });
      
      // Get user media
      const constraints: MediaStreamConstraints = {
        audio: true,
        video: type === 'video'
      };

      console.log('CallService: Requesting user media...');
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log('CallService: Got user media stream');
      this.localStream.set(stream);

      // Get current user info
      const currentUser = this.authService.getCurrentUser();
      if (!currentUser) {
        throw new Error('No current user found');
      }

      // Create peer connection
      const pc = this.createPeerConnection();
      this.peerConnection.set(pc);

      // Create WebRTC offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Create call offer
      const callOffer: CallOffer = {
        id: this.generateCallId(),
        callerId: currentUser.uid,
        callerName: currentUser.displayName,
        receiverId,
        receiverName,
        type,
        status: 'pending',
        timestamp: new Date(),
        offer: offer
      };

      console.log('CallService: Created call offer', callOffer);

      // Save call offer to Firestore
      const callRef = doc(this.firestore, 'calls', callOffer.id);
      await setDoc(callRef, callOffer);
      console.log('CallService: Saved call offer to Firestore');

      // Send offer signal to the receiver
      const signalData = {
        type: 'offer' as const,
        data: {
          type: offer.type,
          sdp: offer.sdp
        },
        from: currentUser.uid,
        to: receiverId,
        callId: callOffer.id
      };
      
      console.log('CallService: About to send signal:', signalData);
      await this.sendSignal(signalData);
      console.log('CallService: Sent offer signal to receiver');

      this.currentCall.set(callOffer);
      this.isInCall.set(true);
      this.isCaller.set(true);

      // Start ringback tone for caller
      this.audioService.playRingback();

      console.log('CallService: Call started successfully');
      return callOffer.id;
    } catch (error) {
      console.error('CallService: Error starting call:', error);
      throw error;
    }
  }

  // Answer a call (as receiver)
  async answerCall(callId: string, callerId: string, callerName: string): Promise<void> {
    try {
      // Get user media
      const call = this.currentCall();
      if (!call) return;

      const constraints: MediaStreamConstraints = {
        audio: true,
        video: call.type === 'video'
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.localStream.set(stream);

      // Create peer connection
      const pc = this.createPeerConnection();
      this.peerConnection.set(pc);

      // Get call offer and create answer
      const callData = await this.getCallOffer(callId);
      if (callData) {
        const offer = new RTCSessionDescription({
          type: 'offer',
          sdp: callData.sdp || ''
        });
        await pc.setRemoteDescription(offer);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        // Send answer signal
        this.sendSignal({
          type: 'answer',
          data: {
            type: answer.type,
            sdp: answer.sdp
          },
          from: call.receiverId,
          to: call.callerId
        });
      }

      // Update call status
      await this.updateCallStatus(callId, 'accepted');
      this.isInCall.set(true);
      this.isCaller.set(false);
    } catch (error) {
      console.error('Error answering call:', error);
      throw error;
    }
  }

  // Handle incoming call offer
  async handleIncomingCall(callId: string): Promise<void> {
    try {
      const call = await this.getCallOffer(callId);
      if (!call) return;

      this.currentCall.set(call);

      // Create peer connection
      const pc = this.createPeerConnection();
      this.peerConnection.set(pc);

      // Set remote description if offer exists
      if (call.offer) {
        await pc.setRemoteDescription(new RTCSessionDescription(call.offer));

        // Create answer
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        // Send answer signal
        this.sendSignal({
          type: 'answer',
          data: {
            type: answer.type,
            sdp: answer.sdp
          },
          from: call.receiverId,
          to: call.callerId
        });
      }

      // Update call status
      await this.updateCallStatus(callId, 'accepted');
      this.isInCall.set(true);
      this.isCaller.set(false);
    } catch (error) {
      console.error('Error handling incoming call:', error);
      throw error;
    }
  }

  // End call
  async endCall(): Promise<void> {
    try {
      const call = this.currentCall();
      if (!call) return;

      // Close peer connection
      const pc = this.peerConnection();
      if (pc) {
        pc.close();
        this.peerConnection.set(null);
      }

      // Stop local stream
      const localStream = this.localStream();
      if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        this.localStream.set(null);
      }

      // Clear remote stream
      this.remoteStream.set(null);

      // Update call status
      await this.updateCallStatus(call.id, 'ended');

      // Send hangup signal
      this.sendSignal({
        type: 'hangup',
        data: null,
        from: this.isCaller() ? call.callerId : call.receiverId,
        to: this.isCaller() ? call.receiverId : call.callerId
      });

      // Stop audio
      this.audioService.stopAudio();

      // Reset state
      this.currentCall.set(null);
      this.isInCall.set(false);
      this.isCaller.set(false);
    } catch (error) {
      console.error('Error ending call:', error);
      throw error;
    }
  }

  // Reject call
  async rejectCall(callId: string): Promise<void> {
    try {
      await this.updateCallStatus(callId, 'rejected');
      this.currentCall.set(null);
      this.isInCall.set(false);
    } catch (error) {
      console.error('Error rejecting call:', error);
      throw error;
    }
  }

  // Listen for incoming calls
  listenForIncomingCalls(userId: string): Observable<CallOffer[]> {
    return new Observable(observer => {
      console.log('CallService: Setting up incoming calls listener for user:', userId);
      
      // Listen to the calls collection for calls where this user is the receiver
      const callsQuery = collection(this.firestore, 'calls');
      
      const unsubscribe = onSnapshot(callsQuery, (snapshot: any) => {
        snapshot.docChanges().forEach((change: DocumentChange<any>) => {
          if (change.type === 'added') {
            const callData = change.doc.data() as CallOffer;
            console.log('CallService: Call document change:', callData);
            
            // Check if this is an incoming call for the current user
            if (callData.receiverId === userId && callData.status === 'pending') {
              console.log('CallService: Found incoming call for user:', userId);
              observer.next([callData]);
            }
          }
        });
      }, (error: any) => {
        console.error('CallService: Error listening for incoming calls:', error);
      });

      return unsubscribe;
    });
  }

  // Send WebRTC signal
  private async sendSignal(signal: CallSignal): Promise<void> {
    try {
      console.log('CallService: Sending signal:', signal);
      const signalRef = doc(this.firestore, 'signals', this.generateSignalId());
      await setDoc(signalRef, {
        ...signal,
        timestamp: new Date()
      });
      console.log('CallService: Signal sent successfully');
    } catch (error) {
      console.error('CallService: Error sending signal:', error);
      throw error;
    }
  }

  // Listen for WebRTC signals
  listenForSignals(userId: string): Observable<CallSignal> {
    return new Observable(observer => {
      console.log('CallService: Starting to listen for signals for user:', userId);
      
      // Listen to the signals collection for signals sent to this user
      const signalsQuery = collection(this.firestore, 'signals');
      
      const unsubscribe = onSnapshot(signalsQuery, (snapshot: any) => {
        snapshot.docChanges().forEach((change: DocumentChange<any>) => {
          if (change.type === 'added') {
            const signalData = change.doc.data() as CallSignal;
            console.log('CallService: Received signal:', signalData);
            
            // Only process signals sent to this user
            if (signalData.to === userId) {
              console.log('CallService: Processing signal for user:', userId);
              observer.next(signalData);
            }
          }
        });
      }, (error: any) => {
        console.error('CallService: Error listening for signals:', error);
      });

      return unsubscribe;
    });
  }

  // Helper methods
  private generateCallId(): string {
    return 'call_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  private generateSignalId(): string {
    return 'signal_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  async getCallOffer(callId: string): Promise<any> {
    const callRef = doc(this.firestore, 'calls', callId);
    const callDoc = await getDoc(callRef);
    return callDoc.exists() ? callDoc.data() : null;
  }

  private async updateCallStatus(callId: string, status: CallOffer['status']): Promise<void> {
    const callRef = doc(this.firestore, 'calls', callId);
    await updateDoc(callRef, { status });
  }

  // Getters
  getLocalStream() {
    return this.localStream;
  }

  getRemoteStream() {
    return this.remoteStream;
  }

  getCurrentCall() {
    return this.currentCall;
  }

  isInCallSignal() {
    return this.isInCall;
  }

  isCallerSignal() {
    return this.isCaller;
  }

  getPeerConnection() {
    return this.peerConnection;
  }
} 