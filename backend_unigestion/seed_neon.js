const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('./db');

function sha256(texto) {
  return crypto.createHash('sha256').update(texto).digest('hex');
}

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

const CAMPUS_LAT = -12.0453;
const CAMPUS_LON = -77.0311;

async function asegurarEsquemaYSemilla() {
  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schemaSql);

  const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS total FROM usuarios');
  if (countRows[0].total > 0) {
    console.log('Neon PostgreSQL: esquema verificado y semilla ya existente.');
    return;
  }

  console.log('Neon PostgreSQL: sembrando datos iniciales de UniGestión Perú...');

  // 1. Usuarios (claves hasheadas SHA-256 compatibles con HashUtil.kt)
  const usuarios = [
    ['u1', '2026-104512', 'Mateo Quispe Vargas', 'alumno@uni.pe', sha256('alumno123'), 'alumno', 'Ingeniería', 6],
    ['u2', 'DOC-901', 'Carlos Mendoza', 'docente@uni.pe', sha256('docente123'), 'docente', 'Ingeniería', 0],
    ['u3', 'APO-501', 'Rosa Vargas', 'apoderado@uni.pe', sha256('apoderado123'), 'apoderado', 'Familia', 0],
    ['u4', 'ADM-001', 'Ana Torres', 'admin@uni.pe', sha256('admin123'), 'administrativo', 'Administración', 0],
    ['u5', '2026-108920', 'Lucía Quispe Vargas', 'lucia@uni.pe', sha256('alumno123'), 'alumno', 'Arquitectura', 3],
    ['u6', '2026-109105', 'Diego Huamán Flores', 'diego@uni.pe', sha256('alumno123'), 'alumno', 'Ingeniería', 6]
  ];
  for (const u of usuarios) {
    await pool.query(
      `INSERT INTO usuarios (id, codigo, nombre, correo, clave_hash, rol, facultad, ciclo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
      u
    );
  }

  // 2. Catálogo de 30 cursos
  const nombresCursos = [
    'Desarrollo de Aplicaciones Móviles', 'Arquitectura de Software', 'Base de Datos Avanzada',
    'Inteligencia Artificial', 'Ciberseguridad', 'Sistemas Operativos', 'Redes de Computadoras',
    'Gestión de Proyectos de TI', 'Contabilidad Financiera', 'Marketing Digital',
    'Finanzas Corporativas', 'Administración de Empresas', 'Derecho Constitucional',
    'Derecho Penal', 'Derecho Civil', 'Anatomía Humana', 'Fisiología', 'Farmacología',
    'Psicología General', 'Sociología', 'Filosofía del Derecho', 'Estructura de Datos',
    'Algoritmos y Programación', 'Cálculo Multivariable', 'Física General',
    'Química Orgánica', 'Estadística Aplicada', 'Economía General',
    'Liderazgo y Ética', 'Comunicación Efectiva'
  ];
  const facultades = ['Ingeniería', 'Ciencias Empresariales', 'Derecho', 'Salud', 'Humanidades'];
  const modalidades = ['Presencial', 'Virtual'];
  const docentes = ['Ing. Carlos Mendoza', 'Dra. Elena Soto', 'Mg. Luis Paredes', 'Dr. Roberto Huamán', 'Ing. Patricia Quispe', 'Mg. Jorge Salazar'];
  const aulas = ['Lab 402 - Pab. A', 'Aula 305 - Pab. B', 'Lab BD 204 - Pab. A', 'Lab IA 201 - Pab. C', 'Aula 504 - Pab. A', 'Aula 201 - Pab. D'];
  const horarios = ['Lun/Mié 08:00-10:00', 'Mar/Jue 10:00-12:00', 'Mié/Vie 14:00-16:00', 'Lun/Jue 16:00-18:00', 'Mar/Vie 08:00-10:00', 'Sáb 09:00-13:00'];

  for (let i = 0; i < nombresCursos.length; i++) {
    await pool.query(
      `INSERT INTO cursos (id, nombre, facultad, ciclo, modalidad, cupo_maximo, matriculados, docente, aula, horario, creditos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) DO NOTHING`,
      [
        `c${i + 1}`,
        nombresCursos[i],
        facultades[i % facultades.length],
        (i % 10) + 1,
        modalidades[i % modalidades.length],
        30 + (i % 10),
        20 + (i % 9),
        docentes[i % docentes.length],
        aulas[i % aulas.length],
        horarios[i % horarios.length],
        i % 3 === 2 ? 3 : 4
      ]
    );
  }

  // 3. Matrículas iniciales (con C1, EP, C2, EF)
  const matriculas = [
    ['m1', 'u1', 'c1', 16.6, 'MATRICULADO', 'Mateo Quispe Vargas', 16.0, 17.0, 16.0, 17.0],
    ['m2', 'u1', 'c2', 14.3, 'MATRICULADO', 'Mateo Quispe Vargas', 14.0, 15.0, 13.0, 14.7],
    ['m3', 'u1', 'c3', 11.4, 'MATRICULADO', 'Mateo Quispe Vargas', 11.0, 12.0, 10.5, 11.7],
    ['m4', 'u1', 'c4', 17.5, 'MATRICULADO', 'Mateo Quispe Vargas', 17.0, 18.0, 17.0, 17.7],
    ['m5', 'u1', 'c5', 15.2, 'MATRICULADO', 'Mateo Quispe Vargas', 15.0, 15.0, 16.0, 15.0],
    ['m6', 'u5', 'c12', 17.0, 'MATRICULADO', 'Lucía Quispe Vargas', 17.0, 17.0, 17.0, null],
    ['m7', 'u5', 'c19', 13.5, 'MATRICULADO', 'Lucía Quispe Vargas', 13.0, 14.0, 13.0, null],
    ['m8', 'u6', 'c1', 10.6, 'MATRICULADO', 'Diego Huamán Flores', 11.0, 10.0, 11.0, 10.5],
    ['m9', 'u6', 'c2', 8.9, 'MATRICULADO', 'Diego Huamán Flores', 9.0, 8.5, 9.0, 9.1]
  ];
  for (const m of matriculas) {
    await pool.query(
      `INSERT INTO matriculas (id, alumno_id, curso_id, nota, estado, alumno_nombre, nota_c1, nota_ep, nota_c2, nota_ef)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
      m
    );
  }

  // 4. Sesiones cerradas (historial) y abiertas (QR vivo)
  for (let c = 1; c <= 5; c++) {
    for (let n = 1; n <= 8; n++) {
      const dia = String(10 + n * 2).padStart(2, '0');
      await pool.query(
        `INSERT INTO sesiones (id, curso_id, fecha, inicio, fin, latitud, longitud)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
        [`s${c}_${n}`, `c${c}`, `2026-05-${dia}`, '08:00', '10:00', CAMPUS_LAT, CAMPUS_LON]
      );
    }
    const horas = ['08:00', '10:00', '14:00', '16:00', '18:00'];
    await pool.query(
      `INSERT INTO sesiones (id, curso_id, fecha, inicio, fin, latitud, longitud)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [`s_qr_c${c}`, `c${c}`, hoyIso(), horas[c - 1], null, CAMPUS_LAT, CAMPUS_LON]
    );
  }

  // 5. Asistencias semilla para u1
  const ahora = Date.now();
  for (let n = 1; n <= 8; n++) {
    const est1 = (n === 2 || n === 4) ? 'FALTA' : 'ASISTIO';
    await pool.query(
      `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [`a_c1_${n}`, `seed_a_c1_${n}`, `s1_${n}`, 'u1', est1, ahora - n * 86400000, true]
    );
    const est2 = (n === 2) ? 'FALTA' : 'ASISTIO';
    await pool.query(
      `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [`a_c2_${n}`, `seed_a_c2_${n}`, `s2_${n}`, 'u1', est2, ahora - n * 86400000, true]
    );
    await pool.query(
      `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [`a_c3_${n}`, `seed_a_c3_${n}`, `s3_${n}`, 'u1', 'ASISTIO', ahora - n * 86400000, true]
    );
    const est4 = (n === 5) ? 'FALTA' : 'ASISTIO';
    await pool.query(
      `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [`a_c4_${n}`, `seed_a_c4_${n}`, `s4_${n}`, 'u1', est4, ahora - n * 86400000, true]
    );
    await pool.query(
      `INSERT INTO asistencias (id, uuid_operacion, sesion_id, alumno_id, estado, fecha_hora, sincronizado)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [`a_c5_${n}`, `seed_a_c5_${n}`, `s5_${n}`, 'u1', 'ASISTIO', ahora - n * 86400000, true]
    );
  }

  // 6. Justificaciones
  await pool.query(
    `INSERT INTO justificaciones (id, asistencia_id, motivo, evidencia_url, estado)
     VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
    ['j1', 'a_c1_2', 'Certificado médico MINSA por lesión deportiva', 'content://evidencias/certificado_medico_j1.pdf', 'PENDIENTE']
  );
  await pool.query(
    `INSERT INTO justificaciones (id, asistencia_id, motivo, evidencia_url, estado)
     VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
    ['j2', 'a_c1_4', 'Viaje académico representando a la facultad', 'content://evidencias/oficio_decanato_j2.pdf', 'APROBADA']
  );

  // 7. Pensiones
  const pensiones = [
    ['p1', 'u1', '2026-01', 450.0, '2026-03-31', 'PAGADA', 'AND-100101'],
    ['p2', 'u1', '2026-02', 450.0, '2026-04-30', 'VENCIDA', null],
    ['p3', 'u1', '2026-03', 450.0, '2026-05-31', 'PENDIENTE', null],
    ['p4', 'u1', '2026-04', 450.0, '2026-06-30', 'PENDIENTE', null],
    ['p5', 'u5', '2026-01', 420.0, '2026-03-31', 'PAGADA', 'AND-100205'],
    ['p6', 'u5', '2026-02', 420.0, '2026-04-30', 'PENDIENTE', null]
  ];
  for (const p of pensiones) {
    await pool.query(
      `INSERT INTO pensiones (id, alumno_id, periodo, monto, vencimiento, estado, nro_operacion_banco)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      p
    );
  }

  // 8. Apoderados y alumnos vinculados (RN-06)
  await pool.query(
    `INSERT INTO apoderados (id, usuario_id, alumno_id, autorizado)
     VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
    ['apod1', 'u3', 'u1', true]
  );
  await pool.query(
    `INSERT INTO apoderados (id, usuario_id, alumno_id, autorizado)
     VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
    ['apod2', 'u3', 'u5', true]
  );
  await pool.query(
    `INSERT INTO alumnos_vinculados (id, apoderado_id, nombre, codigo, carrera, ciclo, autorizado)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
    ['u1', 'u3', 'Mateo Quispe Vargas', '2026-104512', 'Ing. de Sistemas', 6, true]
  );
  await pool.query(
    `INSERT INTO alumnos_vinculados (id, apoderado_id, nombre, codigo, carrera, ciclo, autorizado)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
    ['u5', 'u3', 'Lucía Quispe Vargas', '2026-108920', 'Arquitectura', 3, true]
  );

  // 9. Riesgo alumno ML-01 y Acciones de apoyo
  await pool.query(
    `INSERT INTO riesgo_alumno (id, alumno_id, curso_id, riesgo, factores_json, fecha)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
    ['r1', 'u6', 'c2', 0.81, 'Inasistencias 25%, Nota parcial 8.9, Pensión vencida', hoyIso()]
  );
  await pool.query(
    `INSERT INTO riesgo_alumno (id, alumno_id, curso_id, riesgo, factores_json, fecha)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
    ['r2', 'u1', 'c1', 0.42, '1 falta pendiente de justificar (12.5%)', hoyIso()]
  );
  await pool.query(
    `INSERT INTO acciones_apoyo (id, alumno_id, tipo, nota, fecha)
     VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
    ['ap1', 'u6', 'TUTORIA', 'Tutoría programada para refuerzo en Arquitectura de Software', hoyIso()]
  );

  console.log('Neon PostgreSQL: semilla completada exitosamente.');
}

if (require.main === module) {
  asegurarEsquemaYSemilla()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Error sembrando Neon:', err);
      process.exit(1);
    });
}

module.exports = { asegurarEsquemaYSemilla };
