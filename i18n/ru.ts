import type { Dictionary } from "./en";
import { council } from "./ru/council";
import { domain } from "./ru/domain";
import { pages } from "./ru/pages";
import { ui } from "./ru/ui";

export const ru: Dictionary = { ...domain, ...ui, ...council, ...pages };
