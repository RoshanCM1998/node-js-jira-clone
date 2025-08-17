# Frontend - Angular Application

This directory will contain the Angular frontend application for the Jira Board project.

## Setup Instructions

1. **Install Angular CLI** (if not already installed):
   ```bash
   npm install -g @angular/cli
   ```

2. **Create Angular Application**:
   ```bash
   cd frontend
   ng new jira-board-frontend --routing --style=scss
   ```

3. **Install Additional Dependencies**:
   ```bash
   npm install @angular/material @angular/cdk @angular/animations
   npm install @ngrx/store @ngrx/effects @ngrx/store-devtools
   npm install rxjs
   ```

## Recommended Features to Implement

### Core Components
- **Authentication**: Login, Register, Password Reset
- **Dashboard**: Overview of boards and recent tickets
- **Board View**: Kanban-style board with drag-and-drop
- **Ticket Management**: Create, edit, view ticket details
- **User Management**: Admin panel for user operations

### Suggested Angular Modules
- Authentication Module
- Dashboard Module
- Board Module
- Ticket Module
- User Management Module (Admin)
- Shared Module (Common components, pipes, directives)

### API Integration
The backend API is running on `http://localhost:3000` by default.

### Key API Endpoints
- `POST /api/auth/login` - User login
- `GET /api/boards` - Get all boards
- `GET /api/boards/:id` - Get board with columns and tickets
- `POST /api/tickets` - Create new ticket
- `PUT /api/tickets/:id/move` - Move ticket between columns

### State Management
Consider using NgRx for state management with the following stores:
- Auth Store (user authentication state)
- Board Store (current board data)
- Ticket Store (ticket operations)
- User Store (user management)

### UI Framework
Angular Material is recommended for consistent UI components:
- Mat-Card for ticket cards
- Mat-Drag-Drop for ticket movement
- Mat-Dialog for ticket details
- Mat-Toolbar for navigation
- Mat-Sidenav for board navigation