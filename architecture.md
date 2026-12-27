# Krikbuzz Live – System Architecture

## 1. Introduction

Krikbuzz Live is a real-time cricket live-score application built using a client-server architecture. The application uses React for the frontend, Node.js and Express.js for backend services, Supabase PostgreSQL for data storage, and WebSockets for real-time communication.

The architecture separates the presentation layer, application logic, data storage, and real-time communication to make the system easier to maintain and extend.

## 2. High-Level Architecture

```text
                  ┌──────────────────────┐
                  │        USER          │
                  │   Web Browser        │
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │    REACT FRONTEND    │
                  │                      │
                  │ Dashboard            │
                  │ Match Centre         │
                  │ Scorecards           │
                  │ Live Chat            │
                  │ Leaderboard          │
                  └──────────┬───────────┘
                             │
                ┌────────────┴────────────┐
                │                         │
          REST API Requests          WebSocket
                │                         │
                ▼                         ▼
          ┌──────────────────────────────────┐
          │       NODE.JS + EXPRESS          │
          │                                  │
          │ API Routes                       │
          │ Authentication                   │
          │ Match Management                 │
          │ Score Processing                 │
          │ Chat and Predictions             │
          │ Real-Time Communication          │
          └────────────────┬─────────────────┘
                           │
                           ▼
                  ┌──────────────────────┐
                  │   SUPABASE DATABASE  │
                  │     PostgreSQL       │
                  │                      │
                  │ Matches              │
                  │ Innings              │
                  │ Balls                │
                  │ Match Players        │
                  │ Other Application    │
                  │ Data                 │
                  └──────────────────────┘
```

## 3. Architecture Components

### 3.1 Frontend Layer

**Technology:** React.js, JavaScript, HTML, CSS, Vite

The frontend provides the user interface and handles user interactions.

Main responsibilities:

- Display live cricket match information.
- Show match scores and innings details.
- Display ball-by-ball commentary.
- Present batting and bowling scorecards.
- Display playing XI information.
- Provide match prediction and leaderboard interfaces.
- Support interactive match chat.
- Communicate with backend APIs using Axios.
- Establish WebSocket connections for real-time updates.

Important frontend modules:

| Module | Responsibility |
|---|---|
| Dashboard | Displays match-related information |
| MatchCentre | Displays live match details and scorecards |
| ChatBox | Provides interactive match chat |
| API Service | Centralizes backend API communication |

### 3.2 Backend Layer

**Technology:** Node.js and Express.js

The backend handles business logic, API requests, authentication, database operations, and real-time communication.

Main responsibilities:

- Handle frontend API requests.
- Retrieve match information.
- Process innings and ball information.
- Calculate match scores and player statistics.
- Manage match-related operations.
- Handle authentication and authorization.
- Support chat and prediction operations.
- Broadcast real-time updates using WebSockets.

### 3.3 Database Layer

**Technology:** Supabase PostgreSQL

Supabase PostgreSQL stores the application's structured data.

Important database entities:

| Table | Purpose |
|---|---|
| matches | Stores match information and status |
| innings | Stores innings details, runs, wickets, and legal balls |
| balls | Stores individual ball information and commentary |
| match_players | Stores team players and playing XI details |

The backend accesses the database to retrieve and update match information.

## 4. Communication Architecture

Krikbuzz Live uses two communication mechanisms.

### 4.1 REST API Communication

REST APIs handle request-response operations between the frontend and backend.

Examples:

- Fetch match details.
- Retrieve recent ball commentary.
- Retrieve match scorecards.
- Access player information.
- Handle authentication and other application operations.

The frontend uses Axios to send HTTP requests to the backend.

### 4.2 WebSocket Communication

WebSockets provide persistent, bidirectional communication between the frontend and backend.

They support real-time application updates without requiring repeated HTTP requests.

WebSocket functionality includes:

- Live match score updates.
- Ball-by-ball updates.
- Match-related real-time events.
- Live chat communication.

The frontend connects to the backend WebSocket endpoint using the configured backend URL.

## 5. Database Design

### Matches

Stores the primary information about cricket matches.

Important fields:

- id
- team1
- team2
- status
- venue
- current_innings
- current_over
- toss_winner
- toss_decision
- created_at

### Innings

Stores information about each innings.

Important fields:

- match_id
- innings_no
- batting_team
- bowling_team
- runs
- wickets
- legal_balls

### Balls

Stores individual delivery information.

Important fields:

- match_id
- seq
- innings_no
- over_number
- ball_number
- batter
- bowler
- batter_runs
- extras
- extra_type
- total_runs
- is_legal
- is_wicket
- wicket_type
- commentary

### Match Players

Stores playing XI information for both teams.

Important fields:

- match_id
- team_name
- player_number
- player_name
- role
- avatar_seed

## 6. Match Update Workflow

The following workflow explains how match updates are handled:

1. A user opens a match in the Match Centre.
2. The frontend requests match information from the backend.
3. The backend retrieves match and innings information from Supabase.
4. The backend returns the match details and scorecard data.
5. The frontend establishes a WebSocket connection.
6. When a new ball or match event is processed, the backend updates the relevant application data.
7. The backend broadcasts the corresponding real-time event.
8. The frontend receives the event and updates the displayed match information.

## 7. Authentication and Security

The application uses JWT-based authentication for protected API requests.

Security considerations:

- JWT tokens are attached to protected API requests.
- Backend routes should validate authentication tokens.
- Sensitive credentials are stored in environment variables.
- Supabase service-role credentials must remain on the backend.
- HTTPS and secure WebSocket connections should be used in production.
- Environment files containing secrets should not be committed to the repository.

## 8. Deployment Architecture

The application is deployed using separate hosting platforms.

| Component | Hosting Platform |
|---|---|
| React Frontend | Vercel |
| Node.js Backend | Render |
| PostgreSQL Database | Supabase |

### Production Communication

```text
User Browser
     │
     ▼
Vercel
React Frontend
     │
     ├──── HTTPS REST API ────┐
     │                       │
     └──── Secure WebSocket ──┤
                             ▼
                       Render
                    Node.js Backend
                             │
                             ▼
                         Supabase
                       PostgreSQL
```

The frontend uses the `VITE_API_URL` environment variable to identify the deployed backend.

## 9. Scalability and Future Improvements

Potential improvements include:

- Support for multiple simultaneous live matches.
- Advanced player performance analytics.
- Improved caching for frequently requested match information.
- Enhanced real-time event handling.
- Improved database indexing for match queries.
- More detailed prediction and leaderboard features.
- Mobile application support.
- Automated testing and monitoring.

## 10. Conclusion

Krikbuzz Live follows a modular client-server architecture that combines React, Node.js, WebSockets, and Supabase PostgreSQL. By separating frontend presentation, backend processing, database storage, and real-time communication, the application provides a foundation for delivering interactive cricket match experiences and supporting future enhancements.