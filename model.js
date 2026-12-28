import { BusFront, Leaf, Zap, UsersRound, HeartPulse } from "lucide-react";
export const metrics = [
  [
    "Население",
    1248500,
    "",
    "#2467ed",
    UsersRound,
    "Число постоянных жителей города",
  ],
  ["Транспорт", 74, "%", "#d46a0c", BusFront, "Доля поездок без задержек"],
  ["Экология", 86, "%", "#009764", Leaf, "Доля станций с чистым воздухом"],
  ["Энергетика", 92, "%", "#8052ea", Zap, "Доля энергии из чистых источников"],
  [
    "Здоровье",
    81,
    "%",
    "#da4065",
    HeartPulse,
    "Доступность поликлиник в 15 минутах ходьбы",
  ],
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
