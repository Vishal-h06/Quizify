<div align="center">
  <img src="docs/banner.svg" alt="Quizify" width="100%" />
  <br/><br/>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-34D399?style=flat-square&labelColor=0F172A" alt="MIT License"/></a> <img src="https://img.shields.io/badge/Firebase-Firestore-FFCA28?style=flat-square&labelColor=0F172A" alt="Firestore"/> <img src="https://img.shields.io/badge/Realtime-WebSockets-818CF8?style=flat-square&labelColor=0F172A" alt="WebSockets"/>
</div>


Online Quiz Management System with an **Admin Dashboard**, **Question Bank**, **Friends Room**, **Leaderboard**, and **server-verified scoring** backed by React, Express, and Firebase/Firestore.

## Visual Showcase

<p align="center">
  <img src="src/assets/images/hero_quizify_workspace_1796748576629.jpg" alt="Quizify Workspace" width="90%" />
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="src/assets/images/thumb_computer_science_1796748571807.jpg" alt="Computer Science" width="100%"/><br/><sub><strong>Computer Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_mathematics_1796748576643.jpg" alt="Mathematics" width="100%"/><br/><sub><strong>Mathematics</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_natural_science_1796748575837.jpg" alt="Natural Science" width="100%"/><br/><sub><strong>Natural Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_business_strategy_1796748573712.jpg" alt="Business Strategy" width="100%"/><br/><sub><strong>Business Strategy</strong></sub></td>
  </tr>
</table>
---

## Features

- **Quiz Discovery & Play (`HomePage`, `QuizPlayPage`, `TakeCustomQuizPage`)** — Browse subject quizzes (Computer Science, Mathematics, Natural Science, Business Strategy) or launch custom assessments with interactive quiz runner controls and audio cues.
- **Create & Manage Quizzes (`CreateQuizPage`, `MyQuizzesPage`)** — Author custom quizzes, organize question banks, and share quizzes via `ShareQuizModal`.
- **Multiplayer Friends Room (`FriendsRoomPage`)** — Host or join live rooms with real-time updates (WebSockets via `ws`).
- **Leaderboards, Stats & Analytics (`LeaderboardPage`, `StatsPage`, `QuizAnalyticsPage`)** — Track rankings, personal performance metrics, and per-quiz analytics.
- **Authentication & Themes (`AuthPage`, `SettingsPage`)** — User sign-in via Firebase Authentication, avatar selection, customizable themes, and toast notifications.
- **Admin Dashboard (`AdminDashboardPage`)** — Administrative controls for managing quizzes, users, and server-verified scoring.
- **Security Rules & Spec** — Includes `firestore.rules`, `eslint.config.mjs` (with `@firebase/eslint-plugin-security-rules`), and `security_spec.md`.

## Visual Showcase

<p align="center">
  <img src="src/assets/images/hero_quizify_workspace_1796748576629.jpg" alt="Quizify Workspace" width="90%" />
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="src/assets/images/thumb_computer_science_1796748571807.jpg" alt="Computer Science" width="100%"/><br/><sub><strong>Computer Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_mathematics_1796748576643.jpg" alt="Mathematics" width="100%"/><br/><sub><strong>Mathematics</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_natural_science_1796748575837.jpg" alt="Natural Science" width="100%"/><br/><sub><strong>Natural Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_business_strategy_1796748573712.jpg" alt="Business Strategy" width="100%"/><br/><sub><strong>Business Strategy</strong></sub></td>
  </tr>
</table>
---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Lucide React, Motion |
| Backend | Node.js (Express 4, `ws`, `tsx`) |
| Auth & Data | Firebase, Cloud Firestore, Firebase Admin SDK |
| AI / Config | `@google/genai`, `dotenv`, Render deployment config (`render.yaml`) |

## Visual Showcase

<p align="center">
  <img src="src/assets/images/hero_quizify_workspace_1796748576629.jpg" alt="Quizify Workspace" width="90%" />
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="src/assets/images/thumb_computer_science_1796748571807.jpg" alt="Computer Science" width="100%"/><br/><sub><strong>Computer Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_mathematics_1796748576643.jpg" alt="Mathematics" width="100%"/><br/><sub><strong>Mathematics</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_natural_science_1796748575837.jpg" alt="Natural Science" width="100%"/><br/><sub><strong>Natural Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_business_strategy_1796748573712.jpg" alt="Business Strategy" width="100%"/><br/><sub><strong>Business Strategy</strong></sub></td>
  </tr>
</table>
---

## Getting Started

### Prerequisites

- **Node.js** `>=22.18.0` (see `.nvmrc`)
- **Bun** (a `bun.lock` is included) or **npm**

### Installation

```bash
git clone https://github.com/Vishal-h06/Quizify.git
cd Quizify
bun install
# or: npm install
```

### Environment Variables

Copy `.env.example` to `.env` and configure values as needed:

```bash
cp .env.example .env
```

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key (for server-side AI features when enabled). |
| `APP_URL` | Hosted application URL used for links/callbacks. |

### Firebase Setup

Review `firebase-applet-config.json` and `firestore.rules` before deploying to your own Firebase project. Keep API keys restricted by HTTP referrer in Google Cloud Console and never commit service-account credentials.

## Visual Showcase

<p align="center">
  <img src="src/assets/images/hero_quizify_workspace_1796748576629.jpg" alt="Quizify Workspace" width="90%" />
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="src/assets/images/thumb_computer_science_1796748571807.jpg" alt="Computer Science" width="100%"/><br/><sub><strong>Computer Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_mathematics_1796748576643.jpg" alt="Mathematics" width="100%"/><br/><sub><strong>Mathematics</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_natural_science_1796748575837.jpg" alt="Natural Science" width="100%"/><br/><sub><strong>Natural Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_business_strategy_1796748573712.jpg" alt="Business Strategy" width="100%"/><br/><sub><strong>Business Strategy</strong></sub></td>
  </tr>
</table>
---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start development server (`tsx server.ts`) |
| `npm start` | Start production server (`node server.ts`) |
| `npm run build` | Build frontend assets to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run lint:rules` | Lint `firestore.rules` with ESLint |
| `npm run clean` | Remove `dist` and `server.js` |

## Visual Showcase

<p align="center">
  <img src="src/assets/images/hero_quizify_workspace_1796748576629.jpg" alt="Quizify Workspace" width="90%" />
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="src/assets/images/thumb_computer_science_1796748571807.jpg" alt="Computer Science" width="100%"/><br/><sub><strong>Computer Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_mathematics_1796748576643.jpg" alt="Mathematics" width="100%"/><br/><sub><strong>Mathematics</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_natural_science_1796748575837.jpg" alt="Natural Science" width="100%"/><br/><sub><strong>Natural Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_business_strategy_1796748573712.jpg" alt="Business Strategy" width="100%"/><br/><sub><strong>Business Strategy</strong></sub></td>
  </tr>
</table>
---

## Project Structure

```text
├── server.ts                    # Express + WebSocket server & production static hosting
├── firestore.rules              # Cloud Firestore security rules
├── firebase-blueprint.json      # Firestore schema blueprint
├── security_spec.md             # Security architecture notes
├── render.yaml                  # Render deployment configuration
├── src/
│   ├── pages/                   # Home, Auth, Create, Play, FriendsRoom, Leaderboard, Analytics, Admin, Settings
│   ├── components/              # Layout shell, QuizRunner, ShareQuizModal, UI primitives
│   ├── contexts/                # AuthContext, ThemeContext, ToastContext
│   └── lib/                     # Firebase setup, audio, constants, themes, player identity
└── .env.example                 # Environment variable template
```

## Visual Showcase

<p align="center">
  <img src="src/assets/images/hero_quizify_workspace_1796748576629.jpg" alt="Quizify Workspace" width="90%" />
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="src/assets/images/thumb_computer_science_1796748571807.jpg" alt="Computer Science" width="100%"/><br/><sub><strong>Computer Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_mathematics_1796748576643.jpg" alt="Mathematics" width="100%"/><br/><sub><strong>Mathematics</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_natural_science_1796748575837.jpg" alt="Natural Science" width="100%"/><br/><sub><strong>Natural Science</strong></sub></td>
    <td align="center" width="25%"><img src="src/assets/images/thumb_business_strategy_1796748573712.jpg" alt="Business Strategy" width="100%"/><br/><sub><strong>Business Strategy</strong></sub></td>
  </tr>
</table>
---

## License

This project is licensed under the [MIT License](LICENSE).
