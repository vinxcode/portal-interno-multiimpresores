import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientSelect } from './ClientSelect';
import type { Client } from '@/lib/types/database';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type InsertResult = { data: Client | null; error: { message: string } | null };

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  insertResult: null as Promise<InsertResult> | null,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseBrowserClient: () => ({
    from: () => ({
      insert: () => ({
        select: () => ({
          single: () => {
            if (!mocks.insertResult) throw new Error('El test debe configurar el resultado del insert.');
            return mocks.insertResult;
          },
        }),
      }),
    }),
  }),
}));

function makeClient(patch: Partial<Client>): Client {
  return {
    id: '00000000-0000-4000-8000-000000000000',
    doc_id: '0000-000000-000-0',
    name: 'Cliente de prueba',
    phone: null,
    email: null,
    created_at: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

const ALPHA_ID = '00000000-0000-4000-8000-000000000001';
const ZETA_ID = '00000000-0000-4000-8000-000000000002';
const BETA_ID = '00000000-0000-4000-8000-000000000003';

// Lista que entrega el servidor (ordenada por nombre), sin el cliente nuevo.
const serverClients = [makeClient({ id: ALPHA_ID, name: 'Alpha' }), makeClient({ id: ZETA_ID, name: 'Zeta' })];
const createdClient = makeClient({
  id: BETA_ID,
  doc_id: '0614-120214-101-2',
  name: 'Beta',
  phone: '2261-8890',
});

const onChange = vi.fn<(clientId: string | null) => void>();

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  onChange.mockClear();
  mocks.refresh.mockClear();
  mocks.insertResult = null;
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

function render(clients: Client[], value: string | null) {
  root.render(<ClientSelect clients={clients} value={value} onChange={onChange} canManageClients />);
}

function getSelect() {
  const select = container.querySelector<HTMLSelectElement>('#client-id');
  if (!select) throw new Error('No se encontró el selector de clientes.');
  return select;
}

function getOptionLabels() {
  return Array.from(getSelect().options).map((option) => option.textContent);
}

function clickButton(label: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label
  );
  if (!button) throw new Error(`No se encontró el botón ${label}.`);
  button.click();
}

function setInputValue(id: string, value: string) {
  const input = document.getElementById(id);
  if (!(input instanceof HTMLInputElement)) throw new Error(`No se encontró el campo ${id}.`);
  // Se usa el setter nativo para que React detecte el cambio en un input controlado.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function submitClientForm() {
  const form = container.querySelector('form');
  if (!form) throw new Error('No se encontró el formulario de nuevo cliente.');
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function createDeferred() {
  let resolve!: (value: InsertResult) => void;
  const promise = new Promise<InsertResult>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

/** Llena el modal y envía el formulario; el insert queda pendiente hasta resolverse. */
async function openAndSubmitClientForm() {
  const deferred = createDeferred();
  mocks.insertResult = deferred.promise;

  await act(async () => {
    render(serverClients, null);
  });
  await act(async () => {
    clickButton('Nuevo');
  });
  await act(async () => {
    setInputValue('client-doc', createdClient.doc_id);
    setInputValue('client-name', createdClient.name);
    setInputValue('client-phone', createdClient.phone ?? '');
  });
  await act(async () => {
    submitClientForm();
  });

  return deferred;
}

describe('ClientSelect', () => {
  it('debe mostrar y dejar seleccionado el cliente creado sin esperar el refresh del servidor', async () => {
    const deferred = await openAndSubmitClientForm();

    expect(onChange).not.toHaveBeenCalled();
    expect(getOptionLabels()).toEqual(['Seleccione un cliente...', 'Alpha', 'Zeta']);

    // Supabase confirma el insert y el refresh del servidor aún no ha respondido.
    await act(async () => {
      deferred.resolve({ data: createdClient, error: null });
    });

    expect(onChange).toHaveBeenCalledWith(BETA_ID);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);

    // El padre (QuoteBuilder) refleja en `value` el id notificado por onChange.
    await act(async () => {
      render(serverClients, BETA_ID);
    });

    expect(getSelect().value).toBe(BETA_ID);
    expect(getOptionLabels()).toEqual(['Seleccione un cliente...', 'Alpha', 'Beta', 'Zeta']);
    expect(container.textContent).toContain('0614-120214-101-2');
    expect(container.textContent).toContain('2261-8890');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('no debe duplicar el cliente creado cuando el refresh lo incorpora a la lista del servidor', async () => {
    const deferred = await openAndSubmitClientForm();
    await act(async () => {
      deferred.resolve({ data: createdClient, error: null });
    });

    // Llega la lista refrescada del servidor, ahora con el cliente nuevo.
    const refreshed = [serverClients[0], createdClient, serverClients[1]];
    await act(async () => {
      render(refreshed, BETA_ID);
    });

    expect(getOptionLabels()).toEqual(['Seleccione un cliente...', 'Alpha', 'Beta', 'Zeta']);
    expect(getSelect().value).toBe(BETA_ID);
  });

  it('debe conservar el cliente creado y seleccionado si el refresh aún no lo incluye', async () => {
    const deferred = await openAndSubmitClientForm();
    await act(async () => {
      deferred.resolve({ data: createdClient, error: null });
    });

    // Nueva lista del servidor (otra referencia) que todavía no trae el cliente.
    const staleClients = [...serverClients];
    await act(async () => {
      render(staleClients, BETA_ID);
    });

    expect(getOptionLabels()).toEqual(['Seleccione un cliente...', 'Alpha', 'Beta', 'Zeta']);
    expect(getSelect().value).toBe(BETA_ID);
  });

  it('no debe modificar el selector si la creación del cliente falla', async () => {
    const deferred = await openAndSubmitClientForm();

    await act(async () => {
      deferred.resolve({ data: null, error: { message: 'duplicate key value violates unique constraint' } });
    });

    expect(onChange).not.toHaveBeenCalled();
    expect(getOptionLabels()).toEqual(['Seleccione un cliente...', 'Alpha', 'Zeta']);
    // El modal permanece abierto mostrando el error.
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('duplicate key');
  });
});
