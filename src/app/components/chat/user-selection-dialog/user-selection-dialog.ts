import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';

import { User } from '../../../models/user.model';

export interface UserSelectionDialogData {
  users: User[];
  currentUserId: string;
}

@Component({
  selector: 'app-user-selection-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatListModule,
    MatIconModule
  ],
  template: `
    <h2 mat-dialog-title>Start Direct Message</h2>
    <mat-dialog-content>
      <p>Select a user to start a direct message with:</p>
      <mat-list>
        <mat-list-item 
          *ngFor="let user of data.users" 
          (click)="selectUser(user)"
          class="user-item"
          [class.selected]="selectedUser?.uid === user.uid"
        >
          <div matListItemAvatar class="user-avatar">
            <span>{{ user.displayName.charAt(0).toUpperCase() }}</span>
          </div>
          <div matListItemTitle>{{ user.displayName }}</div>
          <div matListItemLine>{{ user.email }}</div>
          <div matListItemMeta>
            <span class="status-indicator" [class.online]="user.status === 'online'">
              {{ user.status }}
            </span>
          </div>
        </mat-list-item>
      </mat-list>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button 
        mat-raised-button 
        color="primary" 
        [disabled]="!selectedUser"
        (click)="confirm()"
      >
        Start Chat
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .user-item {
      cursor: pointer;
      transition: background-color 0.2s ease;
    }
    
    .user-item:hover {
      background-color: #f5f5f5;
    }
    
    .user-item.selected {
      background-color: #e3f2fd;
    }
    
    .status-indicator {
      font-size: 12px;
      padding: 4px 8px;
      border-radius: 12px;
      background-color: #ccc;
      color: #666;
    }
    
    .status-indicator.online {
      background-color: #4caf50;
      color: white;
    }
    
    mat-avatar {
      background-color: #2196f3;
      color: white;
      font-weight: 600;
    }
  `]
})
export class UserSelectionDialogComponent {
  selectedUser: User | null = null;

  constructor(
    public dialogRef: MatDialogRef<UserSelectionDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: UserSelectionDialogData
  ) {}

  selectUser(user: User): void {
    this.selectedUser = user;
  }

  confirm(): void {
    if (this.selectedUser) {
      this.dialogRef.close(this.selectedUser);
    }
  }

  cancel(): void {
    this.dialogRef.close();
  }
} 