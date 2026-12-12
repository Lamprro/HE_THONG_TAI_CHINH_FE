import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authHeaders, sessionExpired } from '../../shared/api/access';
import { API_BASE } from '../../shared/api/client';

const changes = new EventTarget();
const commandIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function onAdminCommandChanged(callback: (id: string) => void) {
  const handler = (event: Event) => callback((event as CustomEvent<string>).detail);
  changes.addEventListener('command-changed', handler);
  return () => changes.removeEventListener('command-changed', handler);
}

export function onAdminCommandStreamReconnected(callback: () => void) {
  changes.addEventListener('command-stream-reconnected', callback);
  return () => changes.removeEventListener('command-stream-reconnected', callback);
}

export function useAdminCommandEvents() {
  const cache = useQueryClient();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let connected = false;
    let retryDelay = 2000;

    async function connect() {
      try {
        const response = await fetch(API_BASE + '/api/admin/console/commands/events', {
          headers: { ...authHeaders(), Accept: 'text/event-stream', 'ngrok-skip-browser-warning': 'true' },
          signal, credentials: 'omit', redirect: 'error',
        });
        if (response.status === 401) { sessionExpired(); return; }
        if (response.status === 403 || response.status === 404) return;
        if (!response.ok) throw new Error('Unable to connect to command events');
        if (!response.headers.get('content-type')?.startsWith('text/event-stream') || !response.body) return;
        if (connected) {
          void cache.invalidateQueries({ queryKey: ['admin-command'], refetchType: 'none' });
          changes.dispatchEvent(new Event('command-stream-reconnected'));
        }
        connected = true;
        retryDelay = 2000;
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        try {
          let buffer = '';
          let eventName = '';
          let id = '';
          while (!signal.aborted) {
            const next = await reader.read();
            if (next.done) break;
            buffer += next.value;
            let newline = buffer.indexOf('\n');
            while (newline !== -1) {
              const line = buffer.slice(0, newline).replace(/\r$/, '');
              buffer = buffer.slice(newline + 1);
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) id = line.slice(5).trim();
              else if (!line) {
                if (eventName === 'command-changed' && commandIdPattern.test(id)) {
                  void cache.invalidateQueries({ queryKey: ['admin-command', id], exact: true });
                  void cache.invalidateQueries({ queryKey: ['admin-rows', 'admin_commands'], type: 'inactive', refetchType: 'none' });
                  void cache.invalidateQueries({ queryKey: ['admin-rows', '/api/admin/console/commands'], type: 'inactive', refetchType: 'none' });
                  changes.dispatchEvent(new CustomEvent('command-changed', { detail: id }));
                }
                eventName = '';
                id = '';
              }
              newline = buffer.indexOf('\n');
            }
          }
        } finally {
          reader.releaseLock();
        }
      } catch {
        if (signal.aborted) return;
      }
      if (!signal.aborted) {
        timer = window.setTimeout(() => void connect(), retryDelay);
        retryDelay = Math.min(retryDelay * 2, 60000);
      }
    }
    void connect();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [cache]);
}
