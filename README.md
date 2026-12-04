# UniGestión Perú · API REST (Node.js + Neon PostgreSQL en Render) + Postman + ML & Power BI

Backend centralizado en **Node.js + PostgreSQL (Neon)** listo para despliegue en **Render**, acompañado de la colección de pruebas en **Postman** y el paquete analítico (**3 años de datos de prueba**, **ETL en Python**, **Notebook ML en Colab** y **Modelo Estrella + Medidas DAX en Power BI**).

> **Seguridad:** Este repositorio no contiene archivos `.env` ni credenciales reales. Usa `backend_unigestion/.env.example` como plantilla e inyecta `DATABASE_URL`, `JWT_SECRET` y `BANCO_SECRET` en las variables de entorno de Render.

---

## Arquitectura de Datos y Analítica

```mermaid
flowchart LR
    APPS["3 Apps Android\n(Alumno, Docente, Apoderado)"] -->|HTTPS JSON + UUID| API["API Node.js\nbackend_unigestion/server.js"]
    API -->|pg Pool SSL| NEON[("Neon PostgreSQL\n12 Tablas Operacionales")]
    NEON -->|etl_y_modelos_ml.py| CSV["CSVs Modelo Estrella\n(powerbi/data/*.csv)"]
    CSV -->|Google Colab| ML["Modelos ML-01..ML-04\n(Recall, AUC-ROC, MAPE)"]
    CSV -->|Power BI Desktop| PBI["Tablero Gerencial\n(medidas_dax_unigestion.dax)"]
    ML -->|pronostico_riesgo_ml.csv| PBI
```

---

## Vista General del Ecosistema

![Arquitectura Backend y BI](docs/capturas/api_neon_bi_preview.svg)

---

## Estructura del Repositorio

- `backend_unigestion/`:
  - `server.js`: API REST unificada con endpoints idempotentes (`POST /api/operaciones`), notas `C1/EP/C2/EF`, QR rotativo 30s, justificaciones, Banco Andino y resúmenes por rol.
  - `schema.sql` & `seed_neon.js`: Esquema de **12 tablas** en Neon PostgreSQL y semilla inicial.
  - `render.yaml` & `.env.example`: Configuración lista para despliegue en Render.
- `postman/`:
  - `UniGestion_Caso08_Postman_Collection.json`: Colección v2.1 con 10 peticiones listas para validar.
- `ml/`:
  - `etl_y_modelos_ml.py`: ETL conectado a la API/Neon + evaluación de `ML-01` a `ML-04`.
  - `generar_3_anios_datos.py` & `asistencias_3_anios_2023_2026.csv`: **3,285 registros históricos** (2023–2026).
  - `UniGestion_ML_BI_Caso08.ipynb`: Notebook interactivo para Google Colab.
- `powerbi/`:
  - `medidas_dax_unigestion.dax`: Medidas DAX verificadas (`% Inasistencia`, `Promedio General`, `Alumnos Riesgo Alto ML01`, `% Pensiones al Dia`, `Variacion % Semana`).
  - `data/*.csv`: Tablas de hechos y dimensiones exportadas.

---

## Ejecución Rápida Local

```bash
cd backend_unigestion
npm install
cp .env.example .env   # Configura tu DATABASE_URL de Neon
node seed_neon.js      # Crea las 12 tablas y datos iniciales
npm start              # Levanta la API en http://localhost:3000
```
