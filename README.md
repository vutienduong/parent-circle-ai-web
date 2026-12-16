# ParentCircle Frontend

Next.js 15 frontend application for ParentCircle - Vietnam's first smart parenting community platform powered by AI.

## Tech Stack

- **Framework**: Next.js 15 with App Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **UI Components**: Lucide React (icons)
- **Charts**: Recharts
- **HTTP Client**: Axios
- **State Management**: React Context API
- **Authentication**: JWT tokens
- **PWA Support**: Workbox (planned)
- **Social Sharing**: React Share

## Features Implemented

### Core Features
- **Authentication System**: Login/Register with JWT authentication
- **Communities**: Forum discussions with real-time interactions
- **AI Chat Assistant**: ParentChat AI for 24/7 parenting advice
- **Family Scheduler**: Smart calendar and task management
- **Marketplace**: Buy/sell used baby items with location-based search
- **Dashboard**: Analytics and engagement tracking

### Components
- **Navigation**: Bottom navigation with responsive design
- **Protected Routes**: Authentication guards for private pages
- **Error Boundary**: Graceful error handling
- **Loading States**: Loading spinners and skeletons

## Project Structure

```
frontend/
├── app/
│   ├── auth/
│   │   ├── login/          # Login page
│   │   └── register/       # Registration page
│   ├── communities/        # Community forums
│   │   └── [id]/          # Community detail page
│   ├── chat/              # AI Chat interface
│   ├── scheduler/         # Family calendar & tasks
│   ├── marketplace/       # Marketplace listings
│   │   └── [id]/         # Item detail page
│   ├── dashboard/         # Analytics dashboard
│   ├── components/        # Shared components
│   │   ├── Navigation.tsx
│   │   ├── ProtectedRoute.tsx
│   │   ├── ErrorBoundary.tsx
│   │   └── LoadingSpinner.tsx
│   └── lib/
│       ├── auth-context.tsx  # Authentication context
│       ├── providers.tsx     # App providers
│       └── types.ts          # TypeScript types
├── public/                # Static assets
├── tailwind.config.ts     # Tailwind configuration
├── next.config.ts         # Next.js configuration
└── package.json
```

## Getting Started

### Prerequisites

- Node.js 18 or higher
- npm or yarn
- Backend API running on `http://localhost:3003`

### Installation

1. Install dependencies:
```bash
npm install --legacy-peer-deps
```

2. Configure environment variables:
```bash
# Create .env.local file
PARENTCIRCLE_API_ORIGIN=http://127.0.0.1:3003
```

3. Start development server:
```bash
npm run dev
```

The application will be available at `http://localhost:3002`

### Build for Production

```bash
npm run build
npm start
```

## Available Scripts

- `npm run dev` - Start development server on port 3002
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint

## API Integration

The browser calls same-origin `/api/v1` routes; the server forwards only known ParentCircle endpoints to the configured Rails origin. No localhost address is embedded in browser requests. Without a server origin, requests return an explicit unavailable result. On an isolated hosted Preview, set server-only `PARENTCIRCLE_API_ORIGIN` to the verified **HTTPS** Rails QA origin (no path or credentials). Loopback is accepted only for explicit local development (the app uses port 3002; Rails can use 3003). No hosted Rails origin is assumed. Use Rails [draft #2](https://github.com/vutienduong/parent-circle-ai-api/pull/2) and synthetic data only; verify sign-in, unavailable, fallback and real-provider statuses separately. Do not send real family or child information in QA.

Route groups:

### Authentication
- `POST /api/v1/users` - Register new user
- `POST /api/v1/users/sign_in` - Login
- `DELETE /api/v1/users/sign_out` - Logout

### Communities
- `GET /api/v1/communities` - List communities
- `POST /api/v1/communities/:id/join` - Join community
- `GET /api/v1/communities/:id/posts` - Get community posts
- `POST /api/v1/posts` - Create post

### AI Chat
- `POST /api/v1/chat/query` - Send chat message

### Family Scheduler
- `GET /api/v1/family_events` - Get events
- `POST /api/v1/family_events` - Create event
- `GET /api/v1/tasks` - Get tasks
- `POST /api/v1/tasks` - Create task

### Marketplace
- `GET /api/v1/marketplace_items` - List items
- `POST /api/v1/marketplace_items` - Create listing
- `GET /api/v1/marketplace_items/:id` - Get item details

### Dashboard
- `GET /api/v1/dashboard/engagement` - Get engagement data
- `GET /api/v1/dashboard/stats` - Get statistics

## Authentication Flow

1. User registers or logs in via `/auth/login` or `/auth/register`
2. Backend returns JWT token and user data
3. Token stored in localStorage
4. Token sent in Authorization header for protected routes
5. Protected routes check authentication via `ProtectedRoute` component

## Key Technologies

### Next.js 15 Features
- **App Router**: File-based routing with React Server Components
- **TypeScript**: Type-safe development
- **Image Optimization**: Next.js Image component
- **Code Splitting**: Automatic route-based splitting

### Tailwind CSS
- Utility-first CSS framework
- Responsive design utilities
- Custom color palette for family-friendly UI
- Component-based styling

### State Management
- React Context API for global state
- `AuthContext` for authentication state
- Local state with React hooks

## Development Guidelines

### Component Structure
```tsx
// Use TypeScript for all components
import { FC } from 'react';

interface ComponentProps {
  // Define props
}

const Component: FC<ComponentProps> = ({ props }) => {
  // Component logic
  return (
    <div className="tailwind-classes">
      {/* JSX */}
    </div>
  );
};

export default Component;
```

### API Calls
```tsx
import axios from 'axios';

const API_URL = '/api/v1';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

### Error Handling
- Use ErrorBoundary for component errors
- Display user-friendly error messages
- Log errors for debugging

## Styling Guidelines

### Color Palette
- Primary: Indigo/Purple tones (#4F46E5)
- Secondary: Warm pastels
- Success: Green
- Warning: Yellow
- Error: Red
- Neutral: Gray scale

### Responsive Design
- Mobile-first approach
- Breakpoints: sm (640px), md (768px), lg (1024px), xl (1280px)
- Bottom navigation for mobile
- Side navigation for desktop

## Performance Optimization

- **Code Splitting**: Automatic with Next.js App Router
- **Image Optimization**: Use Next.js Image component
- **Lazy Loading**: Dynamic imports for heavy components
- **Caching**: Browser caching for static assets
- **API Optimization**: Debounce search queries

## Future Enhancements

### In Progress
- Mobile optimization and responsive refinements
- PWA implementation with service workers
- Offline mode with cached content

### Planned
- Push notifications
- Advanced AI features
- Social sharing improvements
- Performance monitoring

## Testing

```bash
# Offline routing/response fixture tests (Node 18+)
node --test tests/parentcircle-proxy.test.mjs

# E2E tests (coming soon)
npm run test:e2e
```

### Isolated Rails + Next smoke

From a machine with Ruby 3.3.8, Node 22, and a **dedicated disposable** local PostgreSQL running as fixture role `parentcircle_qa`, run `bash scripts/qa-parentcircle-offline.sh /path/to/credential-free-rails-checkout`. For local use, explicitly start a disposable Postgres instance on loopback (default 5432; override via `PARENTCIRCLE_QA_POSTGRES_PORT`), fixture password `local-fixture-only`, and install both repos' dependencies. Never point this at a shared or production database. The script creates a randomly named QA database, refuses Rails credential/dotenv files, leaves OpenAI disabled, uses signed synthetic users, and performs only loopback requests. The attached GitHub workflow provides the disposable Postgres fixture automatically; no protected variables or model tests are involved.

It checks no-backend 503, backend connected status, authenticated profile and validation, chat fallback provenance, and separate stored records for two synthetic users. It does not claim an OpenAI call or live deployment.

## Troubleshooting

### Common Issues

**Issue**: `npm install` fails
- **Solution**: Use `npm install --legacy-peer-deps`

**Issue**: API calls fail with CORS error
- **Solution**: Configure the server-side `PARENTCIRCLE_API_ORIGIN`. The browser only calls its own origin.

**Issue**: Authentication token expires
- **Solution**: Tokens expire after 24 hours. User must log in again.

**Issue**: Build fails with TypeScript errors
- **Solution**: Run `npm run lint` to see all errors and fix them

## Environment Variables

```bash
# .env.local
PARENTCIRCLE_API_ORIGIN=http://127.0.0.1:3003
NEXT_PUBLIC_APP_NAME=ParentCircle
```

## Deployment

### Vercel (Recommended)
1. Connect GitHub repository to Vercel
2. Set environment variables in Vercel dashboard
3. Do not deploy this draft to production. Verify web and Rails together in an isolated Preview first.

### Docker
```bash
# Build image
docker build -t parentcircle-frontend .

# Run container
docker run -p 3002:3002 parentcircle-frontend
```

## Contributing

1. Create feature branch: `git checkout -b feature/amazing-feature`
2. Commit changes: `git commit -m 'Add amazing feature'`
3. Push to branch: `git push origin feature/amazing-feature`
4. Open Pull Request

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## License

MIT License - See LICENSE file for details

## Contact

- **Project Repository**: [GitHub](https://github.com/your-username/parent-circle-ai)
- **Issues**: [GitHub Issues](https://github.com/your-username/parent-circle-ai/issues)

---

Built with ❤️ for Vietnamese parents
