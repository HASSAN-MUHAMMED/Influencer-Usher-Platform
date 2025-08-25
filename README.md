# Influencer & Usher Platform (Fast MVP)

This repo contains a production-deployable, containerized MVP:
- API: Node.js Express with JWT auth and a `/me` endpoint
- DB: Postgres (via Docker). For constrained local runs, API can fall back to a file store
- Web: Static HTML served by Nginx with Register/Login buttons calling the API

## Quick Start (Production via Docker)

1. Copy envs
```bash
cp app/api/.env.example app/api/.env
cp app/web/.env.example app/web/.env
```
2. Start stack
```bash
docker compose up --build -d
```
- Web: http://localhost:5173
- API: http://localhost:4000/health

## Local (No Docker)
If Docker is not available, you can run the API with a lightweight file-store fallback:
```bash
cd app/api
node src/index.js
```
Then open `app/web/public/index.html` in a browser and set `API_BASE` to your host.

## Tech
- API: Express, JWT, Helmet, CORS
- Web: Nginx (static), vanilla HTML/JS
- DB: Postgres (compose) or file store fallback

## Deploy
- Any Docker host: copy repo, set secure envs, run `docker compose up -d`
- For managed platforms (ECS, GKE, Fly.io): build images from `app/api` and `app/web` and provision Postgres

