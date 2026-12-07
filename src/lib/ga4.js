import { BetaAnalyticsDataClient } from '@google-analytics/data';
import { env } from '../config/env.js';

let client = null;

function parseCredentials(raw) {
  if (!raw) return null;
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(text);
}

export function isGa4Configured() {
  return Boolean(env.ga4.propertyId && env.ga4.credentials);
}

export function getGa4Client() {
  if (!isGa4Configured()) return null;
  if (!client) {
    const credentials = parseCredentials(env.ga4.credentials);
    client = new BetaAnalyticsDataClient({
      credentials: { client_email: credentials.client_email, private_key: credentials.private_key },
      projectId: credentials.project_id,
    });
  }
  return client;
}

export const property = () => `properties/${env.ga4.propertyId}`;
