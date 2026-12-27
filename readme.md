# Krikbuzz Live

**A Real-Time Cricket Live Score Application**

Krikbuzz Live is a real-time cricket scoring platform designed to provide users with live match updates, ball-by-ball commentary, detailed scorecards, and interactive cricket features. It delivers an engaging experience for cricket fans through a responsive interface and real-time communication.

## Features

- **Live Match Scores:** View real-time cricket scores and match progress.
- **Ball-by-Ball Commentary:** Follow every delivery with detailed commentary.
- **Match Scorecards:** View batting and bowling statistics, runs, wickets, overs, and other match details.
- **Playing XI:** Explore the playing eleven of both teams.
- **Live Match Updates:** Receive match updates through WebSocket communication.
- **Match Predictions:** Interactive match prediction functionality.
- **Leaderboard:** View player rankings and leaderboard information.
- **Live Chat:** Interact with other users through match-based chat.
- **User Authentication:** Secure authentication using JWT.
- **Push Notifications:** Support for browser push notifications.

## 🛠️ Tech Stack

### Frontend
- React.js
- JavaScript
- HTML5
- CSS3
- Axios
- Vite

### Backend
- Node.js
- Express.js
- REST APIs
- WebSockets

### Database and Services
- Supabase
- PostgreSQL
- JWT Authentication
- Web Push Notifications

### Deployment
- Frontend: Vercel
- Backend: Render
- Database: Supabase

## Project Structure

```text
Krikbuzz/
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   └── ChatBox.jsx
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx
│   │   │   └── MatchCentre.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   └── ...
│   ├── package.json
│   └── .env
│
├── server/
│   ├── routes/
│   ├── ...
│   ├── package.json
│   └── .env
│
├── README.md
└── ARCHITECTURE.md
```

## ⚙️ Installation and Setup

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- Git
- Supabase account

### 1. Install Backend Dependencies

```bash
cd server
npm install
```

Configure the backend environment variables in `server/.env` according to your server configuration.

### 2. Start the Backend

Run the start command defined in the server's `package.json`.

### 3. Install Frontend Dependencies

Open another terminal:

```bash
cd client
npm install
```

### 4. Configure Frontend Environment

Create a `.env` file inside the `client` directory:

```env
VITE_API_URL=https://krikbuzz-2c51.onrender.com
```

For production, replace the local URL with your deployed Render backend URL.

### 5. Start the Frontend

```bash
npm run dev
```

Open the local URL displayed by Vite in your browser.

## Deployment

Krikbuzz Live uses the following deployment setup:

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Supabase |

The frontend communicates with the deployed backend through REST APIs and WebSocket connections.

## Environment Variables

Keep sensitive credentials in environment files and never commit them to GitHub.

### Frontend

```env
VITE_API_URL=https://krikbuzz-2c51.onrender.com
```

### Backend

Configure the environment variables required by your backend, such as:

```env
PORT=5000

DATABASE_URL=my_db_url

JWT_SECRET=my_jwt_secret_key

VAPID_PUBLIC_KEY=my_vapid_public_key

VAPID_PRIVATE_KEY=my_vapid_private_key

VAPID_SUBJECT=mailto:myemail
```

## Application Workflow

1. Users open Krikbuzz Live through the frontend.
2. The frontend communicates with the backend using REST APIs.
3. The backend processes requests and interacts with the Supabase database.
4. WebSocket connections deliver real-time match and chat updates.
5. Users view live scores, commentary, scorecards, and other match information.

## Project Objective

The main objective of Krikbuzz Live is to provide cricket enthusiasts with a simple, interactive, and real-time platform to follow cricket matches, explore player statistics, and engage with other cricket fans.