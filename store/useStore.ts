import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mockCatalog, productsById, sizes, type Product, type Size, type Stock } from "@/data/mockCatalog";
import { useCrewRoom, type RoomAwards } from "./useCrewRoom";

export const RESERVATION_MS = 10 * 60 * 1000;

export type CartLine = { productId: string; size: Size; quantity: number };
export type ShippingZone = "Pasto" | "Ciudades principales" | "Resto de Colombia";
export type PaymentMethod = "Nequi" | "Wompi" | "Transferencia";
export const shippingRates: Record<ShippingZone, number> = {
  Pasto: 8000,
  "Ciudades principales": 15000,
  "Resto de Colombia": 22000,
};

export type Quote = {
  id: string;
  createdAt: string;
  type: string;
  amount: number;
  garment: string;
  description: string;
};

type Inventory = Record<string, Stock>;
type PersistedState = {
  inventory: Inventory;
  soldOut: string[];
  cart: CartLine[];
  reservationEndsAt: number | null;
  quotes: Quote[];
  roomAwards: RoomAwards;
};
type Result = { ok: true } | { ok: false; message: string };
export type Receipt = { id: string; total: number; method: PaymentMethod; newPieces: number };
type PaymentResult = { ok: true; receipt: Receipt } | { ok: false; message: string };

type Store = PersistedState & {
  ready: boolean;
  drawerOpen: boolean;
  markReady: () => void;
  setDrawer: (open: boolean) => void;
  setQuantity: (productId: string, size: Size, quantity: number) => Result;
  addItem: (productId: string, size: Size) => Result;
  addItems: (lines: readonly CartLine[]) => Result;
  startReservation: () => Result;
  expireReservation: () => boolean;
  pay: (zone: ShippingZone, method: PaymentMethod) => PaymentResult;
  adjustStock: (productId: string, size: Size, delta: number) => void;
  toggleSoldOut: (productId: string) => void;
  saveQuote: (quote: Quote) => void;
};

const inventory = Object.fromEntries(mockCatalog.map((product) => [product.id, { ...product.stock }]));
const success = { ok: true } as const;
const fail = (message: string) => ({ ok: false, message }) as const;

function sameLine(line: CartLine, productId: string, size: Size) {
  return line.productId === productId && line.size === size;
}

function validateLine(state: PersistedState, cart: CartLine[], productId: string, size: Size, quantity: number): Result {
  const product = productsById[productId];
  if (!product || !Number.isInteger(quantity) || quantity < 0) return fail("La cantidad no es válida.");
  if (product.previewOnly && quantity > 0) return fail(`${product.name} está disponible para prueba virtual.`);
  const stock = state.soldOut.includes(productId) ? 0 : state.inventory[productId]?.[size] ?? 0;
  if (quantity > stock) return fail(`No quedan suficientes unidades de ${product.name} en talla ${size}.`);
  const otherSizes = cart.filter((line) => line.productId === productId && line.size !== size)
    .reduce((sum, line) => sum + line.quantity, 0);
  if (product.type === "DROP" && quantity + otherSizes > 2) return fail(`Máximo 2 unidades de ${product.name} por drop.`);
  return success;
}

function expire(state: PersistedState, now: number): Partial<PersistedState> | undefined {
  if (state.reservationEndsAt !== null && state.reservationEndsAt <= now) {
    return { cart: [], reservationEndsAt: null };
  }
}

function reconcileCart(state: PersistedState, inventory: Inventory, soldOut: string[]) {
  const cart = state.cart.flatMap((line) => {
    const quantity = soldOut.includes(line.productId) ? 0 : Math.min(
      line.quantity, inventory[line.productId]?.[line.size] ?? 0,
    );
    return quantity > 0 ? [{ ...line, quantity }] : [];
  });
  return { cart, reservationEndsAt: cart.length ? state.reservationEndsAt : null };
}

export function availableStock(state: PersistedState, product: Product, now = Date.now()): Stock {
  const stock = state.inventory[product.id] ?? {};
  const hasReservation = state.reservationEndsAt !== null && state.reservationEndsAt > now;
  return Object.fromEntries(sizes.filter((size) => size in stock).map((size) => {
    const held = hasReservation ? state.cart.find((line) => sameLine(line, product.id, size))?.quantity ?? 0 : 0;
    return [size, state.soldOut.includes(product.id) ? 0 : Math.max(0, (stock[size] ?? 0) - held)];
  }));
}

export function stockStatus(stock: Stock) {
  const total = Object.values(stock).reduce((sum, quantity) => sum + quantity, 0);
  if (total === 0) return { text: "Sold out", tone: "out" };
  if (total <= 3) return { text: "Últimas unidades", tone: "low" };
  return { text: "En stock", tone: "in" };
}

export function subtotalOf(cart: CartLine[]) {
  return cart.reduce((sum, line) => sum + line.quantity * productsById[line.productId].price, 0);
}

export const useStore = create<Store>()(persist((set, get) => ({
  inventory,
  soldOut: [],
  cart: [],
  reservationEndsAt: null,
  quotes: [],
  roomAwards: {},
  ready: false,
  drawerOpen: false,

  markReady: () => set({ ready: true }),
  setDrawer: (drawerOpen) => set({ drawerOpen }),

  setQuantity: (productId, size, quantity) => {
    get().expireReservation();
    const state = get();
    const result = validateLine(state, state.cart, productId, size, quantity);
    if (!result.ok) return result;

    const otherLines = state.cart.filter((line) => !sameLine(line, productId, size));

    const cart = quantity ? [...otherLines, { productId, size, quantity }] : otherLines;
    set({ cart, reservationEndsAt: cart.length ? state.reservationEndsAt : null });
    return success;
  },

  addItem: (productId, size) => {
    get().expireReservation();
    const current = get().cart.find((line) => sameLine(line, productId, size))?.quantity ?? 0;
    const result = get().setQuantity(productId, size, current + 1);
    if (result.ok) set({ drawerOpen: true });
    return result;
  },

  addItems: (lines) => {
    get().expireReservation();
    const state = get();
    if (!lines.length) return fail("Selecciona al menos una prenda.");
    const cart = [...state.cart];
    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity < 1) return fail("La cantidad no es válida.");
      const index = cart.findIndex((entry) => sameLine(entry, line.productId, line.size));
      const quantity = line.quantity + (cart[index]?.quantity ?? 0);
      const result = validateLine(state, cart, line.productId, line.size, quantity);
      if (!result.ok) return result;
      const updated = { ...line, quantity };
      if (index < 0) cart.push(updated);
      else cart[index] = updated;
    }
    set({ cart, drawerOpen: true });
    return success;
  },

  startReservation: () => {
    get().expireReservation();
    const state = get();
    const { cart } = reconcileCart(state, state.inventory, state.soldOut);
    if (!cart.length) return fail("Agrega una prenda disponible para reservar.");
    set({ cart, reservationEndsAt: state.reservationEndsAt ?? Date.now() + RESERVATION_MS });
    return success;
  },

  expireReservation: () => {
    const next = expire(get(), Date.now());
    if (next) set(next);
    return Boolean(next);
  },

  pay: (zone, method) => {
    if (get().expireReservation()) return fail("La reserva venció. Agrega tus prendas de nuevo.");
    const state = get();
    if (!state.reservationEndsAt || !state.cart.length) return fail("Primero reserva las prendas de tu carrito.");
    const { cart } = reconcileCart(state, state.inventory, state.soldOut);
    if (cart.length !== state.cart.length || cart.some((line, index) => line.quantity !== state.cart[index].quantity)) {
      set({ cart, reservationEndsAt: null });
      return fail("El inventario cambió. Revisa el carrito y vuelve a reservar.");
    }
    const inventory = { ...state.inventory };
    for (const line of cart) {
      const stock = inventory[line.productId];
      inventory[line.productId] = { ...stock, [line.size]: (stock[line.size] ?? 0) - line.quantity };
    }
    const roomAwards = { ...state.roomAwards };
    const acquiredAt = new Date().toISOString();
    const newPieces = new Set(cart.map(({ productId }) => productId).filter((id) => !roomAwards[id]));
    for (const id of newPieces) roomAwards[id] = acquiredAt;
    const receipt = { id: crypto.randomUUID().slice(0, 8).toUpperCase(), total: subtotalOf(cart) + shippingRates[zone], method, newPieces: newPieces.size };
    set({ inventory, cart: [], reservationEndsAt: null, roomAwards });
    useCrewRoom.getState().storeAwards(roomAwards);
    return { ok: true, receipt };
  },

  adjustStock: (productId, size, delta) => {
    get().expireReservation();
    const state = get();
    const stock = state.inventory[productId];
    if (!stock || !(size in stock) || !Number.isInteger(delta)) return;
    const inventory = { ...state.inventory, [productId]: { ...stock, [size]: Math.max(0, Math.min(999, (stock[size] ?? 0) + delta)) } };
    set({ inventory, ...reconcileCart(state, inventory, state.soldOut) });
  },

  toggleSoldOut: (productId) => {
    get().expireReservation();
    const state = get();
    if (!productsById[productId]) return;
    const soldOut = state.soldOut.includes(productId)
      ? state.soldOut.filter((id) => id !== productId)
      : [...state.soldOut, productId];
    set({ soldOut, ...reconcileCart(state, state.inventory, soldOut) });
  },

  saveQuote: (quote) => set((state) => (
    state.quotes.some((previous) => previous.id === quote.id) ? state : { quotes: [quote, ...state.quotes] }
  )),

}), {
  name: "crema-commercial-beta-v1",
  storage: createJSONStorage(() => localStorage),
  skipHydration: true,
  merge: (saved, current) => {
    const previous = saved as Partial<PersistedState> | undefined;
    const storedInventory = previous?.inventory ?? {};
    const mergedInventory = Object.fromEntries(Object.entries(inventory).map(([id, initial]) => {
      const stock = storedInventory[id];
      return [id, stock && Object.keys(stock).length ? stock : initial];
    }));
    return { ...current, ...previous, inventory: mergedInventory };
  },
  partialize: ({ inventory, soldOut, cart, reservationEndsAt, quotes, roomAwards }) => (
    { inventory, soldOut, cart, reservationEndsAt, quotes, roomAwards }
  ),
}));
