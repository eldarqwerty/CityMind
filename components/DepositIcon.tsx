import type { Deposit } from "@/sim/land";

export const DEPOSIT_COLOR: Record<Deposit, string> = { oil: "#2b2f36", ore: "#8a432c", stone: "#8b8478", soil: "#4f7a34" };
const DEPOSIT_PATH: Record<Deposit, string> = {
  oil: "M5 .8C5.7 3.3 8 4.6 8 6.5a3 3 0 0 1-6 0C2 4.6 4.3 3.3 5 .8z",
  ore: "M5 1.2l1.6 2.2-.8 5.2H4.2l-.8-5.2zM2.4 4.4l.9 1.4.3 2.8H2L1.2 6zM7.6 4.4L8.8 6 8 8.6H6.4l.3-2.8z",
  stone: "M3.4 2h3.2l.4 2.8H3zM1 5.4h3.6v3H.6zM5.4 5.4H9l.4 3h-4z",
  soil: "M4.7 4.3h.6v4.5h-.6zM5 5.6C5.5 2.2 7.5 2 9 2 8.8 5.3 7 5.6 5 5.6zM5 5.6C4.5 2.2 2.5 2 1 2c.2 3.3 2 3.6 4 3.6z",
};
/** Drop, crystals, blocks or a sprout. */
export function DepositIcon({ deposit, size, ...at }: { deposit: Deposit; size: number; x?: number; y?: number; className?: string }) {
  return <svg {...at} width={size} height={size} viewBox="0 0 10 10" aria-hidden="true"><path d={DEPOSIT_PATH[deposit]} fill="currentColor" /></svg>;
}
