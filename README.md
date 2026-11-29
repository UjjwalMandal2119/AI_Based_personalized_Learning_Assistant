<div align="center">

# Disha AI — AI-Based Personalized Learning Assistant

Turn learning goals into a personalized study plan, track daily progress, and learn with structured AI-generated lessons.

![Angular 21](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![Spring Boot 3.5](https://img.shields.io/badge/Spring%20Boot-3.5-6DB33F?logo=springboot&logoColor=white)
![MySQL 8.4](https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white)
![Google Gemini API](https://img.shields.io/badge/Google-Gemini%20API-8E75B2?logo=googlegemini&logoColor=white)

[Product](#what-it-does) · [Architecture & Security](#architecture--security) · [Screenshots](#visual-showcase) · [Quick Start](#quick-start) · [Verification](#end-to-end-verification) · [API](#lesson-api) · [Builds & Roadmap](#builds--roadmap)

</div>

## What It Does

- **Personalized dashboard and Today's Focus** — see learning goals, completion metrics, tasks due today, and upcoming study tasks.
- **AI Learning Coach** — get recommendations based on learning goals and progress, and ask learning questions in the coach chat.
- **Structured AI lessons** — generate, save, and revisit lessons with learning objectives, sections, worked examples, and key takeaways. Lesson content is persisted in MySQL.
- **Account access** — email/password registration and login are implemented. Google OAuth 2.0 account linking is **not currently available**; see [Known Limitations](#known-limitations).
- **Schema-constrained generation** — lesson requests use Gemini's `responseMimeType: application/json` with a response schema.

## Architecture & Security

The Angular application calls a Spring Boot REST API. The API scopes learner data to the authenticated student and persists application data in MySQL 8.4 using Flyway migrations. Ollama is configured as the primary AI provider, with Gemini available as a fallback.

- `GEMINI_API_KEY` stays on the server and is sent to Google only in the `x-goog-api-key` request header; it is not exposed to Angular.
- Generated lesson JSON is schema-constrained and validated before persistence. Provider rate limits map to HTTP 429, malformed output to HTTP 502, and unavailable provider/configuration to HTTP 503.
- JWT authentication protects learner endpoints; learning-goal, task, and lesson data access is scoped to the authenticated student's email.
- Google ID-token verification and account linking are not implemented in the current application. Do not treat Google OAuth as an available authentication method.

## Visual Showcase

| Personalized dashboard | Structured lesson |
| --- | --- |
| [![Dashboard screenshot](docs/img/dashboard.png)](docs/design/wireframes.md)<br>[`docs/img/dashboard.png`](docs/img/dashboard.png) | [![Lesson screenshot](docs/img/lesson-view.png)](docs/design/wireframes.md)<br>[`docs/img/lesson-view.png`](docs/img/lesson-view.png) |

The screenshots are expected at those paths; each image links to the [product wireframes](docs/design/wireframes.md).

## Quick Start

### Prerequisites

- Windows PowerShell, Java 21, and Maven 3.9+
- Node.js 24 and npm 11
- Docker Desktop with Docker Compose

### Configure environment

From the repository root:

```powershell
Copy-Item .env.example .env
[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Copy the generated Base64 value into `JWT_SECRET` in `.env`. Replace the password placeholder. Do not commit `.env`.

| Variable | Example/default | Purpose |
| --- | --- | --- |
| `DB_URL` | `jdbc:mysql://localhost:3306/learning_assistant` | MySQL JDBC URL. For a host-run backend using the Compose database, set it to `jdbc:mysql://localhost:3307/learning_assistant`. |
| `DB_USERNAME` | `root` | MySQL user; Compose requires this value. |
| `DB_PASSWORD` | Replace the example placeholder | MySQL password; required by the backend and Compose. |
| `JWT_SECRET` | Replace with a generated Base64 secret | Signing key for app JWTs; required. |
| `GEMINI_API_KEY` | Replace with a Google AI Studio key | Server-side Gemini access, including Gemini fallback. |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Gemini model ID used by the backend. |
| `GOOGLE_CLIENT_ID` | Not used by the current application | Reserved for a future Google OAuth implementation; setting it does not enable Google sign-in. |

### Start MySQL and the backend

Start the Compose MySQL 8.4 service:

```powershell
docker compose up -d mysql
```

Compose publishes MySQL on host port **3307** by default and stores database files in the named `mysql_data` volume. Set `DB_URL=jdbc:mysql://localhost:3307/learning_assistant` in `.env` before starting Spring Boot from the host. On backend startup, Flyway applies the MySQL migrations from `backend/src/main/resources/db/migration/mysql`.

Run the backend from the repository root:

```powershell
mvn -f backend\pom.xml spring-boot:run
```

The API is available at `http://localhost:8080`; Swagger UI is at `http://localhost:8080/swagger-ui.html`.

### Start the frontend

In a second PowerShell 7+ terminal:

```powershell
Set-Location frontend
npm ci && npm start
```

Open `http://localhost:4200`. The development API URL is configured in `frontend/src/environments/environment.ts`.

<details>
<summary>Google OAuth 2.0 setup (preparatory; sign-in is not implemented)</summary>

The current frontend and backend only support email/password authentication. There is no Google sign-in button, ID-token endpoint, token verification, or account-linking flow; configuring a Google client ID alone will not enable Google login.

For a future implementation, create an OAuth 2.0 **Web application** client in Google Cloud Console and add `http://localhost:4200` as an authorized JavaScript origin (plus the deployed frontend origin when applicable). The implementation must then define how the public client ID is configured, verify ID-token signature, issuer, audience, expiry, and verified email on the server, and issue the application's own JWT. Never put a Google client secret in the frontend.

</details>

## End-to-End Verification

1. Register at `/register` with email and password, then sign in at `/login`.
2. From the dashboard, create a learning goal.
3. On the goal page, add a study task with an optional due date or select **Generate study material**.
4. Open the generated lesson and review its objectives, sections, worked examples, takeaways, and estimated study time. Return to the goal page and use **Saved lessons** to reopen it.
5. Mark a task complete from the dashboard or goal page; confirm dashboard metrics and recent activity reflect the change.
6. Reload the browser and sign in again; confirm goals, tasks, and generated lessons remain available from MySQL.
7. Open Swagger UI to inspect the API. Protected endpoints require the app's `Bearer` JWT.

## Lesson API

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/learning-goals/{goalId}/lessons/generate` | Generate and persist a lesson for a goal owned by the authenticated student. |
| `GET` | `/api/learning-goals/{goalId}/lessons` | List saved lessons for an owned goal. |
| `GET` | `/api/lessons/{lessonId}` | Retrieve a saved lesson owned by the authenticated student. |

Lesson endpoints require authentication. The generate button is disabled while a request is active to prevent accidental repeated requests from the UI.

## Known Limitations

- Google OAuth 2.0 sign-in, Google ID-token verification, and account linking are not currently implemented; authentication is email/password only.
- AI generation depends on an available configured provider. Gemini fallback requires a valid API key, network access, and available model/API quota; Ollama is configured as the primary provider.
- Each lesson-generation request creates a new saved lesson; regeneration is not deduplicated.
- Lesson text is rendered as plain text rather than rich Markdown.
- Deployment and cloud infrastructure directories are scaffolding; this repository does not provision AWS resources.

## Builds & Roadmap

Run these commands when you want to validate a change:

```powershell
mvn -f backend\pom.xml verify
Set-Location frontend
npm test -- --watch=false
npm run build
```

Backend tests use an in-memory H2 database in PostgreSQL compatibility mode. **Local and production application persistence use MySQL 8.4**; H2 is test-only. The CI workflow runs backend verification, frontend tests, and a production frontend build.

For the solo AWS/DevOps practice roadmap, see [DEVOPS.md](DEVOPS.md). For current routes, screen layouts, and feature mapping, see the [product wireframes](docs/design/wireframes.md).
