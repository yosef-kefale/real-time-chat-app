# Real-Time Chat Application

A modern, real-time chat application built with Angular 20, Firebase, and Angular Material. This application demonstrates advanced Angular features including Signals, real-time messaging, authentication, and offline support.

## Features

### 🔐 Authentication
- User registration and login with Firebase Auth
- Secure user profile management
- Real-time authentication state management

### 💬 Real-Time Messaging
- Instant message delivery using Firestore
- Typing indicators
- Message reactions with emojis
- Message editing and deletion
- File attachments support

### 🎨 Modern UI/UX
- Beautiful Material Design interface
- Responsive design for all devices
- Dark/light theme support
- Smooth animations and transitions

### 📱 Advanced Features
- Offline message queuing
- Push notifications
- User status indicators (online/offline)
- Message search and filtering
- Emoji picker
- File sharing

### 🚀 Performance
- Angular Signals for reactive state management
- Lazy loading for optimal performance
- Real-time data synchronization
- Efficient message rendering

## Tech Stack

- **Frontend**: Angular 20, TypeScript
- **UI Framework**: Angular Material
- **Backend**: Firebase (Firestore, Auth, Storage)
- **State Management**: Angular Signals
- **Real-time**: Firestore real-time listeners
- **Styling**: SCSS with Material Design

## Prerequisites

Before running this application, make sure you have:

- Node.js (v18 or higher)
- npm or yarn
- Firebase project with Firestore enabled

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd real-time-chat-app
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up Firebase**
   - Create a new Firebase project at [Firebase Console](https://console.firebase.google.com/)
   - Enable Authentication (Email/Password)
   - Enable Firestore Database
   - Enable Storage (for file uploads)
   - Get your Firebase configuration

4. **Configure Firebase**
   - Update `src/environments/environment.ts` with your Firebase config:
   ```typescript
   export const environment = {
     production: false,
     firebase: {
       apiKey: "your-api-key",
       authDomain: "your-project.firebaseapp.com",
       projectId: "your-project-id",
       storageBucket: "your-project.appspot.com",
       messagingSenderId: "your-sender-id",
       appId: "your-app-id"
     }
   };
   ```

5. **Set up Firestore Security Rules**
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       // Users can read/write their own profile
       match /users/{userId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
       
       // Chat rooms - users can read/write if they are participants
       match /chatRooms/{roomId} {
         allow read, write: if request.auth != null && 
           request.auth.uid in resource.data.participants;
         
         // Messages in chat rooms
         match /messages/{messageId} {
           allow read, write: if request.auth != null && 
             request.auth.uid in get(/databases/$(database)/documents/chatRooms/$(roomId)).data.participants;
         }
         
         // Typing indicators
         match /typing/{userId} {
           allow read, write: if request.auth != null && 
             request.auth.uid in get(/databases/$(database)/documents/chatRooms/$(roomId)).data.participants;
         }
       }
     }
   }
   ```

6. **Run the application**
   ```bash
   npm start
   ```

7. **Open your browser**
   Navigate to `http://localhost:4200`

## Project Structure

```
src/
├── app/
│   ├── components/
│   │   ├── auth/
│   │   │   ├── login/
│   │   │   └── register/
│   │   ├── chat/
│   │   │   ├── chat-room/
│   │   │   ├── message-list/
│   │   │   ├── message-input/
│   │   │   └── user-list/
│   │   └── shared/
│   │       └── header/
│   ├── models/
│   │   ├── user.model.ts
│   │   └── message.model.ts
│   ├── services/
│   │   ├── auth.ts
│   │   ├── chat.ts
│   │   └── notification.ts
│   ├── app.config.ts
│   ├── app.routes.ts
│   └── app.ts
├── environments/
│   ├── environment.ts
│   └── environment.prod.ts
└── styles.scss
```

## Key Features Implementation

### Real-Time Messaging
- Uses Firestore real-time listeners for instant message updates
- Implements typing indicators with debounced updates
- Message reactions with real-time synchronization

### Offline Support
- Messages are queued when offline
- Automatic retry when connection is restored
- Local state management with Angular Signals

### Authentication
- Firebase Authentication integration
- User profile management
- Secure route guards
- Real-time user status updates

### File Sharing
- Firebase Storage integration
- File type validation
- Progress indicators
- Secure file access

## Available Scripts

- `npm start` - Start development server
- `npm run build` - Build for production
- `npm run test` - Run unit tests
- `npm run lint` - Run linting

## Deployment

1. **Build the application**
   ```bash
   npm run build
   ```

2. **Deploy to Firebase Hosting**
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase init hosting
   firebase deploy
   ```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.

## Support

For support and questions, please open an issue in the repository.

---

**Note**: Make sure to replace the Firebase configuration with your own project details before running the application.
