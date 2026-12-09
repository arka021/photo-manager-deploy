# Deployment structure

```
photo-manager/
├── server/          -> deploy as TWO services from this folder
│   ├── Dockerfile
│   ├── schema.sql   -> run once against PostgreSQL
│   ├── .env.example -> copy values into the platform's variables
│   └── src/
├── client/          -> deploy as one static/web service
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── .env.example
│   └── src/
└── docker-compose.yml   -> local development only
```

## Services to create

| Service | Source folder | Start command | Port | Volume |
|---|---|---|---|---|
| PostgreSQL | managed service | - | 5432 | - |
| Redis | managed service | - | 6379 | - |
| API | server/ | node src/server.js | 4000 | /data |
| Worker | server/ | node src/worker.js | none | /data |
| Client | client/ | nginx (Dockerfile) | 80 | - |

The API and worker must share the same `/data` volume, so thumbnails the worker writes are visible to the API.

## Order

1. Create PostgreSQL and Redis, then copy their connection strings.
2. Run `psql "$DATABASE_URL" -f server/schema.sql` once.
3. Deploy the API with its variables and the `/data` volume.
4. Deploy the worker with the same variables and volume.
5. Deploy the client with build argument `VITE_API_URL=https://<api-url>/api`.
6. Set the API's `CORS_ORIGIN` to the client URL and redeploy the API.
7. Check `https://<api-url>/health` returns `{"ok":true}`.

Vite reads `VITE_API_URL` at build time. If the API URL changes, rebuild the client.
