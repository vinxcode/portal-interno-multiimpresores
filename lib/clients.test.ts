import { describe, it, expect } from 'vitest';
import { mergeClients } from './clients';
import type { Client } from '@/lib/types/database';

function makeClient(id: string, name: string): Client {
  return {
    id,
    doc_id: '0000-000000-000-0',
    name,
    phone: null,
    email: null,
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

const alpha = makeClient('00000000-0000-4000-8000-000000000001', 'Alpha');
const zeta = makeClient('00000000-0000-4000-8000-000000000002', 'Zeta');
const serverClients = [alpha, zeta];

describe('Fusión de clientes del selector', () => {
  it('debe devolver la lista del servidor cuando no hay clientes creados', () => {
    expect(mergeClients(serverClients, [])).toEqual(serverClients);
  });

  it('debe insertar el cliente creado en su posición alfabética sin alterar el resto', () => {
    const beta = makeClient('00000000-0000-4000-8000-000000000003', 'Beta');

    expect(mergeClients(serverClients, [beta]).map((client) => client.name)).toEqual([
      'Alpha',
      'Beta',
      'Zeta',
    ]);
    expect(mergeClients(serverClients, [beta])).toEqual([alpha, beta, zeta]);
  });

  it('debe agregar al final un cliente creado que ordena después de los existentes', () => {
    const zorro = makeClient('00000000-0000-4000-8000-000000000004', 'Zorro');

    expect(mergeClients(serverClients, [zorro]).map((client) => client.name)).toEqual([
      'Alpha',
      'Zeta',
      'Zorro',
    ]);
  });

  it('debe insertar varios clientes creados, cada uno en su posición', () => {
    const media = makeClient('00000000-0000-4000-8000-000000000005', 'Media');
    const primera = makeClient('00000000-0000-4000-8000-000000000006', 'Aaa');

    expect(mergeClients(serverClients, [media, primera]).map((client) => client.name)).toEqual([
      'Aaa',
      'Alpha',
      'Media',
      'Zeta',
    ]);
  });

  it('no debe duplicar un cliente creado cuando el refresh ya lo incorporó a la lista del servidor', () => {
    const beta = makeClient('00000000-0000-4000-8000-000000000003', 'Beta');
    const refreshed = [alpha, beta, zeta];

    const merged = mergeClients(refreshed, [beta]);

    expect(merged).toHaveLength(3);
    expect(merged.filter((client) => client.id === beta.id)).toHaveLength(1);
  });

  it('no debe alterar la lista del servidor al insertar', () => {
    const beta = makeClient('00000000-0000-4000-8000-000000000003', 'Beta');

    mergeClients(serverClients, [beta]);

    expect(serverClients).toEqual([alpha, zeta]);
  });
});
