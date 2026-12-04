#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generador de 3 años de datos históricos de prueba (2023-12-01 a 2026-11-30)
para UniGestión Perú · Caso 08 (Huancayo) · ETL, ML-01..ML-04 y Power BI.
"""
import csv
import math
import os
import random
from datetime import datetime, timedelta

random.seed(8)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_CSV = os.path.join(BASE_DIR, "asistencias_3_anios_2023_2026.csv")

CURSOS = [
    ("c1", "Desarrollo de Aplicaciones Móviles", "Ingeniería"),
    ("c2", "Arquitectura de Software", "Ingeniería"),
    ("c3", "Base de Datos Avanzada", "Ingeniería"),
    ("c9", "Contabilidad Financiera", "Ciencias Empresariales"),
    ("c13", "Derecho Constitucional", "Derecho"),
]

start = datetime(2023, 12, 1)
days = 365 * 3  # 3 años completos (1095 días)

rows = []
seq = 1000
for d in range(days):
    dt = start + timedelta(days=d)
    fstr = dt.strftime("%Y-%m-%d")
    for _ in range(3):  # 3,285 registros en 3 años
        seq += 1
        cid, cnom, fac = random.choice(CURSOS)
        pct_inasist = round(random.uniform(0.0, 28.0), 1)
        nota_parcial = round(max(4.0, min(20.0, 17.5 - pct_inasist * 0.25 + random.uniform(-2.5, 2.5))), 1)
        entregas_falt = random.choices([0, 1, 2, 3, 4], weights=[45, 25, 15, 10, 5])[0]
        pension_vencida = 1 if random.random() < 0.14 else 0
        horario_noche = 1 if random.random() < 0.35 else 0
        z = 1.2 + 0.16 * pct_inasist - 0.32 * nota_parcial + 0.45 * entregas_falt + 0.6 * pension_vencida + 0.4 * horario_noche
        prob_riesgo = round(1.0 / (1.0 + math.exp(-z)), 4)
        desaprobo = 1 if (pct_inasist > 20.0 or nota_parcial < 10.5) else 0
        rows.append({
            "id_registro": f"UG-{seq}",
            "fecha": fstr,
            "anio": dt.year,
            "mes": dt.month,
            "curso_id": cid,
            "curso": cnom,
            "facultad": fac,
            "pct_inasistencia": pct_inasist,
            "nota_parcial": nota_parcial,
            "entregas_faltantes": entregas_falt,
            "pension_vencida": pension_vencida,
            "horario_noche": horario_noche,
            "prob_riesgo_ml01": prob_riesgo,
            "desaprobo": desaprobo,
            "monto_pension_soles": 450.0,
            "pagada_a_tiempo": 0 if pension_vencida else 1,
        })

with open(OUT_CSV, "w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)

print(f"Generados {len(rows)} registros (3 años) -> {OUT_CSV}")
