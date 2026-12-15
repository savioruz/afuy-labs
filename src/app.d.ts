// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {
    interface Locals {
      user: { id: number; username: string } | null;
      locale: 'id' | 'en';
    }
    interface PageData {
      user?: { id: number; username: string } | null;
      locale: 'id' | 'en';
    }
  }
}

export {};
