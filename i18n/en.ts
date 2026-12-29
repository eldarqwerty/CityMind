import { council } from "./en/council";
import { domain } from "./en/domain";
import { game } from "./en/game";
import { pages } from "./en/pages";
import { ui } from "./en/ui";

export const en = { ...domain, ...ui, ...council, ...game, ...pages };
export type Key = keyof typeof en;
export type Dictionary = Record<Key, string>;
