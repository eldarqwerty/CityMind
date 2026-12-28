import { Building2, Leaf, Route, ShieldQuestion, UsersRound, Wallet, Workflow, type LucideIcon } from "lucide-react";
import type { AgentId } from "@/server/council/types";

export const AGENT_ICON: Record<AgentId, LucideIcon> = { economy: Building2, finance: Wallet, environment: Leaf, infrastructure: Route, social: UsersRound, critic: ShieldQuestion, orchestrator: Workflow };
