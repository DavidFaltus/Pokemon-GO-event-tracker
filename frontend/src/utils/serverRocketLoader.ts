import fs from 'node:fs';
import path from 'node:path';
import { API_BASE_URL } from '@/config';

export function readLocalRocketFallback() {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'fallback', 'rocket.json'),
    path.resolve(process.cwd(), '..', 'backend', 'data', 'rocket.json'),
    path.resolve(process.cwd(), '..', 'backend', 'rocket_cache.json'),
    path.resolve(process.cwd(), 'backend', 'data', 'rocket.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed && parsed.giovanni) return parsed;
    } catch {
      // ignore invalid cache file
    }
  }
  return undefined;
}

export async function getInitialRocketData() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/rocket`, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      if (data && data.giovanni) return data;
    }
  } catch {}
  return readLocalRocketFallback();
}
