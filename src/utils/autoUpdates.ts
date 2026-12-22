import { SiteUpdate } from '../../types';
import { GARENA_CHARACTERS, GARENA_LAST_SYNC } from '../data/garenaCharacters';
import { MAPS_DATA, SITE_UPDATES_DATA } from '../../constants';

export interface AutoUpdatesResponse {
  generatedAt: string;
  platformStats: {
    charactersCount: number;
    newCharacters: string[];
    mapsCount: number;
    latestVersion: string;
  };
  garenaSync: {
    ok: boolean;
    totalRemoteChars?: number;
    remoteNewChars?: string[];
    fetchedAt: string;
  };
  autoUpdates: SiteUpdate[];
}

/**
 * Generates live automatic update cards directly from the current state
 * of local platform datasets (characters, maps, latest release).
 * Whenever characters or datasets are updated, this updates automatically.
 */
export function buildLocalAutoUpdates(): SiteUpdate[] {
  const newChars = GARENA_CHARACTERS.filter(c => c.is_new);
  const newCharNames = newChars.map(c => c.name);
  const latestRelease = SITE_UPDATES_DATA[0];

  const results: SiteUpdate[] = [];

  if (newChars.length > 0) {
    const syncDate = new Date(GARENA_LAST_SYNC);
    const formattedSync = Number.isNaN(syncDate.getTime())
      ? new Date().toLocaleDateString('pt-BR')
      : syncDate.toLocaleDateString('pt-BR');

    results.push({
      id: `auto-roster-${GARENA_CHARACTERS.length}-${newCharNames.join('-').toLowerCase()}`,
      title: `Base Oficial Sincronizada: ${GARENA_CHARACTERS.length} Personagens (${newCharNames.join(' & ')} em destaque)`,
      tag: 'NOVO',
      version: latestRelease?.version || 'v3.2.0',
      date: formattedSync,
      description: `Detecção automática do elenco competitivo: ${GARENA_CHARACTERS.length} personagens ativos/passivos e ${MAPS_DATA.length} mapas disponíveis em todas as ferramentas.`,
      details: newChars.slice(0, 4).map(
        c => `${c.name} (${c.type}): ${c.ability} — ${(c.ability_introduction || c.abstract || '').slice(0, 110)}${(c.ability_introduction || '').length > 110 ? '...' : ''}`
      ),
      iconName: 'Users',
      linkPath: '/comparativo-meta',
      linkText: 'Comparar no Laboratório',
      source: 'auto',
      featured: false,
      author: 'Sincronização Automática'
    });
  }

  return results;
}

/**
 * Parses Portuguese or ISO date strings to timestamp for consistent newest-first sorting.
 */
export function parseUpdateTimestamp(item: SiteUpdate): number {
  if (item.createdAt) {
    if (typeof item.createdAt === 'number') return item.createdAt;
    if (typeof item.createdAt === 'object' && typeof item.createdAt.toMillis === 'function') {
      return item.createdAt.toMillis();
    }
    if (typeof item.createdAt === 'object' && typeof item.createdAt.seconds === 'number') {
      return item.createdAt.seconds * 1000;
    }
  }

  if (item.date) {
    const brMatch = item.date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (brMatch) {
      const [, dd, mm, yyyy] = brMatch;
      return new Date(Number(yyyy), Number(mm) - 1, Number(dd), 12, 0, 0).getTime();
    }
    const parsed = Date.parse(item.date);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return 0;
}

/**
 * Merges Firestore live updates, server auto-synced updates, and static changelog entries
 * while removing duplicates and keeping featured/newest releases ordered properly.
 */
export function mergeSiteUpdates(
  firestoreUpdates: SiteUpdate[],
  serverAutoUpdates: SiteUpdate[],
  staticUpdates: SiteUpdate[] = SITE_UPDATES_DATA
): SiteUpdate[] {
  const localAuto = buildLocalAutoUpdates();
  const allCandidates: SiteUpdate[] = [
    ...firestoreUpdates.map(u => ({ ...u, source: u.source || ('firestore' as const) })),
    ...serverAutoUpdates,
    ...staticUpdates,
    ...localAuto,
  ];

  const byId = new Map<string, SiteUpdate>();
  for (const item of allCandidates) {
    if (!item || !item.id) continue;
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff = parseUpdateTimestamp(b) - parseUpdateTimestamp(a);
    if (timeDiff !== 0) return timeDiff;
    // Prefer Firestore/manual site releases over external feed when dates tie
    const priority = (s?: string) => (s === 'firestore' ? 3 : s === 'manual' ? 2 : s === 'auto' ? 1 : 0);
    return priority(b.source) - priority(a.source);
  });
}
