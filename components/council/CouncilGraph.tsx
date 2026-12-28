"use client";
import "@xyflow/react/dist/style.css";
import { memo, useMemo } from "react";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Check, CircleAlert, LoaderCircle, TriangleAlert, UserCheck, type LucideIcon } from "lucide-react";
import { SPECIALISTS, type AgentId, type NodeId } from "@/server/council/types";
import { lastReports, useCouncil } from "@/lib/council";
import { useT } from "@/lib/i18n";
import { cn } from "../ui";
import { AGENT_ICON } from "./icons";

type Status = "idle" | "processing" | "analyzing" | "completed" | "conflict" | "failed" | "waiting";
const TONE: Record<Status, string> = { idle: "border-line text-muted", processing: "border-cyan text-cyan", analyzing: "border-cyan text-cyan", completed: "border-good/60 text-good", conflict: "border-warn text-warn", failed: "border-bad text-bad", waiting: "border-blue text-[#8fbaff]" };
const MARK: Partial<Record<Status, LucideIcon>> = { processing: LoaderCircle, analyzing: LoaderCircle, completed: Check, conflict: TriangleAlert, failed: CircleAlert, waiting: UserCheck };

/** Order of the real StateGraph: the top row prepares data, five members work in parallel, then the review and the decision. */
const X = (i: number) => i * 166;
const PLACE: Record<Exclude<NodeId, "clarify">, [number, number]> = {
  parse: [X(0), 0], validate: [X(1), 0], loadState: [X(2), 0], context: [X(3), 0], candidates: [X(4), 0], forecast: [X(5), 0],
  economy: [0, 150], finance: [198, 150], environment: [396, 150], infrastructure: [594, 150], social: [792, 150],
  merge: [0, 348], disagreements: [232, 348], critic: [466, 334], revise: [830, 348],
  rank: [485, 480], recommend: [213, 466], approval: [0, 480], adjust: [0, 600], apply: [232, 600], save: [485, 600],
};
type Side = "l" | "r" | "t" | "b";
const LINKS: [NodeId, NodeId, Side, Side, boolean?][] = [
  ["parse", "validate", "r", "l"], ["validate", "loadState", "r", "l"], ["loadState", "context", "r", "l"], ["context", "candidates", "r", "l"], ["candidates", "forecast", "r", "l"], ...SPECIALISTS.flatMap((a) => [["forecast", a, "b", "t"], [a, "merge", "b", "t"]] as [NodeId, NodeId, Side, Side][]),
  ["merge", "disagreements", "r", "l"], ["disagreements", "critic", "r", "l"], ["critic", "rank", "b", "t"], ["critic", "revise", "r", "l", true], ["revise", "forecast", "r", "r", true], ["rank", "recommend", "l", "r"], ["recommend", "approval", "l", "r"], ["approval", "apply", "b", "t"], ["approval", "adjust", "b", "t", true], ["apply", "save", "r", "l"],
];
const SIDES = [["l", Position.Left], ["r", Position.Right], ["t", Position.Top], ["b", Position.Bottom]] as const;
const AGENTS: Partial<Record<NodeId, AgentId>> = { ...Object.fromEntries(SPECIALISTS.map((a) => [a, a])), critic: "critic", recommend: "orchestrator" };

type StepNode = Node<{ id: NodeId; status: Status; ms: number; agent?: AgentId; note?: string }, "step">;
const Step = memo(function Step({ data, selected }: NodeProps<StepNode>) {
  const { t, f } = useT();
  const Mark = MARK[data.status], Icon = data.agent && AGENT_ICON[data.agent];
  return (
    <div data-node={data.id} data-status={data.status} className={cn("rounded-md border bg-[#0f1622] transition-colors", TONE[data.status], data.agent ? "w-[178px] px-3 py-2.5" : "w-[140px] px-2.5 py-2", selected && "ring-2 ring-blue")}>
      {SIDES.map(([id, side]) => <span key={id}><Handle id={id} type="target" position={side} className="!size-1 !min-h-0 !min-w-0 !border-0 !bg-transparent" /><Handle id={id} type="source" position={side} className="!size-1 !min-h-0 !min-w-0 !border-0 !bg-transparent" /></span>)}
      <div className="flex items-center gap-2">{Icon ? <Icon size={17} aria-hidden="true" className="flex-none" /> : null}<span className={cn("text-ink", data.agent ? "text-[13px] leading-tight font-medium" : "text-xs")}>{t(data.agent ? "agent." + data.agent : "node." + data.id)}</span>{Mark && !data.agent ? <Mark size={13} aria-hidden="true" className={cn("ml-auto flex-none", (data.status === "processing") && "animate-spin")} /> : null}</div>
      {data.agent ? <div className="mt-1.5 flex items-center gap-1.5 text-xs">{Mark ? <Mark size={12} aria-hidden="true" className={cn(data.status === "analyzing" && "animate-spin")} /> : null}<span>{t("status." + data.status)}</span>{data.ms ? <span className="num ml-auto text-muted">{t("council.ms", { n: f.int(data.ms) })}</span> : null}</div> : null}
    </div>
  );
});
const TYPES = { step: Step };

/** Every colour and moving line comes from an event of the running graph, there is no scripted animation. */
export default function CouncilGraph({ agent, onAgent }: { agent: AgentId; onAgent: (id: AgentId) => void }) {
  const { nodes: live, reports, conflicts, phase, final } = useCouncil();
  const { t } = useT();
  const lead = final?.ranking[0]?.proposal;
  const status = (id: NodeId): Status => {
    const s = live[id];
    if (!s || s.status === "idle") return "idle";
    if (id === "approval" && phase === "waiting") return "waiting";
    if (s.status === "running") return AGENTS[id] ? "analyzing" : "processing";
    if (s.status === "failed") return "failed";
    const mine = lastReports(reports).find((r) => r.agent === id);
    if (mine && conflicts.some((c) => (!lead || c.proposal === lead) && c.oppose.includes(mine.agent))) return "conflict";
    if (id === "disagreements" && conflicts.some((c) => c.severe)) return "conflict";
    return "completed";
  };
  const nodes = (Object.keys(PLACE) as (keyof typeof PLACE)[]).map((id): StepNode => ({ id, type: "step", position: { x: PLACE[id][0], y: PLACE[id][1] }, data: { id, status: status(id), ms: live[id]?.ms ?? 0, agent: AGENTS[id] }, selected: AGENTS[id] === agent, draggable: false, connectable: false, selectable: !!AGENTS[id], focusable: !!AGENTS[id], ariaRole: "group", ariaLabel: t(AGENTS[id] ? "agent." + AGENTS[id] : "node." + id) }));
  const edges = useMemo(() => LINKS.map(([a, b, out, into, back]): Edge => {
    const from = live[a], to = live[b], active = to?.status === "running" && from?.status === "done", passed = !!from && !!to && from.status === "done" && to.status !== "idle";
    const color = active ? "#49c6ff" : passed ? "#2f7f6a" : "#26344a";
    return { id: a + "-" + b, source: a, target: b, sourceHandle: out, targetHandle: into, type: "smoothstep", animated: active, style: { stroke: color, strokeWidth: active ? 2 : 1.3, strokeDasharray: back && !active ? "4 4" : undefined }, markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 } };
  }), [live]);
  return (
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={TYPES} fitView fitViewOptions={{ padding: "22px" }} minZoom={0.3} maxZoom={1.6} className="dark" nodesDraggable={false} nodesConnectable={false} zoomOnScroll={false} preventScrolling={false}
      onNodeClick={(_, n) => { const a = AGENTS[n.id as NodeId]; if (a) onAgent(a); }} aria-label={t("council.graph")}>
      <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#1c2738" /><Controls showInteractive={false} position="bottom-left" />
    </ReactFlow>
  );
}
