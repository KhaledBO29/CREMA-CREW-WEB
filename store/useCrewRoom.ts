import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { productsById } from "@/data/mockCatalog";
import { nextDrop, productStoryLink } from "@/data/crew";

export type RoomStyle = "boy" | "girl";
export type Avatar = {
  silhouette: RoomStyle;
  skin: string;
  hair: "fade" | "trenzas" | "mullet" | "largo" | "ondas";
  hairColor: string;
  expression: "seria" | "sonrisa" | "guiño";
  glasses: boolean;
};
export type RoomSlot = "head" | "body" | "legs";
export type RoomAwards = Record<string, string>;
export type CrewNotice = {
  id: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
  read: boolean;
};

type CrewRoom = {
  room: RoomStyle;
  avatar: Avatar;
  equipped: Partial<Record<RoomSlot, string>>;
  unlocked: RoomAwards;
  notifications: CrewNotice[];
  followsDrop: boolean;
  vip: boolean;
  watched: string[];
  setRoom: (room: RoomStyle) => void;
  updateAvatar: (patch: Partial<Avatar>) => void;
  equip: (productId: string) => void;
  storeAwards: (awards: RoomAwards) => void;
  markRead: (id?: string) => void;
  followDrop: () => void;
  toggleVip: () => void;
  toggleWatch: (id: string) => void;
  checkAlerts: (now: number, lowStockProducts: string[]) => void;
};

export const ROOM_STORAGE_KEY = "crema-crew-room-storage";

function notice(id: string, title: string, detail: string, href: string, createdAt = new Date().toISOString()): CrewNotice {
  return { id, title, detail, href, createdAt, read: false };
}

function addNotice(list: CrewNotice[], item: CrewNotice) {
  return list.some(({ id }) => id === item.id) ? list : [item, ...list];
}

export const useCrewRoom = create<CrewRoom>()(persist((set) => ({
  room: "boy",
  avatar: { silhouette: "boy", skin: "#b97c57", hair: "fade", hairColor: "#221917", expression: "seria", glasses: false },
  equipped: {},
  unlocked: {},
  notifications: [],
  followsDrop: false,
  vip: false,
  watched: [],
  setRoom: (room) => set({ room }),
  updateAvatar: (patch) => set((state) => ({ avatar: { ...state.avatar, ...patch } })),
  equip: (id) => set((state) => {
    const product = productsById[id];
    if (!state.unlocked[id] || !product) return state;
    const slot = product.roomAsset2D.slot;
    const equipped = { ...state.equipped };
    if (equipped[slot] === id) delete equipped[slot];
    else equipped[slot] = id;
    return { equipped };
  }),
  storeAwards: (awards) => set((state) => {
    const acquired = Object.entries(awards).filter(([id]) => !state.unlocked[id] && productsById[id]);
    if (!acquired.length) return state;
    const unlocked = { ...state.unlocked };
    let notifications = state.notifications;
    for (const [id, date] of acquired) {
      unlocked[id] = date;
      notifications = addNotice(notifications, notice(
        `unlock:${id}`, "¡Nueva pieza en tu CREMA ROOM!", productsById[id].name,
        `/crema-room?pieza=${encodeURIComponent(id)}`, date,
      ));
    }
    return { unlocked, notifications };
  }),
  markRead: (id) => set((state) => {
    if (!state.notifications.some((item) => !item.read && (!id || item.id === id))) return state;
    return { notifications: state.notifications.map((item) => !id || item.id === id ? { ...item, read: true } : item) };
  }),
  followDrop: () => set((state) => ({
    followsDrop: !state.followsDrop,
    notifications: state.followsDrop ? state.notifications : addNotice(
      state.notifications, notice(`follow:${nextDrop.id}`, "Recordatorio activado", nextDrop.name, "/crew#proximo-drop"),
    ),
  })),
  toggleVip: () => set((state) => ({
    vip: !state.vip,
    notifications: state.vip ? state.notifications : addNotice(
      state.notifications, notice("vip:secret", "Drop secreto · Demo", "Night Shift está en la lista VIP de la Crew.", "/crew#proximo-drop"),
    ),
  })),
  toggleWatch: (id) => set((state) => ({
    watched: state.watched.includes(id) ? state.watched.filter((value) => value !== id) : [...state.watched, id],
  })),
  checkAlerts: (now, lowStockProducts) => set((state) => {
    let notifications = state.notifications;
    if (state.followsDrop && now >= Date.parse(nextDrop.date)) {
      notifications = addNotice(notifications, notice(`drop:${nextDrop.id}`, "Lanzamiento disponible · Demo", nextDrop.name, "/crew#proximo-drop", nextDrop.date));
    }
    for (const id of lowStockProducts) {
      if (state.watched.includes(id) && productsById[id]) {
        notifications = addNotice(notifications, notice(`stock:${id}`, "Últimas unidades", productsById[id].name, productStoryLink(id)));
      }
    }
    return notifications === state.notifications ? state : { notifications };
  }),
}), {
  name: ROOM_STORAGE_KEY,
  storage: createJSONStorage(() => localStorage),
  skipHydration: true,
  partialize: ({ room, avatar, equipped, unlocked, notifications, followsDrop, vip, watched }) => (
    { room, avatar, equipped, unlocked, notifications, followsDrop, vip, watched }
  ),
}));
