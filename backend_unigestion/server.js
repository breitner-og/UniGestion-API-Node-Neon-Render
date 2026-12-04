/**
 * UniGestión Perú - Backend API REST Central conectada a Neon PostgreSQL
 * Caso 08 - Educación Superior (Huancayo) | Puente entre app_alumno, app_docente_admin, app_apoderado y Banco Andino
 */

const http = require('http');
const crypto = require('crypto');
const pool = require('./db');
const { asegurarEsquemaYSemilla } = require('./seed_neon');

const PORT = process.env.PORT || 3000;
const CAMPUS_LAT = -12.0453;
const CAMPUS_LON = -77.0311;

function sha256(texto) {
  return crypto.createHash('sha256').update(texto).digest('hex');
}

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

function horaActual() {
  return new Date().toTimeString().slice(0, 5);
}

function enviarJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

function leerBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

// Mappers SQL -> DTO camelCase esperado por las 3 apps Kotlin
const mapCurso = (r) => ({
  id: r.id,
  nombre: r.nombre,
  facultad: r.facultad,
  ciclo: Number(r.ciclo),
  modalidad: r.modalidad,
  cupoMaximo: Number(r.cupo_maximo),
  matriculados: Number(r.matriculados),
  docente: r.docente,
  aula: r.aula,
  horario: r.horario,
  creditos: Number(r.creditos)
});

const mapMatricula = (r) => ({
  id: r.id,
  alumnoId: r.alumno_id,
  cursoId: r.curso_id,
  nota: r.nota !== null ? Number(r.nota) : null,
  estado: r.estado,
  alumnoNombre: r.alumno_nombre || 'Estudiante',
  notaC1: r.nota_c1 !== null ? Number(r.nota_c1) : null,
  notaEP: r.nota_ep !== null ? Number(r.nota_ep) : null,
  notaC2: r.nota_c2 !== null ? Number(r.nota_c2) : null,
  notaEF: r.nota_ef !== null ? Number(r.nota_ef) : null
});

const mapSesion = (r) => ({
  id: r.id,
  cursoId: r.curso_id,
  fecha: r.fecha,
  inicio: r.inicio,
  fin: r.fin,
  latitud: Number(r.latitud),
  longitud: Number(r.longitud)
});

const mapAsistencia = (r) => ({
  id: r.id,
  uuidOperacion: r.uuid_operacion,
  sesionId: r.sesion_id,
  alumnoId: r.alumno_id,
  estado: r.estado,
  fechaHora: Number(r.fecha_hora),
  sincronizado: Boolean(r.sincronizado)
});

const mapJustificacion = (r) => ({
  id: r.id,
  asistenciaId: r.asistencia_id,
  motivo: r.motivo,
  evidenciaUrl: r.evidencia_url,
  estado: r.estado
});

const mapPension = (r) => ({
  id: r.id,
  alumnoId: r.alumno_id,
  periodo: r.periodo,
  monto: Number(r.monto),
  vencimiento: r.vencimiento,
  estado: r.estado,
  nroOperacionBanco: r.nro_operacion_banco
});

async function procesarMatricula(alumnoId, cursoId, idLocal) {
  const { rows: vencidas } = await pool.query(
    "SELECT COUNT(*)::int AS c FROM pensiones WHERE alumno_id = $1 AND estado = 'VENCIDA'",
    [alumnoId]
  );
  if (vencidas[0].c > 0) {
    throw new Error(`Matrícula bloqueada: ${vencidas[0].c} pensión(es) vencida(s)`);
  }

  const { rows: cursoRows } = await pool.query('SELECT * FROM cursos WHERE id = $1', [cursoId]);
  if (cursoRows.length === 0) throw new Error('Curso no encontrado');
  const curso = cursoRows[0];
  if (curso.matriculados >= curso.cupo_maximo) {
    throw new Error('Sin vacantes disponibles en el curso');
  }

  const { rows: usrRows } = await pool.query('SELECT nombre FROM usuarios WHERE id = $1', [alumnoId]);
  const alumnoNombre = usrRows[0]?.nombre || 'Estudiante';

  const id = idLocal || `m_${crypto.randomUUID().slice(0, 8)}`;
  const ins = await pool.query(
    `INSERT INTO matriculas (id, alumno_id, curso_id, estado, alumno_nombre)
     VALUES ($1, $2, $3, 'MATRICULADO', $4)
     ON CONFLICT (alumno_id, curso_id) DO NOTHING
     RETURNING *`,
    [id, alumnoId, cursoId, alumnoNombre]
  );

  if (ins.rows.length > 0) {
    await pool.query('UPDATE cursos SET matriculados = matriculados + 1 WHERE id = $1', [cursoId]);
  }

  // Garantizar sesión QR abierta para el curso
  const { rows: sesRows } = await pool.query(
    'SELECT * FROM sesiones WHERE curso_id = $1 AND fin IS NULL LIMIT 1',
    [cursoId]
  );
  if (sesRows.length === 0) {
    const horaInicio = (curso.horario || '').split(' ')[1]?.split('-')[0] || '08:00';
    await pool.query(
      `INSERT INTO sesiones (id, curso_id, fecha, inicio, fin, latitud, longitud)
       VALUES ($1, $2, $3, $4, NULL, $5, $6) ON CONFLICT (id) DO NOTHING`,
      [`s_qr_${cursoId}`, cursoId, hoyIso(), horaInicio, CAMPUS_LAT, CAMPUS_LON]
    );
  }

  return ins.rows[0];
}

async function procesarPagoBanco(pensionId) {
  const { rows } = await pool.query('SELECT * FROM pensiones WHERE id = $1', [pensionId]);
  if (rows.length === 0) throw new Error('Pensión no encontrada');
  if (rows[0].estado === 'PAGADA') {
    return {
      aceptado: true,
      nroOperacionBanco: rows[0].nro_operacion_banco,
      codigoRecaudacion: 'REC-EXIST',
      mensaje: 'Pensión ya pagada anteriormente (idempotente)'
    };
  }
  const nroOp = `AND-${Math.floor(100000 + Math.random() * 900000)}`;
  const codRec = `REC-${Math.floor(10000 + Math.random() * 90000)}`;
  await pool.query(
    "UPDATE pensiones SET estado = 'PAGADA', nro_operacion_banco = $1 WHERE id = $2",
    [nroOp, pensionId]
  );
  return {
    aceptado: true,
    nroOperacionBanco: nroOp,
    codigoRecaudacion: codRec,
    mensaje: 'Pago confirmado por Banco Andino en Neon'
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return enviarJson(res, 200, { ok: true });

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = urlObj.pathname.replace(/^\/+/, '');
  const method = req.method;

  try {
    // 1. Healthcheck
    if (method === 'GET' && (path === '' || path === 'api/health')) {
      const { rows } = await pool.query('SELECT NOW() AS hora');
      return enviarJson(res, 200, { ok: true, db: 'Neon PostgreSQL', hora: rows[0].hora });
    }

    // 2. Auth Login
    if (method === 'POST' && path === 'api/auth/login') {
      const body = await leerBody(req);
      const correo = (body.correo || body.email || '').trim().toLowerCase();
      const clave = (body.clave || body.password || '').trim();
      const hash = sha256(clave);
      const { rows } = await pool.query(
        'SELECT * FROM usuarios WHERE LOWER(correo) = $1 AND (clave_hash = $2 OR clave_hash = $3) LIMIT 1',
        [correo, hash, clave]
      );
      if (rows.length === 0) {
        return enviarJson(res, 401, { mensaje: 'Credenciales inválidas' });
      }
      const u = rows[0];
      return enviarJson(res, 200, {
        id: u.id,
        nombre: u.nombre,
        correo: u.correo,
        rol: u.rol,
        token: `Bearer neon-jwt-${u.id}-${Date.now()}`
      });
    }

    // 3. Cursos (CRUD completo para Admin + Catálogo para Alumno)
    if (method === 'GET' && path === 'api/cursos') {
      const { rows } = await pool.query('SELECT * FROM cursos ORDER BY id');
      return enviarJson(res, 200, rows.map(mapCurso));
    }

    if (method === 'POST' && path === 'api/cursos') {
      const b = await leerBody(req);
      const id = b.id || `c_${Date.now()}`;
      const { rows } = await pool.query(
        `INSERT INTO cursos (id, nombre, facultad, ciclo, modalidad, cupo_maximo, matriculados, docente, aula, horario, creditos)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO UPDATE SET
           nombre=EXCLUDED.nombre, facultad=EXCLUDED.facultad, ciclo=EXCLUDED.ciclo,
           modalidad=EXCLUDED.modalidad, cupo_maximo=EXCLUDED.cupo_maximo,
           docente=EXCLUDED.docente, aula=EXCLUDED.aula, horario=EXCLUDED.horario, creditos=EXCLUDED.creditos
         RETURNING *`,
        [
          id, b.nombre, b.facultad || 'Ingeniería', b.ciclo || 1, b.modalidad || 'Presencial',
          b.cupoMaximo || 30, b.matriculados || 0, b.docente || 'Ing. Carlos Mendoza',
          b.aula || 'Aula 101', b.horario || 'Lun/Mié 08:00-10:00', b.creditos || 4
        ]
      );
      return enviarJson(res, 200, mapCurso(rows[0]));
    }

    if (method === 'PUT' && path.match(/^api\/cursos\/[^/]+$/)) {
      const id = path.split('/')[2];
      const b = await leerBody(req);
      const { rows } = await pool.query(
        `UPDATE cursos SET
           nombre = COALESCE($2, nombre),
           facultad = COALESCE($3, facultad),
           ciclo = COALESCE($4, ciclo),
           modalidad = COALESCE($5, modalidad),
           cupo_maximo = COALESCE($6, cupo_maximo),
           docente = COALESCE($7, docente),
           aula = COALESCE($8, aula),
           horario = COALESCE($9, horario)
         WHERE id = $1 RETURNING *`,
        [id, b.nombre, b.facultad, b.ciclo, b.modalidad, b.cupoMaximo, b.docente, b.aula, b.horario]
      );
      if (rows.length === 0) return enviarJson(res, 404, { mensaje: 'Curso no encontrado' });
      return enviarJson(res, 200, mapCurso(rows[0]));
    }

    if (method === 'DELETE' && path.match(/^api\/cursos\/[^/]+$/)) {
      const id = path.split('/')[2];
      await pool.query('DELETE FROM cursos WHERE id = $1', [id]);
      return enviarJson(res, 200, { aceptado: true, mensaje: 'Curso eliminado de Neon' });
    }

    // 4. Matrículas y Notas (C1, EP, C2, EF)
    if (method === 'GET' && path === 'api/matriculas') {
      const alumnoId = urlObj.searchParams.get('alumnoId');
      const { rows } = alumnoId
        ? await pool.query('SELECT * FROM matriculas WHERE alumno_id = $1 ORDER BY curso_id', [alumnoId])
        : await pool.query('SELECT * FROM matriculas ORDER BY curso_id, alumno_id');
      return enviarJson(res, 200, rows.map(mapMatricula));
    }

    if (method === 'POST' && path === 'api/matriculas') {
      const b = await leerBody(req);
      await procesarMatricula(b.alumnoId || 'u1', b.cursoId, b.id);
      return enviarJson(res, 200, { aceptado: true, idempotente: false, mensaje: 'Matrícula registrada en Neon' });
    }

    if (method === 'PUT' && path.match(/^api\/matriculas\/[^/]+\/notas$/)) {
      const id = path.split('/')[2];
      const b = await leerBody(req);
      const c1 = b.notaC1 ?? null;
      const ep = b.notaEP ?? null;
      const c2 = b.notaC2 ?? null;
      const ef = b.notaEF ?? null;
      let pf = b.nota ?? null;
      if (pf === null && c1 !== null && ep !== null && c2 !== null && ef !== null) {
        pf = Math.round((c1 * 0.20 + ep * 0.25 + c2 * 0.20 + ef * 0.35) * 10) / 10;
      }
      const { rows } = await pool.query(
        `UPDATE matriculas SET nota_c1 = $2, nota_ep = $3, nota_c2 = $4, nota_ef = $5, nota = $6
         WHERE id = $1 RETURNING *`,
        [id, c1, ep, c2, ef, pf]
      );
      if (rows.length === 0) return enviarJson(res, 404, { mensaje: 'Matrícula no encontrada' });
      return enviarJson(res, 200, mapMatricula(rows[0]));
    }

    // 5. Sesiones y QR rotativo (30 s)
    if (method === 'GET' && path === 'api/sesiones') {
      const cursoIds = (urlObj.searchParams.get('cursoIds') || '').split(',').filter(Boolean);
      const { rows } = cursoIds.length > 0
        ? await pool.query('SELECT * FROM sesiones WHERE curso_id = ANY($1) ORDER BY fecha DESC, inicio DESC', [cursoIds])
        : await pool.query('SELECT * FROM sesiones ORDER BY fecha DESC, inicio DESC');
      return enviarJson(res, 200, rows.map(mapSesion));
    }

    if (method === 'POST' && path === 'api/sesiones') {
      const b = await leerBody(req);
      const id = b.id || `s_qr_${b.cursoId}_${Date.now()}`;
      const { rows } = await pool.query(
        `INSERT INTO sesiones (id, curso_id, fecha, inicio, fin, latitud, longitud)
         VALUES ($1, $2, $3, $4, NULL, $5, $6)
         ON CONFLICT (id) DO UPDATE SET fin = NULL, fecha = EXCLUDED.fecha
         RETURNING *`,
        [id, b.cursoId, b.fecha || hoyIso(), b.inicio || horaActual(), b.latitud || CAMPUS_LAT, b.longitud || CAMPUS_LON]
      );
      return enviarJson(res, 200, { ok: true, sesion: mapSesion(rows[0]), mensaje: 'Sesión abierta en Neon' });
    }

    if (method === 'GET' && (path === 'api/sesiones/qr-actual' || path.match(/^api\/sesiones\/[^/]+\/qr$/))) {
      const sesionId = path === 'api/sesiones/qr-actual'
        ? (urlObj.searchParams.get('sesionId') || '')
        : path.split('/')[2];
      if (!sesionId) return enviarJson(res, 400, { mensaje: 'sesionId requerido' });

      const { rows } = await pool.query('SELECT * FROM sesiones WHERE id = $1', [sesionId]);
      if (rows.length === 0) {
        const cursoId = sesionId.startsWith('s_qr_') ? sesionId.replace('s_qr_', '') : 'c1';
        await pool.query(
          `INSERT INTO sesiones (id, curso_id, fecha, inicio, fin, latitud, longitud)
           VALUES ($1, $2, $3, $4, NULL, $5, $6) ON CONFLICT (id) DO NOTHING`,
          [sesionId, cursoId, hoyIso(), horaActual(), CAMPUS_LAT, CAMPUS_LON]
        );
      } else if (rows[0].fin !== null) {
        return enviarJson(res, 404, { mensaje: 'La sesión ya fue cerrada por el docente' });
      }

      const ahora = Date.now();
      const firma = crypto.createHash('sha256').update(`${sesionId}:${Math.floor(ahora / 30000)}`).digest('hex').slice(0, 8);
      return enviarJson(res, 200, {
        sesionId,
        texto: `${sesionId}|${ahora}|${firma}`,
        generadoEn: ahora,
        vigenteHasta: ahora + 30000
      });
    }

    if (method === 'PUT' && path.match(/^api\/sesiones\/[^/]+\/cierre$/)) {
      const sesionId = path.split('/')[2];
      await pool.query('UPDATE sesiones SET fin = $1 WHERE id = $2', [horaActual(), sesionId]);
      const { rows: sesRows } = await pool.query('SELECT curso_id FROM sesiones WHERE id = $1', [sesionId]);
      if (sesRows.length > 0) {
        const cursoId = sesRows[0].curso_id;
        const { rows: mats } = await pool.query('SELECT alumno_id FROM matriculas WHERE curso_id = $1', [cursoId]);
        for (const m of mats) {
          const { rows: ex } = await pool.query(
            'SELECT 1 FROM asistencias WHERE sesion_id = $1 AND alumno_id = $2',
            [sesionId, m.alumno_id]
          );
          if (ex.length === 0) {
            const uuid = `falta_${sesionId}_${m.alumno_id}`;
            await pool.query(
              `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
               VALUES ($1, $2, $3, $4, 'FALTA', $5, TRUE) ON CONFLICT (uuid_operacion) DO NOTHING`,
              [uuid, uuid, sesionId, m.alumno_id, Date.now()]
            );
          }
        }
      }
      return enviarJson(res, 200, { ok: true, mensaje: 'Sesión cerrada y faltas registradas en Neon' });
    }

    // 6. Asistencias
    if (method === 'GET' && (path === 'api/asistencias' || path.match(/^api\/alumnos\/[^/]+\/inasistencias$/))) {
      const alumnoId = path === 'api/asistencias'
        ? urlObj.searchParams.get('alumnoId')
        : path.split('/')[2];
      const { rows } = alumnoId
        ? await pool.query('SELECT * FROM asistencias WHERE alumno_id = $1 ORDER BY fecha_hora DESC', [alumnoId])
        : await pool.query('SELECT * FROM asistencias ORDER BY fecha_hora DESC');
      return enviarJson(res, 200, rows.map(mapAsistencia));
    }

    if (method === 'POST' && path === 'api/asistencias') {
      const b = await leerBody(req);
      const uuid = b.uuidOperacion || b.id || crypto.randomUUID();
      await pool.query(
        `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE) ON CONFLICT (uuid_operacion) DO NOTHING`,
        [b.id || uuid, uuid, b.sesionId, b.alumnoId || 'u1', b.estado || 'ASISTIO', b.fechaHora || Date.now()]
      );
      return enviarJson(res, 200, { aceptado: true, idempotente: false, mensaje: 'Asistencia registrada en Neon' });
    }

    // 7. Justificaciones
    if (method === 'GET' && path === 'api/justificaciones') {
      const alumnoId = urlObj.searchParams.get('alumnoId');
      const { rows } = alumnoId
        ? await pool.query(
            `SELECT j.* FROM justificaciones j
             JOIN asistencias a ON a.id = j.asistencia_id
             WHERE a.alumno_id = $1`,
            [alumnoId]
          )
        : await pool.query('SELECT * FROM justificaciones');
      return enviarJson(res, 200, rows.map(mapJustificacion));
    }

    if (method === 'POST' && path === 'api/justificaciones') {
      const b = await leerBody(req);
      const id = b.id || `j_${crypto.randomUUID().slice(0, 8)}`;
      await pool.query(
        `INSERT INTO justificaciones (id, asistencia_id, motivo, evidencia_url, estado)
         VALUES ($1, $2, $3, $4, 'PENDIENTE')
         ON CONFLICT (asistencia_id) DO UPDATE SET motivo = EXCLUDED.motivo, evidencia_url = EXCLUDED.evidencia_url, estado = 'PENDIENTE'`,
        [id, b.asistenciaId, b.motivo, b.evidenciaUrl]
      );
      return enviarJson(res, 200, { aceptado: true, idempotente: false, mensaje: 'Justificación enviada a Neon' });
    }

    if (method === 'PUT' && path.match(/^api\/justificaciones\/[^/]+$/)) {
      const id = path.split('/')[2];
      const b = await leerBody(req);
      const estado = b.estado || (b.aprobar ? 'APROBADA' : 'RECHAZADA');
      await pool.query('UPDATE justificaciones SET estado = $1 WHERE id = $2', [estado, id]);
      return enviarJson(res, 200, { ok: true, mensaje: `Justificación ${estado} en Neon` });
    }

    // 8. Pensiones y Banco Andino
    if (method === 'GET' && (path === 'api/pensiones' || path === 'api/pensiones/mias')) {
      const alumnoId = urlObj.searchParams.get('alumnoId');
      const { rows } = alumnoId
        ? await pool.query('SELECT * FROM pensiones WHERE alumno_id = $1 ORDER BY periodo', [alumnoId])
        : await pool.query('SELECT * FROM pensiones ORDER BY alumno_id, periodo');
      return enviarJson(res, 200, rows.map(mapPension));
    }

    if (method === 'POST' && (path.match(/^api\/pensiones\/[^/]+\/qr$/) || path === 'api/pensiones/pagar' || path === 'api/pensiones/pago')) {
      const b = await leerBody(req);
      const pensionId = (path === 'api/pensiones/pagar' || path === 'api/pensiones/pago') ? b.pensionId : path.split('/')[2];
      const resp = await procesarPagoBanco(pensionId);
      return enviarJson(res, 200, resp);
    }

    // 9. Operaciones idempotentes (SyncQueue offline-first de app_alumno y otras apps)
    if (method === 'POST' && path === 'api/operaciones') {
      const op = await leerBody(req);
      const uuid = op.uuidOperacion;
      if (!uuid) return enviarJson(res, 400, { mensaje: 'uuidOperacion requerido' });

      const { rows: prev } = await pool.query(
        'SELECT 1 FROM operaciones_idempotentes WHERE uuid_operacion = $1',
        [uuid]
      );
      if (prev.length > 0) {
        return enviarJson(res, 200, { aceptado: true, idempotente: true, mensaje: 'Operación ya procesada anteriormente' });
      }

      const payload = typeof op.payload === 'string' ? JSON.parse(op.payload || '{}') : (op.payload || {});
      if (op.entidad === 'MATRICULA') {
        await procesarMatricula(payload.alumnoId || 'u1', payload.cursoId, op.idEntidadLocal);
      } else if (op.entidad === 'ASISTENCIA') {
        await pool.query(
          `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE) ON CONFLICT (uuid_operacion) DO NOTHING`,
          [op.idEntidadLocal || uuid, uuid, payload.sesionId, payload.alumnoId || 'u1', payload.estado || 'ASISTIO', payload.fechaHora || Date.now()]
        );
      } else if (op.entidad === 'JUSTIFICACION') {
        await pool.query(
          `INSERT INTO justificaciones (id, asistencia_id, motivo, evidencia_url, estado)
           VALUES ($1, $2, $3, $4, 'PENDIENTE')
           ON CONFLICT (asistencia_id) DO UPDATE SET motivo = EXCLUDED.motivo, evidencia_url = EXCLUDED.evidencia_url`,
          [op.idEntidadLocal || `j_${uuid.slice(0, 8)}`, payload.asistenciaId, payload.motivo, payload.evidenciaUrl || '']
        );
      } else if (op.entidad === 'PENSION') {
        await procesarPagoBanco(payload.pensionId);
      } else if (op.entidad === 'NOTAS') {
        const pf = Math.round(((payload.notaC1 || 0) * 0.20 + (payload.notaEP || 0) * 0.25 + (payload.notaC2 || 0) * 0.20 + (payload.notaEF || 0) * 0.35) * 10) / 10;
        await pool.query(
          `UPDATE matriculas SET nota_c1 = $2, nota_ep = $3, nota_c2 = $4, nota_ef = $5, nota = $6 WHERE id = $1`,
          [payload.matriculaId, payload.notaC1, payload.notaEP, payload.notaC2, payload.notaEF, pf]
        );
      }

      await pool.query(
        'INSERT INTO operaciones_idempotentes (uuid_operacion, entidad, tipo_operacion, procesado_en) VALUES ($1,$2,$3,$4)',
        [uuid, op.entidad, op.tipoOperacion || 'CREACION', Date.now()]
      );
      return enviarJson(res, 200, { aceptado: true, idempotente: false, mensaje: 'Operación sincronizada con Neon' });
    }

    // 10. Resumen unificado para App Docente/Admin
    if (method === 'GET' && path === 'api/docente/resumen') {
      const [cursos, matriculas, sesiones, asistencias, justificaciones, pensiones, riesgos, apoyos] = await Promise.all([
        pool.query('SELECT * FROM cursos ORDER BY id'),
        pool.query('SELECT * FROM matriculas ORDER BY curso_id, alumno_id'),
        pool.query('SELECT * FROM sesiones ORDER BY fecha DESC, inicio DESC'),
        pool.query('SELECT * FROM asistencias ORDER BY fecha_hora DESC'),
        pool.query('SELECT * FROM justificaciones'),
        pool.query('SELECT * FROM pensiones ORDER BY alumno_id, periodo'),
        pool.query('SELECT * FROM riesgo_alumno ORDER BY riesgo DESC'),
        pool.query('SELECT * FROM acciones_apoyo ORDER BY fecha DESC')
      ]);
      return enviarJson(res, 200, {
        cursos: cursos.rows.map(mapCurso),
        matriculas: matriculas.rows.map(mapMatricula),
        sesiones: sesiones.rows.map(mapSesion),
        asistencias: asistencias.rows.map(mapAsistencia),
        justificaciones: justificaciones.rows.map(mapJustificacion),
        pensiones: pensiones.rows.map(mapPension),
        riesgos: riesgos.rows.map((r) => ({
          id: r.id, alumnoId: r.alumno_id, cursoId: r.curso_id,
          riesgo: Number(r.riesgo), factoresJson: r.factores_json, fecha: r.fecha
        })),
        accionesApoyo: apoyos.rows.map((a) => ({
          id: a.id, alumnoId: a.alumno_id, tipo: a.tipo, nota: a.nota, fecha: a.fecha
        }))
      });
    }

    // 11. Resumen unificado para App Apoderado (RN-06: solo alumnos vinculados y autorizados)
    if (method === 'GET' && path.match(/^api\/apoderado\/[^/]+\/resumen$/)) {
      const usuarioId = path.split('/')[2];
      const { rows: vinc } = await pool.query(
        'SELECT * FROM alumnos_vinculados WHERE apoderado_id = $1 AND autorizado = TRUE',
        [usuarioId]
      );
      const alumnoIds = vinc.map((v) => v.id);
      if (alumnoIds.length === 0) {
        return enviarJson(res, 200, { alumnosVinculados: [], cursos: [], matriculas: [], sesiones: [], asistencias: [], justificaciones: [], pensiones: [] });
      }
      const [cursos, matriculas, sesiones, asistencias, justificaciones, pensiones] = await Promise.all([
        pool.query('SELECT * FROM cursos ORDER BY id'),
        pool.query('SELECT * FROM matriculas WHERE alumno_id = ANY($1) ORDER BY curso_id', [alumnoIds]),
        pool.query('SELECT * FROM sesiones ORDER BY fecha DESC, inicio DESC'),
        pool.query('SELECT * FROM asistencias WHERE alumno_id = ANY($1) ORDER BY fecha_hora DESC', [alumnoIds]),
        pool.query(
          `SELECT j.* FROM justificaciones j JOIN asistencias a ON a.id = j.asistencia_id WHERE a.alumno_id = ANY($1)`,
          [alumnoIds]
        ),
        pool.query('SELECT * FROM pensiones WHERE alumno_id = ANY($1) ORDER BY periodo', [alumnoIds])
      ]);
      return enviarJson(res, 200, {
        alumnosVinculados: vinc.map((v) => ({
          id: v.id, apoderadoId: v.apoderado_id, nombre: v.nombre, codigo: v.codigo,
          carrera: v.carrera, ciclo: Number(v.ciclo), autorizado: Boolean(v.autorizado)
        })),
        cursos: cursos.rows.map(mapCurso),
        matriculas: matriculas.rows.map(mapMatricula),
        sesiones: sesiones.rows.map(mapSesion),
        asistencias: asistencias.rows.map(mapAsistencia),
        justificaciones: justificaciones.rows.map(mapJustificacion),
        pensiones: pensiones.rows.map(mapPension)
      });
    }

    // 12. ML-01 y Acciones de Apoyo
    if (method === 'GET' && path === 'api/ml/riesgo') {
      const { rows } = await pool.query('SELECT * FROM riesgo_alumno ORDER BY riesgo DESC');
      return enviarJson(res, 200, rows.map((r) => ({
        id: r.id, alumnoId: r.alumno_id, cursoId: r.curso_id,
        riesgo: Number(r.riesgo), factoresJson: r.factores_json, fecha: r.fecha
      })));
    }

    if (method === 'POST' && path === 'api/acciones-apoyo') {
      const b = await leerBody(req);
      const id = b.id || `ap_${Date.now()}`;
      await pool.query(
        'INSERT INTO acciones_apoyo (id, alumno_id, tipo, nota, fecha) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',
        [id, b.alumnoId, b.tipo, b.nota, b.fecha || hoyIso()]
      );
      return enviarJson(res, 200, { ok: true, mensaje: 'Acción de apoyo registrada en Neon' });
    }

    return enviarJson(res, 404, { mensaje: `Ruta no encontrada: ${method} /${path}` });
  } catch (err) {
    console.error('Error API:', err);
    return enviarJson(res, 400, { mensaje: err.message || 'Error interno en API UniGestión' });
  }
});

asegurarEsquemaYSemilla()
  .then(() => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`UniGestión API REST + Neon PostgreSQL escuchando en http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Fallo al inicializar esquema/semilla Neon:', err);
    process.exit(1);
  });
