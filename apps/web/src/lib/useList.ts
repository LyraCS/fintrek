import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage, type ListResponse } from './api.js';

type State<T> = {
  status: 'loading' | 'ready' | 'error';
  items: T[];
  error: string | null;
};

/** Same loading/ready/error contract for every resource screen. */
export function useList<T>(path: string) {
  const [state, setState] = useState<State<T>>({ status: 'loading', items: [], error: null });
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading', items: [], error: null });
    api<ListResponse<T>>(path)
      .then((body) => {
        if (active) setState({ status: 'ready', items: body.items, error: null });
      })
      .catch((failure: unknown) => {
        if (active) setState({ status: 'error', items: [], error: errorMessage(failure) });
      });
    return () => {
      active = false;
    };
  }, [path, attempt]);

  return { ...state, reload };
}
