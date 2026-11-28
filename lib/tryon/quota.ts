export const MAX_CLIENT_TRYON_ATTEMPTS = 5;

export type TryOnQuota =
  | { role: "ADMIN"; remaining: null }
  | { role: "CLIENTE"; remaining: number };
