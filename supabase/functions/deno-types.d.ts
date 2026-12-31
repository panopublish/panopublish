/// <reference types="./remote.d.ts" />
// Global ambient type declarations for Deno environment in Supabase Edge Functions

export {};
declare global {
  namespace Deno {
    export interface Env {
      get(key: string): string | undefined;
      set(key: string, value: string): void;
      delete(key: string): void;
      toObject(): Record<string, string>;
    }
    export const env: Env;
  }
}
