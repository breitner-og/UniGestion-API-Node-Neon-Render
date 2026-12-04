-- UniGestión Perú (Caso 08) - Esquema PostgreSQL en Neon
-- Tablas operacionales compartidas por app_alumno, app_docente_admin y app_apoderado

CREATE TABLE IF NOT EXISTS usuarios (
    id TEXT PRIMARY KEY,
    codigo TEXT,
    nombre TEXT NOT NULL,
    correo TEXT UNIQUE NOT NULL,
    clave_hash TEXT NOT NULL,
    rol TEXT NOT NULL,
    facultad TEXT,
    ciclo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cursos (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    facultad TEXT NOT NULL,
    ciclo INTEGER NOT NULL,
    modalidad TEXT NOT NULL,
    cupo_maximo INTEGER NOT NULL,
    matriculados INTEGER NOT NULL DEFAULT 0,
    docente TEXT NOT NULL,
    aula TEXT NOT NULL,
    horario TEXT NOT NULL,
    creditos INTEGER NOT NULL DEFAULT 4
);

CREATE TABLE IF NOT EXISTS matriculas (
    id TEXT PRIMARY KEY,
    alumno_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    curso_id TEXT NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
    nota DOUBLE PRECISION,
    estado TEXT NOT NULL DEFAULT 'MATRICULADO',
    alumno_nombre TEXT,
    nota_c1 DOUBLE PRECISION,
    nota_ep DOUBLE PRECISION,
    nota_c2 DOUBLE PRECISION,
    nota_ef DOUBLE PRECISION,
    UNIQUE (alumno_id, curso_id)
);

CREATE TABLE IF NOT EXISTS sesiones (
    id TEXT PRIMARY KEY,
    curso_id TEXT NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL,
    inicio TEXT NOT NULL,
    fin TEXT,
    latitud DOUBLE PRECISION NOT NULL,
    longitud DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS asistencias (
    id TEXT PRIMARY KEY,
    uuid_operacion TEXT UNIQUE NOT NULL,
    sesion_id TEXT NOT NULL REFERENCES sesiones(id) ON DELETE CASCADE,
    alumno_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    estado TEXT NOT NULL,
    fecha_hora BIGINT NOT NULL,
    sincronizado BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS justificaciones (
    id TEXT PRIMARY KEY,
    asistencia_id TEXT UNIQUE NOT NULL REFERENCES asistencias(id) ON DELETE CASCADE,
    motivo TEXT NOT NULL,
    evidencia_url TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'PENDIENTE'
);

CREATE TABLE IF NOT EXISTS pensiones (
    id TEXT PRIMARY KEY,
    alumno_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    periodo TEXT NOT NULL,
    monto DOUBLE PRECISION NOT NULL,
    vencimiento TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'PENDIENTE',
    nro_operacion_banco TEXT
);

CREATE TABLE IF NOT EXISTS apoderados (
    id TEXT PRIMARY KEY,
    usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    alumno_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    autorizado BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS alumnos_vinculados (
    id TEXT PRIMARY KEY,
    apoderado_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    codigo TEXT NOT NULL,
    carrera TEXT NOT NULL,
    ciclo INTEGER NOT NULL,
    autorizado BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS riesgo_alumno (
    id TEXT PRIMARY KEY,
    alumno_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    curso_id TEXT NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
    riesgo DOUBLE PRECISION NOT NULL,
    factores_json TEXT NOT NULL,
    fecha TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS acciones_apoyo (
    id TEXT PRIMARY KEY,
    alumno_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    nota TEXT NOT NULL,
    fecha TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS operaciones_idempotentes (
    uuid_operacion TEXT PRIMARY KEY,
    entidad TEXT NOT NULL,
    tipo_operacion TEXT NOT NULL,
    procesado_en BIGINT NOT NULL
);
