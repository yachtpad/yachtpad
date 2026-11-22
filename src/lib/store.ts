import { useEffect } from "react";
import { create } from "zustand";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteBoat, deleteDeskBoat, listBoats, saveBoat, saveDeskBoat } from "@/lib/boats-api";
import { getAccount, type DeskInvite, type DeskSeat } from "@/lib/plans-api";
import type { PlanId } from "@/lib/plans";
import { blankBoat, type Boat } from "@/lib/types";

type State = {
  boats: Boat[];
  ready: boolean;
  ownerId: string;
  plan: PlanId | null;
  invites: DeskInvite[];
  desk: DeskSeat[];
  setAccount: (ownerId: string, boats: Boat[], plan: PlanId | null, invites: DeskInvite[], desk: DeskSeat[]) => void;
  setPlanLocal: (plan: PlanId) => void;
  setDesk: (desk: DeskSeat[], invites: DeskInvite[]) => void;
  addBoat: (boat: Boat) => void;
  addDeskBoat: (professionalId: string, boat: Boat) => void;
  update: (id: string, recipe: (boat: Boat) => Boat) => void;
  remove: (id: string) => void;
};

let saveQueue = Promise.resolve();

function enqueue(job: () => Promise<void>) {
  saveQueue = saveQueue.then(job).catch(() => undefined);
}

function locate(state: State, id: string) {
  if (state.boats.some((boat) => boat.id === id)) return { kind: "own" as const };
  for (const seat of state.desk) {
    if (seat.boats.some((boat) => boat.id === id)) return { kind: "desk" as const, professionalId: seat.professionalId };
  }
  return null;
}

export const useBroker = create<State>()((set, get) => ({
  boats: [],
  ready: false,
  ownerId: "",
  plan: null,
  invites: [],
  desk: [],
  setAccount: (ownerId, boats, plan, invites, desk) => set({ ownerId, boats, plan, invites, desk, ready: true }),
  setPlanLocal: (plan) => set({ plan, desk: plan === "brokerage" ? get().desk : [] }),
  setDesk: (desk, invites) => set({ desk, invites }),
  addBoat: (boat) => {
    set((state) => ({ boats: [boat, ...state.boats.filter((item) => item.id !== boat.id)] }));
    enqueue(() => saveBoat({ data: boat }).then(() => undefined));
  },
  addDeskBoat: (professionalId, boat) => {
    set((state) => ({
      desk: state.desk.map((seat) =>
        seat.professionalId === professionalId ? { ...seat, boats: [boat, ...seat.boats.filter((item) => item.id !== boat.id)] } : seat,
      ),
    }));
    enqueue(() => saveDeskBoat({ data: { professionalId, boat } }).then(() => undefined));
  },
  update: (id, recipe) => {
    const where = locate(get(), id);
    if (!where) return;
    if (where.kind === "own") {
      const current = get().boats.find((boat) => boat.id === id);
      if (!current) return;
      const next = { ...recipe(current), id: current.id, updatedAt: Date.now(), practice: false };
      set((state) => ({ boats: state.boats.map((boat) => (boat.id === id ? next : boat)) }));
      enqueue(() => saveBoat({ data: next }).then(() => undefined));
      return;
    }
    const seat = get().desk.find((item) => item.professionalId === where.professionalId);
    const current = seat?.boats.find((boat) => boat.id === id);
    if (!current || !seat) return;
    const next = { ...recipe(current), id: current.id, updatedAt: Date.now(), practice: false };
    set((state) => ({
      desk: state.desk.map((item) =>
        item.professionalId === seat.professionalId
          ? { ...item, boats: item.boats.map((boat) => (boat.id === id ? next : boat)) }
          : item,
      ),
    }));
    enqueue(() => saveDeskBoat({ data: { professionalId: seat.professionalId, boat: next } }).then(() => undefined));
  },
  remove: (id) => {
    const where = locate(get(), id);
    if (!where) return;
    if (where.kind === "own") {
      set((state) => ({ boats: state.boats.filter((boat) => boat.id !== id) }));
      enqueue(() => deleteBoat({ data: { id } }).then(() => undefined));
      return;
    }
    set((state) => ({
      desk: state.desk.map((seat) =>
        seat.professionalId === where.professionalId ? { ...seat, boats: seat.boats.filter((boat) => boat.id !== id) } : seat,
      ),
    }));
    enqueue(() => deleteDeskBoat({ data: { id, professionalId: where.professionalId } }).then(() => undefined));
  },
}));

export function useBoatsReady() {
  const { user, isPending } = useCurrentUserState();
  const ready = useBroker((state) => state.ready && state.ownerId === (user?.id ?? ""));
  const setAccount = useBroker((state) => state.setAccount);
  const userId = user?.id ?? "";

  useEffect(() => {
    if (isPending || !userId) return;
    let live = true;
    Promise.all([listBoats(), getAccount()])
      .then(([boats, account]) => {
        if (live) setAccount(userId, boats, account.plan, account.invites, account.desk);
      })
      .catch(() => {
        if (live) setAccount(userId, [], null, [], []);
      });
    return () => {
      live = false;
    };
  }, [isPending, userId, setAccount]);

  return !isPending && userId.length > 0 && ready;
}

export function newBoat() {
  return blankBoat();
}

export async function refreshDesk() {
  const account = await getAccount();
  useBroker.getState().setDesk(account.desk, account.invites);
  if (account.plan) useBroker.getState().setPlanLocal(account.plan);
}
