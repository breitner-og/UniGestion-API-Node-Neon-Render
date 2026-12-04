# UniGestión Perú — API REST Node.js + Neon PostgreSQL

Backend centralizado del Caso 08 (*UniGestión Perú*), puente único entre las 3 apps Android, la base de datos operacional en **Neon PostgreSQL** y el núcleo **Banco Andino**.

## Requisitos y Seguridad
- Configura las variables de entorno usando `.env.example` como plantilla (nunca subas `.env` al repositorio).
- Toda escritura offline usa `uuidOperacion` idempotente (`POST /api/operaciones`).

## Ejecución local
```bash
npm install
cp .env.example .env
node seed_neon.js
npm start
```

## Despliegue en Render
- Incluye `render.yaml` configurado con `buildCommand: npm install` y `startCommand: npm start`.
- Define `DATABASE_URL`, `JWT_SECRET` y `BANCO_SECRET` en las variables de entorno de Render.
