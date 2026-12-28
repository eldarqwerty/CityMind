import { BusFront, Leaf, Zap, UsersRound, HeartPulse } from "lucide-react";
export const metrics = [
  {
    name: "Население",
    unit: "",
    color: "#2467ed",
    Icon: UsersRound,
    description: "Число постоянных жителей города",
  },
  {
    name: "Транспорт",
    unit: "%",
    color: "#d46a0c",
    Icon: BusFront,
    description: "Доля поездок без задержек",
  },
  {
    name: "Экология",
    unit: "%",
    color: "#009764",
    Icon: Leaf,
    description: "Доля станций с чистым воздухом",
  },
  {
    name: "Энергетика",
    unit: "%",
    color: "#8052ea",
    Icon: Zap,
    description: "Доля энергии из чистых источников",
  },
  {
    name: "Здоровье",
    unit: "%",
    color: "#da4065",
    Icon: HeartPulse,
    description: "Доступность поликлиник в 15 минутах ходьбы",
  },
];
export { projects } from "./catalog.js";
export const pins = [
  [38, 31],
  [31, 61],
  [50, 48],
  [81, 28],
  [75, 73],
];
export const fmt = (n) => n.toLocaleString("ru-RU");
