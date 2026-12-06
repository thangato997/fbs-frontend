import { create } from 'zustand';

interface AppState {
  isInitialized: boolean;
  setInitialized: (value: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  isInitialized: true,
  setInitialized: (value) => set({ isInitialized: value }),
}));
