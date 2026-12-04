# Brand Sphere — Development Guide

## Quick Start

### 1. Install Dependencies

If you're having issues with PowerShell execution policy, use one of these methods:

**Option A: PowerShell**
```powershell
Set-Location "C:\path\to\brand-sphere"
npm.cmd install
```

**Option B: Command Prompt**
```cmd
cd "C:\path\to\brand-sphere"
npm.cmd install
```

### 2. Start Development Server

```bash
npm run dev
```

The app will be available at: **http://localhost:5173**

---

## Authentication and Development Data

There is no authentication bypass. Sign in or create an account to access workspace routes.
New accounts must complete onboarding. Feature screens currently use sample records and
per-account browser storage; they are not yet backed by workspace-scoped Firestore data.

---

## Available Routes

Workspace routes require authentication and completed onboarding:

- **http://localhost:5173/** — Overview Dashboard
- **http://localhost:5173/login** — Login Page (with editorial layout)
- **http://localhost:5173/signup** — Sign Up Page (with editorial layout)
- **http://localhost:5173/trends** — Trend Observatory
- **http://localhost:5173/competitors** — Competitive Landscape
- **http://localhost:5173/content** — Content Intelligence
- **http://localhost:5173/studio** — AI Studio
- **http://localhost:5173/recommendations** — Growth Opportunities
- **http://localhost:5173/reports** — Reports & Analysis
- **http://localhost:5173/saved** — Research Library
- **http://localhost:5173/notifications** — Activity Alerts
- **http://localhost:5173/profile** — Business Profile
- **http://localhost:5173/settings** — Settings
- **http://localhost:5173/admin** — Admin Console

---

## Testing Authentication

Create an account at `/signup`, then sign in at `/login`. Email/password accounts require a
password of at least eight characters. Workspace setup and onboarding use callable Cloud
Functions, so those functions must be deployed or available in the Firebase Emulator Suite.

### Firebase Authentication Setup

To enable real authentication:

1. **Go to Firebase Console**: https://console.firebase.google.com/
2. **Select Project**: `brand-sphere-2bb4d`
3. **Enable Authentication**:
   - Go to Authentication → Sign-in method
   - Enable **Email/Password**
   - Enable **Google** (optional)

4. **Enable Firestore**:
   - Go to Firestore Database
   - Click "Create database"
   - Deploy the repository's rules; do not leave the database in test mode

5. **Deploy Firestore and Storage Rules and Cloud Functions**:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage,functions
   ```

---

## Project Structure

```
src/
├── components/
│   ├── ui/              # Reusable UI components
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Card.tsx
│   │   └── ...
│   └── layout/          # Layout components
│       ├── AppShell.tsx # Main app wrapper
│       ├── Sidebar.tsx  # 232px sidebar
│       └── Topbar.tsx   # Search, date, notifications
├── features/
│   └── auth/            # Authentication pages
│       ├── LoginPage.tsx
│       └── SignUpPage.tsx
├── hooks/               # Custom React hooks
│   ├── useAuth.ts       # Firebase auth hook
│   ├── useWorkspace.ts  # Workspace data
│   └── ...
├── lib/
│   ├── firebase.ts      # Firebase config
│   └── utils.ts         # Utility functions
├── store/
│   └── ui.ts            # Zustand state
└── routes.tsx           # Route definitions
```

---

## Design System

The app follows the **Warm Editorial Intelligence** design system:

### Colors
- Background: `#F8F7F4` (warm paper)
- Surface: `#FFFFFF` (white cards)
- Primary: `#2563EB` (cobalt blue)
- Ink: `#17243A` (deep blue-black)
- Slate: `#4B5563` (muted text)

### Typography
- **Headings**: Newsreader (serif)
- **UI**: Inter (sans-serif)
- **Data/Numbers**: JetBrains Mono (monospace)

### Components
- **Control Radius**: 6px (buttons, inputs)
- **Card Radius**: 8px (containers)
- **Borders**: 1px hairline `#E5E7EB`
- **No heavy shadows** — uses tonal layers

---

## Development Tips

### Hot Reload
Vite provides instant hot module replacement. Changes to `.tsx` files will update immediately.

### TypeScript Errors
Run type checking:
```bash
npm run build
```
or
```bash
tsc --noEmit
```

### Tailwind Classes
All design tokens are configured in `tailwind.config.ts`. Use:
- `bg-background` for the warm paper background
- `bg-white` for card surfaces
- `text-ink` for primary text
- `text-slate` for secondary text
- `border-border` for 1px borders

### Component Library
Import UI components from `@/components/ui`:
```tsx
import { Button, Input, Card } from '@/components/ui'
```

### Icons
Use Material Symbols Outlined:
```tsx
<span className="material-symbols-outlined">dashboard</span>
```

---

## Next Steps

1. ✅ **Basic Setup Complete**: Layout, routing, auth pages
2. 🔄 **In Progress**: Feature page implementations
3. ⏳ **Pending**: Firebase rules, Cloud Functions, deployment

Check `DECISIONS.md` for implementation choices made during development.

---

## Troubleshooting

### npm install fails
Try using Command Prompt instead of PowerShell, or run PowerShell as Administrator.

### Page is blank
Check the browser console for errors. Make sure all dependencies are installed.

### Firebase errors
Ensure Firebase Auth providers, Firestore, Cloud Functions, and deployed rules are configured.

### TypeScript errors
The project uses strict mode. All components should have proper types.

---

**Happy Coding! 🚀**
