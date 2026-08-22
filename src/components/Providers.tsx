'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { ToastProvider } from '@/components/ui/Toaster';

// ============================================================
// Session context — hydrated from the server on every request,
// so client components always know who is signed in without
// extra round-trips.
// ============================================================

export type SessionInfo = {
  uid: string;
  name: string;
  email: string;
  role: string;
  avatar: string; // first letter, for the terminal avatar block
  orgName?: string | null;
  promoterStatus?: string | null;
} | null;

const SessionContext = createContext<SessionInfo>(null);

export function useSession(): SessionInfo {
  return useContext(SessionContext);
}

export function Providers({ session, children }: { session: SessionInfo; children: ReactNode }) {
  return (
    <SessionContext.Provider value={session}>
      <ToastProvider>{children}</ToastProvider>
    </SessionContext.Provider>
  );
}
