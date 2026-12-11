# FireReady — ITE 18 Student Research Prototype

FireReady is a **working local web application prototype** for sharing **building-specific fire-emergency information only after it has been reviewed by an authorized building representative** and for offering an anonymous general knowledge check. It was prepared for ITE 18 — Applications Development and Emerging Technologies.

**Safety note:** FireReady is **not** a fire alarm, live emergency-response service, certified evacuation or routing tool, or substitute for on-site instructions or Bureau of Fire Protection (BFP) requirements. It does not ship with real or approved boarding-house records. Do not publish invented evacuation directions, assembly points, emergency contacts, or building maps.

## Requirements

- Windows with Python and its `py` launcher (or an equivalent Python installation); PowerShell or Command Prompt
- Internet connection for the initial package installation; optional map tiles require internet access
- Modern browser (Chrome was used during local testing)
- This project was freshly installed and tested with **Python 3.15.2** on **November 26, 2026**. Python 3.10+ is listed as the intended baseline, but not every Python version has been independently tested.

## First-time setup on Windows

Open a terminal **inside the project folder** (the folder that contains `app.py`, `schema.sql`, and `requirements.txt`).

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py init
.\.venv\Scripts\python.exe app.py create-admin --username admin
.\.venv\Scripts\python.exe -m uvicorn app:app --reload
```

When prompted to create the administrator, enter a **new private password of at least 12 characters**. Password entry is invisible in the terminal; no password is bundled with the source. Do not post credentials in the project drive or screenshots.

Open **http://127.0.0.1:8000** on the same computer. This `127.0.0.1` address is **local only**; it is not a public link for groupmates or the instructor on different devices.

To stop the server, press **Ctrl+C** in the terminal where Uvicorn is running.

### If `py` is unavailable

Check that Python is installed. If `python --version` works, use `python -m venv .venv` instead, then run the remaining commands through `.\.venv\Scripts\python.exe` as above. If the Python installation or virtual environment fails, do not change your original project; test from a separate copy.

## Learning features (version 0.2)

**Fire Readiness Challenge (`/knowledge-check`).** A guided, game-based quiz with 3 levels (Be prepared, When the alarm sounds, Out and safe) and 15 general fire-safety questions. A coach message tells the student what to do at every stage. Each answer gets instant feedback: why the chosen answer is right or wrong, the correct answer, and the reason. Students earn points (10 per correct answer) and 6 badges, need at least 75% to pass a level (3/4, 5/6, 4/5), and can retry until they pass. Levels unlock in order. The results screen shows the score, correct and incorrect answers, areas to improve and the completion status, and review mode shows every question with its explanation and the key fire-safety reminders. Points and badges are kept only in the student's browser; each finished level is re-scored by the server and stored as an anonymous attempt (score, total, time, level, passed). Without JavaScript, the page falls back to a one-page form.

**Evacuation guide (map).** A verified guide can include an evacuation plan: a schematic layout with emergency exits, fire extinguishers, first-aid kits, fire alarms, stairways and the assembly area, plus starting points and routes. Students choose where they are, follow the highlighted route step by step (Back / Next / read aloud), see a safety reminder for each step, filter the map by marker type, and switch to an alternative route if one was approved. On phones, the directions appear above the map and the map scrolls sideways. Text directions are always available and printable.

**Safety rules for the map.** FireReady never calculates or invents a route; it only draws routes stored in an approved plan. The plan is shown only on a guide that passed the publication gate (owner consent + reviewer), the API returns it only for verified guides, and it is included in every saved version. The built-in plan at `/evacuation-map/sample` is fictional and always labeled **SAMPLE – not a real building**. A plan marked `"sample": true` can only be published on a guide titled DEMO or SAMPLE. If no alternative route was approved, the guide says so instead of guessing one.

**Database upgrade.** On start, `init_db()` adds the new columns (`questions.level/topic/feedback_json`, `attempts.level/passed`, `sites.evac_plan`) to older databases and loads the new question bank. Existing sites and attempts are kept.

## Demonstration guide (fictional data only)

1. Open the homepage and the `/knowledge-check` page. Play Level 1 of the Fire Readiness Challenge: answer one question wrong on purpose to show the feedback, fail the level, review, retry and pass to earn a badge.
   Then open `/evacuation-map/sample`. Choose a starting point, follow the steps to the assembly area, tap **Main route blocked?** to show the alternative route, and tap a legend item (for example Fire extinguishers).
2. Log in at `/admin/login` with the private account you created. Confirm that the dashboard displays the stored anonymous attempt count and average.
3. Create **FireReady Demo Boarding House** as a **private draft**. Do not check publication or owner-approval boxes.
4. Edit its text with a clearly labeled non-emergency test string, save, and confirm the version number increases and status remains **Draft / unverified**.
5. Open the record's public preview: it should display **NOT VERIFIED** and no unpublished guide content.
6. Open `/api/sites/{code}` for the draft: the expected response is HTTP 409 with `status: not_verified`.
7. Open `/qr/{code}.png` for the draft: the expected response is HTTP 404 with `Published guide not found`.
8. Open `/health`: it should return an `ok` status.
9. Open `/admin` in an incognito/private window, without logging in: it should deny access (HTTP 401).

**Do not assert that an imaginary caretaker gave permission simply to demo the publishing workflow.** The verified public guide, its positive QR-generation path, integrated map, and audio playback on an approved guide require authorized information and additional testing. A successful independent map/audio component demo is not equivalent to a complete approved-guide test.

## Automated tests

From the project folder:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

**Latest recorded fresh-installation check (November 26, 2026):** 5 tests passed, 0 failed, 1 warning (library deprecation), in 1.75 seconds. This validates only the included automated cases; the separate manual tests and their screenshots are recorded in the research evidence folder. Results from test/developer quiz attempts **must not** be described as survey or user-evaluation results.

## Class demonstration deployment

The separate Render class demo was recorded at https://fireready-class-demo.onrender.com/ on November 26, 2026. The class URL is not guaranteed to remain awake, online, or to preserve SQLite records across restarts. Create accounts and set environment variables separately on the deployed server; local admin accounts do not automatically synchronize with it.

The deployment uses `render.yaml` (Render Blueprint), `bootstrap_admin.py` and `.python-version`. On start, `bootstrap_admin.py` initializes the database and creates the first administrator from the `FIREREADY_ADMIN_USERNAME` and `FIREREADY_ADMIN_PASSWORD` environment variables. The password is entered privately in the Render dashboard (`sync: false`) and is never stored in this repository; Render generates `FIREREADY_SESSION_SECRET`.

The five bundled automated tests include a **synthetic database fixture** marked verified for testing the successful JSON and QR PNG responses. That synthetic test is not real owner permission or an authorized boarding-house safety guide. The actual owner-approved publication workflow has not been tested end to end.

### Administrator account limitations

There is no public sign-up page. The system operator can create additional administrator accounts with `python app.py create-admin --username newadmin` on the intended server (and must set a private password). All accounts currently have the same administrator role and access to all managed sites; the code does not enforce boarding-house ownership isolation. Do not treat the demo as a multi-owner production service.

## Public and administrator endpoints

| Endpoint | Access | Purpose / common responses |
| --- | --- | --- |
| `GET /` | Public | Homepage; 200 |
| `GET /health` | Public | Health status; 200 |
| `GET /knowledge-check` | Public | Quiz page; 200 |
| `POST /knowledge-check` | Public + CSRF | No-JavaScript fallback: score all questions and store an anonymous aggregate; 200/400/403 |
| `POST /knowledge-check/attempt` | Public + CSRF header | Score one level of the quiz game (JSON) and store an anonymous attempt; 200/400/403 |
| `GET /evacuation-map/sample` | Public | Fictional, clearly labeled sample of the evacuation guide; 200 |
| `GET /b/{code}` | Public | Guide view or unverified warning; 200/404 |
| `GET /api/sites/{code}` | Public | Approved guide or safe unverified response; 200/409/404 |
| `GET /qr/{code}.png` | Public | QR for verified guide; 200/404 |
| `GET /admin/login` | Public | Login page; 200 |
| `POST /admin/login` | Login + CSRF | Sign in; 303/200/403/429 |
| `GET /admin` | Authenticated admin | Dashboard; 200/401 |
| `POST /admin/site/new` | Authenticated admin + CSRF | Create private draft; 303/400/401/403 |
| `GET /admin/site/{id}` | Authenticated admin | Edit form; 200/401/404 |
| `POST /admin/site/{id}` | Authenticated admin + CSRF | Save/version draft or authorized guide; 303/400/401/403 |
| `POST /admin/logout` | CSRF | Logout; 303/403 |

The bundled `FireReady_API_Postman_Collection.json` provides sample API calls.

## Database and environment settings

- Default SQLite file: `fireready.sqlite3` in the project folder; override with `FIREREADY_DB`.
- Production session secret: set `FIREREADY_SESSION_SECRET` to a random, high-entropy value.
- `FIREREADY_PRODUCTION=1` enables secure-cookie mode and requires the session secret. It is not, by itself, a complete production deployment configuration.
- For real external hosting, use HTTPS, a trusted reverse proxy, appropriate secret management, backup and access controls. **Do not simply expose the development server or the demo SQLite database to the public internet.**

The database stores site drafts/versions, administrator credentials as password hashes, general knowledge-check questions, and anonymous score records. Do not include your working `.sqlite3` file in a publicly shared source ZIP.

## Optional integrations

**Leaflet + OpenStreetMap:** The guide template optionally displays a representative-verified point when approved coordinates exist. It is **not** evacuation navigation. If map resources fail, written information remains visible; observe OpenStreetMap attribution and tile-usage requirements.

**Web Speech API:** When a verified guide is displayed, browsers supporting speech synthesis can read the guide aloud. The text remains visible if playback is unavailable.

References:
- https://leafletjs.com/examples/quick-start
- https://operations.osmfoundation.org/policies/tiles/
- https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis

## Privacy, authorization and research ethics

- Obtain required informed consent for surveys and user evaluation, following the instructor-approved process.
- Store signed consent forms and identifiable raw data separately in access-restricted storage, not in public source code or shared demonstration media.
- Only publish real building-specific information after checking it with authorized sources and recording permission. A checked box is not BFP certification.
- General quiz statistics and developer test data are **not** evidence that actual student preparedness improved.

## Project structure

```text
fireready-deployment/
├── app.py
├── features.py            # quiz levels/questions, scoring, DB upgrade, evacuation-plan checks
├── schema.sql
├── requirements.txt
├── bootstrap_admin.py
├── render.yaml
├── .python-version
├── README.md
├── USER_MANUAL.md
├── FireReady_API_Postman_Collection.json
├── .gitignore
├── static/
│   ├── style.css
│   ├── speech.js
│   ├── quiz-game.js         # Fire Readiness Challenge
│   ├── evac-map.js          # interactive evacuation guide
│   └── evac-editor.js       # admin plan check and preview
├── templates/
│   ├── _evac.html
│   ├── admin.html
│   ├── base.html
│   ├── edit.html
│   ├── home.html
│   ├── login.html
│   ├── map_sample.html
│   ├── quiz.html
│   └── site.html
└── tests/
    └── test_app.py
```

When sharing source code, exclude `.venv/`, `__pycache__/`, `.pytest_cache/`, `fireready.sqlite3`, `.env` files, passwords, session secrets, and personally identifiable research information.

## Known limitations

FireReady is a **functional local research prototype, not a finished production service**. At the time of this README update, the latest fresh installation successfully ran core local workflows and passed five automated tests. The **full authorized publication flow**, QR for an actual approved guide, and map/audio inside such a guide have not been confirmed end to end. The public class demonstration has been recorded, but production hosting, formal security review, full accessibility testing, and final real-user evaluation remain outside the tested scope. The project also lacks several production features, including persistent shared rate limiting, multi-factor authentication, backup/migration automation, and a full approval-audit workflow.

For step-by-step use of the system, see [USER_MANUAL.md](USER_MANUAL.md).
