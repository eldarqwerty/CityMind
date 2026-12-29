import type { Dictionary } from "./en";
import { council } from "./kk/council";
import { domain } from "./kk/domain";
import { game } from "./kk/game";
import { pages } from "./kk/pages";
import { ui } from "./kk/ui";

export const kk: Dictionary = { ...domain, ...ui, ...council, ...game, ...pages };
