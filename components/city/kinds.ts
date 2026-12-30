import { BriefcaseBusiness, Building, Building2, Construction, Cross, Drill, Droplets, Factory, Flame, Fuel, GraduationCap, Hamburger, Hospital, House, Landmark, Microchip, Mountain, Pickaxe, Recycle, School, Shield, ShoppingBag, Store, Sun, TrainFront, Trees, Warehouse, Wheat, Zap, type LucideIcon } from "lucide-react";
import type { Kind } from "@/sim/catalog";

export const KIND_ICON: Record<Kind, LucideIcon> = {
  house: House, apartments: Building, tower: Building2, office: BriefcaseBusiness, skyscraper: Building2, techpark: Microchip, factory: Factory, warehouse: Warehouse, mall: ShoppingBag,
  shops: Store, diner: Hamburger, fuel: Fuel, carwash: Droplets,
  school: School, university: GraduationCap, clinic: Cross, hospital: Hospital, police: Shield, fire: Flame, transit: TrainFront, park: Trees, solar: Sun, powerplant: Zap, recycling: Recycle, government: Landmark, oilwell: Drill, mine: Pickaxe, quarry: Mountain, farm: Wheat, road: Construction,
};
