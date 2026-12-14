import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: string;
  message: string;
  type: ToastType;
  /** Present on action toasts: shown as buttons, toast stays until one is chosen */
  actions?: ToastAction[];
}

interface ToastStore {
  toasts: Toast[];
  addToast: (message: string, type?: ToastType, durationMs?: number) => void;
  /**
   * Show a toast with action buttons. It does not auto-dismiss and has no
   * close button: it disappears when an action is chosen or when it is
   * removed via `removeToast` (e.g. the request it represents is gone).
   * Returns the toast id.
   */
  addActionToast: (message: string, actions: ToastAction[], type?: ToastType) => string;
  removeToast: (id: string) => void;
}

function generateToastId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],

  addToast: (message, type = 'info', durationMs = 3000) => {
    const id = generateToastId();
    set((state) => ({
      toasts: [...state.toasts, { id, message, type }],
    }));

    // Auto-dismiss
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, durationMs);
  },

  addActionToast: (message, actions, type = 'info') => {
    const id = generateToastId();
    set((state) => ({
      toasts: [...state.toasts, { id, message, type, actions }],
    }));
    return id;
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));