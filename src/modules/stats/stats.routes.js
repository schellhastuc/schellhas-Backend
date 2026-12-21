import { Router } from 'express';
import { getGa4Client, isGa4Configured, property } from '../../lib/ga4.js';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../utils/httpError.js';

const router = Router();
const cache = new Map();
const CACHE_MS = 60 * 60 * 1000; // GA4 se actualiza cada pocas horas: 1 h de cache alcanza.

const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

/** Devuelve el período actual y el anterior de igual duración (en hora de Argentina). */
function ranges(range) {
  const today = new Date(Date.now() - 3 * 3600000); // UTC-3
  today.setUTCHours(0, 0, 0, 0);
  let start;
  if (range === '7d') start = addDays(today, -6);
  else if (range === 'mes') start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  else start = addDays(today, -29);
  const days = Math.round((today - start) / 86400000) + 1;
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));
  return {
    days,
    current: { startDate: fmt(start), endDate: fmt(today) },
    previous: { startDate: fmt(prevStart), endDate: fmt(prevEnd) },
  };
}

const num = (row, i = 0) => Number(row?.metricValues?.[i]?.value ?? 0);
const change = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);

function sourceLabel(source) {
  const s = (source || '').toLowerCase();
  if (s.includes('google')) return 'Google';
  if (s.includes('instagram')) return 'Instagram';
  if (s.includes('facebook') || s === 'fb') return 'Facebook';
  if (s.includes('whatsapp') || s.includes('wa.me')) return 'WhatsApp';
  if (s === '(direct)' || s === '') return 'Entraron directo';
  return 'Otros';
}

async function buildStats(range) {
  const ga = getGa4Client();
  const { current, previous, days } = ranges(range);
  const base = { property: property() };
  const eventFilter = (names) => ({
    filter: { fieldName: 'eventName', inListFilter: { values: names } },
  });

  // Dimensiones personalizadas (alcance evento) que hay que registrar en GA4: si falta alguna, ese bloque vuelve null.
  const customReport = (dimension, limit) =>
    ga
      .runReport({
        ...base,
        dateRanges: [current],
        dimensions: [{ name: `customEvent:${dimension}` }],
        metrics: [{ name: 'eventCount' }],
        dimensionFilter: eventFilter(['whatsapp_click']),
        orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
        limit,
      })
      .catch((err) => {
        console.warn(`GA4: no se pudo leer customEvent:${dimension}`, err.message);
        return [null];
      });

  const [[totals], [events], [devices], [daily], [sources], topResult, branchResult, branches] = await Promise.all([
    ga.runReport({ ...base, dateRanges: [current, previous], metrics: [{ name: 'sessions' }] }),
    ga.runReport({
      ...base,
      dateRanges: [current, previous],
      dimensions: [{ name: 'eventName' }],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: eventFilter(['view_item', 'whatsapp_click']),
    }),
    ga.runReport({ ...base, dateRanges: [current], dimensions: [{ name: 'deviceCategory' }], metrics: [{ name: 'sessions' }] }),
    ga.runReport({ ...base, dateRanges: [current], dimensions: [{ name: 'date' }], metrics: [{ name: 'sessions' }], orderBys: [{ dimension: { dimensionName: 'date' } }] }),
    ga.runReport({ ...base, dateRanges: [current], dimensions: [{ name: 'sessionSource' }], metrics: [{ name: 'sessions' }] }),
    customReport('item_name', 10),
    customReport('branch', 10),
    prisma.branch.findMany({ orderBy: { order: 'asc' }, select: { key: true, name: true } }),
  ]);

  // Con 2 rangos GA agrega la dimensión "dateRange" (date_range_0 / date_range_1).
  const byRange = (rows, rangeIdx, match = () => true) =>
    (rows || [])
      .filter((r) => r.dimensionValues?.at(-1)?.value === `date_range_${rangeIdx}` && match(r))
      .reduce((acc, r) => acc + num(r), 0);
  const visits = byRange(totals.rows, 0);
  const visitsPrev = byRange(totals.rows, 1);
  const evt = (name, idx) => byRange(events.rows, idx, (r) => r.dimensionValues[0].value === name);
  const whatsapp = evt('whatsapp_click', 0);
  const whatsappPrev = evt('whatsapp_click', 1);
  const viewed = evt('view_item', 0);
  const viewedPrev = evt('view_item', 1);

  const deviceTotal = (devices.rows || []).reduce((a, r) => a + num(r), 0);
  const mobile = (devices.rows || []).filter((r) => ['mobile', 'tablet'].includes(r.dimensionValues[0].value)).reduce((a, r) => a + num(r), 0);

  // Completa los días sin visitas con 0.
  const dailyMap = new Map((daily.rows || []).map((r) => [r.dimensionValues[0].value, num(r)]));
  const perDay = [];
  for (let i = 0; i < days; i += 1) {
    const d = addDays(new Date(`${current.startDate}T00:00:00Z`), i);
    const key = fmt(d).replaceAll('-', '');
    perDay.push({ date: fmt(d), visits: dailyMap.get(key) ?? 0 });
  }

  const sourceTotals = {};
  (sources.rows || []).forEach((r) => {
    const label = sourceLabel(r.dimensionValues[0].value);
    sourceTotals[label] = (sourceTotals[label] || 0) + num(r);
  });
  const sourceSum = Object.values(sourceTotals).reduce((a, b) => a + b, 0);
  const sourceList = Object.entries(sourceTotals)
    .map(([label, value]) => ({ label, percent: sourceSum ? Math.round((value / sourceSum) * 100) : 0 }))
    .sort((a, b) => b.percent - a.percent);

  const topRows = topResult?.[0]?.rows;
  const topProducts = topRows
    ? topRows
        .map((r) => ({ name: r.dimensionValues[0].value, count: num(r) }))
        .filter((r) => r.name && r.name !== '(not set)' && r.name !== '(general)') // "(general)" = consultas sin producto
        .slice(0, 5)
    : null;

  // Consultas por local: siempre se listan todos los locales (con 0 si no tuvieron consultas)
  const branchRows = branchResult?.[0]?.rows;
  const byBranch = branchRows
    ? branches.map((b) => ({
        name: b.name,
        count: branchRows.filter((r) => r.dimensionValues[0].value === b.key).reduce((a, r) => a + num(r), 0),
      }))
    : null;

  return {
    range,
    period: current,
    updatedAt: new Date().toISOString(),
    cards: {
      visits: { value: visits, change: change(visits, visitsPrev) },
      whatsapp: { value: whatsapp, change: change(whatsapp, whatsappPrev) },
      productsViewed: { value: viewed, change: change(viewed, viewedPrev) },
      mobilePercent: deviceTotal ? Math.round((mobile / deviceTotal) * 100) : 0,
    },
    perDay,
    topProducts,
    byBranch,
    sources: sourceList,
  };
}

router.get('/', async (req, res) => {
  if (!isGa4Configured()) {
    throw new HttpError(503, 'Google Analytics todavía no está conectado. Cargá GA4_PROPERTY_ID y GA4_CREDENTIALS_JSON en el servidor.');
  }
  const range = ['7d', '30d', 'mes'].includes(req.query.range) ? req.query.range : '30d';
  const hit = cache.get(range);
  if (hit && Date.now() - hit.at < CACHE_MS && req.query.refresh !== '1') return res.json(hit.data);
  try {
    const data = await buildStats(range);
    cache.set(range, { at: Date.now(), data });
    return res.json(data);
  } catch (err) {
    console.error('GA4 error', err);
    throw new HttpError(502, 'No pudimos leer los datos de Google Analytics. Revisá que la cuenta de servicio tenga acceso a la propiedad.');
  }
});

export default router;
