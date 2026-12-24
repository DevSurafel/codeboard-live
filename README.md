<div align="center">

<img src="src/images/bglogo.png" alt="CodeTogether logo" width="320" />

# CodeBoard Live

**A real-time collaborative code editor for teaching and pair programming: share a room, write code together, run it, and ask doubts without leaving the page.**

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io&logoColor=white)
![CodeMirror](https://img.shields.io/badge/CodeMirror-6-D30707)
![Judge0](https://img.shields.io/badge/Judge0-code%20execution-1E88E5)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

</div>

---

## Overview

CodeTogether lets a teacher (or any host) open a room, share its ID, and code live with everyone who joins. Every keystroke is synced through Socket.IO, students can post questions in the **Doubt Box**, the host can **lock the editor** while explaining, and anyone can **run the code** in C, C++, Python, JavaScript or Java through [Judge0](https://judge0.com/).

## Features

- **Real-time code sync** across everyone in a room (Socket.IO).
- **Room state for late joiners**: people who join later get the current code, language, lock state and doubts.
- **Host role and editor lock**: the first person in a room is the host and can lock the editor. The lock is enforced on the server, not only in the UI. If the host leaves, the next member becomes host.
- **Doubt Box**: ask a question that every member sees, with a toast notification.
- **Run code** in C++, C, JavaScript, Python and Java with custom stdin. Output shows stdout, stderr, compiler output, status, run time and memory.
- **Secure execution proxy**: the browser calls the backend `POST /api/run`, and only the server knows the Judge0 / RapidAPI key. Includes a per-IP rate limit.
- **Shared language selection** with matching syntax highlighting for every language.
- **Download code** with the right file extension (`code.py`, `code.cpp`, ...).
- **Auto rejoin** after a dropped connection.
- **Light / dark landing page** with an animated theme switch.
- **Single-process deployment**: `server.js` serves the React build, the WebSocket server and the API, so one container is enough.

## How it works

```mermaid
flowchart LR
    subgraph Browser["Browser (React + CodeMirror)"]
        UI[EditorPage]
    end
    subgraph Server["server.js (Express + Socket.IO)"]
        WS[Socket.IO rooms]
        RS[(RoomStore\nin memory)]
        API["POST /api/run"]
    end
    J0[Judge0 CE\nRapidAPI or self-hosted]

    UI <-- "join / code-change / sync-code\nlock_access / language-change / doubt" --> WS
    WS <--> RS
    UI -- "language, code, stdin" --> API
    API -- "submit + poll (key stays on server)" --> J0
```

1. The landing page creates a room ID (UUID) or accepts an invite ID plus a username.
2. The editor page connects with Socket.IO and emits `join`. The server validates the input, adds the user to the room and replies with the room snapshot.
3. Local edits emit `code-change`; the server stores the latest code and broadcasts `sync-code` to the other members. Edits from non-hosts are rejected while the room is locked.
4. **Run Code** posts to `/api/run`. The server submits to Judge0, polls until the result is ready and returns decoded output.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, React Router, CodeMirror 6 (`@uiw/react-codemirror`), react-hot-toast |
| Realtime | Socket.IO 4 (server and client) |
| Backend | Node.js, Express, Helmet, CORS |
| Execution | Judge0 CE (RapidAPI or self-hosted) |
| Tooling | Create React App, `node:test`, GitHub Actions, Docker |

## Getting started

### Prerequisites

- Node.js 18 or newer and npm
- A Judge0 key from [RapidAPI](https://rapidapi.com/judge0-official/api/judge0-ce) (free tier) or your own [self-hosted Judge0](https://github.com/judge0/judge0). Everything except **Run Code** works without it.

### Install

```bash
git clone https://github.com/DevSurafel/codeboard-live.git
cd codeboard-live
npm install
cp .env.example .env   # then fill in RAPIDAPI_KEY
```

### Environment variables

| Variable | Used by | Description |
| --- | --- | --- |
| `PORT` | server | Port for the backend (default `8000`). |
| `FRONTEND_URL` | server | Comma-separated extra origins allowed by CORS (e.g. your deployed UI). `http://localhost:3000` is always allowed. |
| `RAPIDAPI_KEY` | server | Judge0 CE key from RapidAPI. Never exposed to the browser. |
| `JUDGE0_HOST` | server | RapidAPI host, default `judge0-ce.p.rapidapi.com`. |
| `JUDGE0_URL` | server | Use a self-hosted Judge0 instead of RapidAPI (no key needed). |
| `RUN_LIMIT_PER_MINUTE` | server | Max code runs per IP per minute (default `20`). |
| `REACT_APP_BACKEND_URL` | client build | Only needed when the UI is hosted on a different origin than the backend. |

### Run in development

```bash
# terminal 1: realtime + API server on :8000
npm run server

# terminal 2: React dev server on :3000 (talks to localhost:8000)
npm start
```

### Run in production mode

```bash
npm run serve      # builds the React app, then server.js serves everything on $PORT
```

### Docker

```bash
RAPIDAPI_KEY=your_key docker compose up --build
# open http://localhost:8000
```

## Usage

1. Open the app, click **new Room** to generate a room ID (or paste one you were invited to), enter a username and press **Join**.
2. Click **Copy ROOM ID** and send it to the people you want to code with.
3. Pick a language from the sidebar; everyone in the room switches with you.
4. As host, use **Lock Editor** while explaining; others can still read and run the code.
5. Type program input in the terminal panel and press **Run Code** (or Ctrl+Enter inside the input box).
6. Use **Ask a doubt?** to post a question to the whole room.

## Project structure

```
.
├── server.js              # Express + Socket.IO server, /api/run, serves build/
├── server/
│   ├── rooms.js           # RoomStore: members, host, lock, code, doubts, validation
│   └── judge0.js          # Judge0 client (submit + poll, base64, config)
├── src/
│   ├── Action.js          # Socket event names (shared with the server)
│   ├── languages.js       # Supported languages and Judge0 ids (shared)
│   ├── Socket.js          # Socket.IO client setup
│   ├── pages/             # Home1 (landing) and EditorPage
│   └── components/        # Editor, Terminal, Client, DoubtSection, Doubt
├── test/                  # node:test unit and integration tests
├── public/
├── Dockerfile
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## Tests

```bash
npm test          # node --test: room logic, Judge0 client (mocked) and a Socket.IO integration test
npm run build     # production build of the client
```

The integration test starts the real server on a random port, connects two Socket.IO clients and checks joining, code sync, late-join state, host lock enforcement, doubts, host handover and the `/api/run` and `/health` endpoints. CI runs the tests and the build on every push.

## Roadmap

- Persist rooms in Redis so they survive restarts and scale across instances
- Show remote cursors and selections
- Teacher-defined test cases for exercises

## Acknowledgements

This project is based on **[CodeBoard](https://github.com/vedant-jain03/code-board)** by [Vedant Jain](https://github.com/vedant-jain03) and contributors (Yashika Jotwani, Paritosh Singh, Aryan). The landing page, images, doubt section, lock idea and the original Judge0 integration come from that project. Thank you to the original authors.

### What's new in this version

Compared with the original CodeBoard, this fork:

- Rewrites the backend into a validated room store (`server/rooms.js`) with a host role, host handover, server-enforced editor lock, per-room doubts and cleanup of empty rooms.
- Keeps room state so late joiners receive the current code, language, lock and doubts.
- Moves code execution to a server endpoint (`/api/run`) so the Judge0 key is no longer bundled into the browser, adds result polling, correct UTF-8 base64 handling, compiler output, time/memory, a rate limit and self-hosted Judge0 support.
- Upgrades the editor to CodeMirror 6 with per-language highlighting, adds Java, syncs the selected language across the room and downloads files with the right extension.
- Fixes sync echo loops, rejoins automatically after reconnecting and shows who is host and who you are.
- Adds automated tests, a GitHub Actions workflow and a single-container Docker setup.

## License

The original CodeBoard repository does not include a license file, so its code is not under an open-source license by default and its copyright stays with the original authors. No license is granted for this fork beyond that. If you want to reuse this code, please check with the original authors as well.

## Author

**Surafel Diriba**

- GitHub: [@DevSurafel](https://github.com/DevSurafel)
- Portfolio: [devsurafel.github.io](https://devsurafel.github.io/?utm_source=codeboard-live)
