import { Component, Input, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { ChatService } from '../../../services/chat';
import { AuthService } from '../../../services/auth';

@Component({
  selector: 'app-message-input',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatSnackBarModule
  ],
  templateUrl: './message-input.html',
  styleUrl: './message-input.scss'
})
export class MessageInputComponent implements OnInit, OnDestroy {
  @Input() roomId!: string;
  
  messageForm: FormGroup;
  isTyping = signal(false);
  isSending = signal(false);
  selectedFile: File | null = null;
  
  private typingSubscription?: Subscription;
  private typingTimeout?: any;

  constructor(
    private fb: FormBuilder,
    private chatService: ChatService,
    private authService: AuthService,
    private snackBar: MatSnackBar
  ) {
    this.messageForm = this.fb.group({
      message: ['', [Validators.required, Validators.maxLength(1000)]]
    });
  }

  ngOnInit(): void {
    this.setupTypingIndicator();
  }

  ngOnDestroy(): void {
    this.typingSubscription?.unsubscribe();
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }
  }

  private setupTypingIndicator(): void {
    this.typingSubscription = this.messageForm.get('message')?.valueChanges
      .pipe(
        debounceTime(500),
        distinctUntilChanged()
      )
      .subscribe(value => {
        if (value && value.trim().length > 0) {
          this.startTyping();
        } else {
          this.stopTyping();
        }
      });
  }

  private startTyping(): void {
    if (!this.isTyping()) {
      this.isTyping.set(true);
      this.chatService.updateTypingStatus(this.roomId, true);
    }
  }

  private stopTyping(): void {
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }
    
    this.typingTimeout = setTimeout(() => {
      this.isTyping.set(false);
      this.chatService.updateTypingStatus(this.roomId, false);
    }, 1000);
  }

  async onSubmit(): Promise<void> {
    if (this.messageForm.valid && !this.isSending()) {
      this.isSending.set(true);
      
      try {
        const message = this.messageForm.get('message')?.value;
        await this.chatService.sendMessage(this.roomId, message);
        
        this.messageForm.reset();
        this.stopTyping();
        this.selectedFile = null;
      } catch (error) {
        console.error('Error sending message:', error);
        this.snackBar.open('Failed to send message. Please try again.', 'Close', {
          duration: 3000,
          horizontalPosition: 'center',
          verticalPosition: 'bottom'
        });
      } finally {
        this.isSending.set(false);
      }
    }
  }

  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) { // 10MB limit
              this.snackBar.open('File size must be less than 10MB', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
        return;
      }
      
      this.selectedFile = file;
      this.snackBar.open(`File selected: ${file.name}`, 'Close', {
        duration: 2000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom'
      });
    }
  }

  removeSelectedFile(): void {
    this.selectedFile = null;
  }

  async sendFile(): Promise<void> {
    if (!this.selectedFile || this.isSending()) return;

    this.isSending.set(true);
    
    try {
      // In a real implementation, you would upload the file to Firebase Storage
      // and get the download URL, then send the message with file data
      const fileData = {
        url: 'placeholder-url', // This would be the actual file URL
        name: this.selectedFile.name,
        size: this.selectedFile.size
      };
      
      await this.chatService.sendMessage(
        this.roomId, 
        `Sent file: ${this.selectedFile.name}`, 
        'file', 
        fileData
      );
      
      this.selectedFile = null;
    } catch (error) {
      console.error('Error sending file:', error);
              this.snackBar.open('Failed to send file. Please try again.', 'Close', {
          duration: 3000,
          horizontalPosition: 'center',
          verticalPosition: 'bottom'
        });
    } finally {
      this.isSending.set(false);
    }
  }

  sendEmoji(emoji: string): void {
    const currentMessage = this.messageForm.get('message')?.value || '';
    this.messageForm.patchValue({
      message: currentMessage + emoji
    });
  }

  onKeyPress(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.onSubmit();
    }
  }

  getSelectedFileName(): string {
    return this.selectedFile ? this.selectedFile.name : '';
  }

  getFileSize(): string {
    if (!this.selectedFile) return '';
    const sizeInKB = this.selectedFile.size / 1024;
    return sizeInKB > 1024 
      ? `${(sizeInKB / 1024).toFixed(1)} MB` 
      : `${sizeInKB.toFixed(1)} KB`;
  }
}
