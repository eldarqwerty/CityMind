# CityMind

[![checks](https://github.com/eldarqwerty/CityMind/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/eldarqwerty/CityMind/actions/workflows/checks.yml)

**Run a 3D city for four years, keep three promises and face an election.** Every decision moves the budget, jobs, air, traffic and mood, and a council of AI agents argues about your next move.

**[Play it in the browser](https://citymind-omega.vercel.app/)** · [Русская версия](README.ru.md)

[![CityMind front page over the city in winter](docs/screenshots/home-winter.webp)](https://citymind-omega.vercel.app/)

![The camera circles the city](docs/screenshots/turn.webp)

No account is needed. The interface is in English, Russian and Kazakh.

## What you can do

- **Be the mayor.** Pick three promises, answer residents' requests and watch the poll. In the 48th month the city votes.
- **Build.** Place homes, schools, clinics, roads and shops, upgrade them or tear them down. Buy land outside the city for oil, ore, stone or a farm.
- **Set the policy.** Change taxes, service funding and 20 city programmes, then check the result on 11 heat maps.
- **Ask the council.** Five advisors study the numbers, a reviewer attacks their conclusions, and nothing changes until you approve.
- **Compare futures.** Put up to five strategies side by side for 1 to 20 years. Your real city stays untouched.
- **Share the result.** Send a read-only link to your city or enter the table of best mayors.

![The city in daylight with districts, a river and bridges](docs/screenshots/city-en.webp)

| The council at work | Scenario lab |
|---|---|
| ![Graph of five advisors, a reviewer and the approval step](docs/screenshots/council-en.webp) | ![Five strategies compared over ten years](docs/screenshots/scenarios-en.webp) |

![Shops and a petrol station by day, a car wash and a burger place at night](docs/screenshots/shops.webp)

## How it works

```mermaid
flowchart LR
  UI[Interface and 3D scene] -->|command| L[Local step of the model]
  UI -->|same command + city version| API[City API]
  API --> R[Same model on the server]
  R --> DB[(Storage)]
  UI -->|question| G[LangGraph council]
  G -->|works on a copy| R
  G -->|waits for your approval| UI
```

- **One model everywhere.** The browser, the server, the lab and the council call the same pure function, so a forecast matches what happens after you apply the plan.
- **The score can't be typed in.** To enter the table, the server replays every move from the first month and compares the final city. An edited score or log is rejected.
- **Same choices, same city.** Randomness comes from a seed and the month number.
- **The AI has no write access.** A language model can only explain. Numbers and commands come from the model of the city, and the council works without any AI key.
- **A living street view.** Buildings, streets, cars, people, animals and an amusement park are drawn with Three.js. The moving models were made with Blender scripts in [`assets/blender`](assets/blender).

**Stack:** Next.js 16, React 19, TypeScript, Three.js, LangGraph, PostgreSQL (Supabase), Zod, Vitest, Playwright, Blender.

## Run it locally

You need Node.js 24. No keys or external services are required.

```sh
npm ci
npm run build
npm start
```

Open http://localhost:3000. For development use `npm run dev`. Optional services (a language model, Supabase, Turso, Vercel Blob) are listed in [.env.example](.env.example).

## Tests

| Command | What it checks |
|---|---|
| `npm test` | The model, elections, map, API, result replay, concurrent writes, the council graph |
| `npm run e2e` | The built app in Chromium: 32 page and width combinations with accessibility checks, a full mayor's term, the council, 3D |
| `npm run test:db` | Database migrations and access rules on PostgreSQL 16 |
| `npm run typecheck`, `npm run lint` | Types and code rules |

GitHub Actions runs them on every change to `main`.

## Good to know

- Novaterra is a fictional city. The author chose the model's coefficients, and they are not calibrated on real statistics.
- The [Kazakhstan map](https://citymind-omega.vercel.app/kazakhstan) is experimental. It shows no figures until you import data with a source.
- The frame rate has not been measured on a range of real devices. Quality drops automatically if frames are slow, and without WebGL the game opens a 2D map.

## Documentation

In Russian: [architecture](ARCHITECTURE.md) · [how the model works](LEARNING.md) · [progress and evidence](PROGRESS.md) · [release and rollback](PROJECT_HANDOFF.md) · [roadmap](ROADMAP.md)

## Author

Eldar Kenzhebayev: [GitHub](https://github.com/eldarqwerty), [Telegram](https://t.me/diedfromsymphony). Built with the help of AI assistants.
