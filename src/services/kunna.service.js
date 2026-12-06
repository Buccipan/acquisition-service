"use strict";

function getTimeRange() {
  const now = new Date();
  const addDays = now.getHours() >= 23 ? 1 : 0;

  // Fecha objetivo a las 00:00:00.000Z (hoy si <23h, mañana si >=23h)
  const predictionDate = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + addDays, 0, 0, 0, 0)
  );

  // Intervalo exclusivo de 3 días completos previos a predictionDate
  const end = new Date(predictionDate.getTime());
  const start = new Date(end.getTime());
  start.setUTCDate(start.getUTCDate() - 3);

  return { start, end, predictionDate };
}

async function fetchKunna(timeStart, timeEnd) {
  const url = process.env.KUNNA_URL;
  const token = process.env.TOKEN;
  const alias = process.env.KUNNA_ALIAS;

  const body = {
    time_range: {
      start: timeStart.toISOString(),
      end: timeEnd.toISOString()
    },
    aggregation: {
      operations: "sum",
      interval_minutes: 1440,
      group_by: "device_id"
    },
    filters: [
      {
        field: "device_id",
        values: [alias]
      },
      {
        field: "magnitude",
        values: ["electricityfacility"]
      }
    ],
    export_format: "json"
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-token-open-api": token
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    throw new Error(`KUNNA_BAD_STATUS: ${response.status}`);
  }

  return response.json();
}

function processMeasurements(data) {
  const records = data?.data?.records;

  if (!Array.isArray(records)) {
    throw new Error("KUNNA_INVALID_RESULT: records no es un array");
  }

  const measurements = records
    .map((record) => ({
      timestamp: new Date(record.timestamp),
      consumption: Number(record.value)
    }))
    .filter(
      (m) => !Number.isNaN(m.timestamp.getTime()) && Number.isFinite(m.consumption)
    )
    .sort((a, b) => b.timestamp - a.timestamp); // Del más reciente al más antiguo

  if (measurements.length < 3) {
    throw new Error(
      `KUNNA_INSUFFICIENT_DATA: se esperaban 3 días y llegaron ${measurements.length}`
    );
  }

  return measurements.slice(0, 3);
}

function buildFeatures(measurements, predictionDate) {
  const consumo_t = measurements[0].consumption;
  const consumo_t_1 = measurements[1].consumption;
  const consumo_t_2 = measurements[2].consumption;

  const hora = predictionDate.getUTCHours(); // 0-23
  const dia_semana = (predictionDate.getUTCDay() + 6) % 7; // JS (Dom=0) -> Python (Lun=0)
  const mes = predictionDate.getUTCMonth() + 1; // JS (0-11) -> Python (1-12)
  const dia_mes = predictionDate.getUTCDate(); // 1-31

  return [
    consumo_t,
    consumo_t_1,
    consumo_t_2,
    hora,
    dia_semana,
    mes,
    dia_mes
  ];
}

async function acquireSample() {
  const timeRange = getTimeRange();
  console.log("Rango solicitado a KUNNA:", timeRange);

  const data = await fetchKunna(timeRange.start, timeRange.end);

  const measurements = processMeasurements(data);
  console.log("Medidas procesadas (más reciente -> más antigua):", measurements);

  const features = buildFeatures(measurements, timeRange.predictionDate);
  console.log("Features generadas:", features);

  return {
    source: "KUNNA",
    deviceId: process.env.KUNNA_ALIAS,
    magnitude: "electricityfacility",
    metric: "kWh",
    timeStart: timeRange.start,
    timeEnd: timeRange.end,
    predictionDate: timeRange.predictionDate,
    measurements,
    features,
    featureCount: features.length
  };
}

module.exports = {
  acquireSample
};