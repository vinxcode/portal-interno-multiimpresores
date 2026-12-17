import type { Client } from '@/lib/types/database';

/**
 * Incorpora a la lista del servidor los clientes creados desde el cotizador,
 * para mostrarlos de inmediato sin esperar al `router.refresh()`.
 *
 * - La lista del servidor llega ordenada por nombre, por lo que cada cliente
 *   nuevo se inserta en su posición alfabética.
 * - Si el refresh ya incorporó un cliente creado (mismo id), no se duplica.
 */
export function mergeClients(serverClients: Client[], createdClients: Client[]): Client[] {
  const knownIds = new Set(serverClients.map((client) => client.id));
  const merged = [...serverClients];

  for (const created of createdClients) {
    if (knownIds.has(created.id)) continue;
    knownIds.add(created.id);

    const index = merged.findIndex((client) => client.name.localeCompare(created.name, 'es') > 0);
    if (index === -1) {
      merged.push(created);
    } else {
      merged.splice(index, 0, created);
    }
  }

  return merged;
}
