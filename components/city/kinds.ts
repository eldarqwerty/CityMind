import { BriefcaseBusiness, Building, Building2, Construction, Cross, Factory, Flame, GraduationCap, Hospital, House, Landmark, Microchip, Recycle, School, Shield, ShoppingBag, Sun, TrainFront, Trees, Warehouse, Zap, type LucideIcon } from "lucide-react";
import type { Kind } from "@/sim/catalog";

export const KIND_ICON: Record<Kind, LucideIcon> = {
  house: House, apartments: Building, tower: Building2, office: BriefcaseBusiness, skyscraper: Building2, techpark: Microchip, factory: Factory, warehouse: Warehouse, mall: ShoppingBag,
  school: School, university: GraduationCap, clinic: Cross, hospital: Hospital, police: Shield, fire: Flame, transit: TrainFront, park: Trees, solar: Sun, powerplant: Zap, recycling: Recycle, government: Landmark, road: Construction,
};
