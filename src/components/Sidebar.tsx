import React from "react";
import {
  IdCard,
  Building2,
  PlusCircle,
  Car,
  CreditCard,
  Settings,
  FileText,
  Package,
  Fuel,
  Radio,
  Lock,
  Wrench,
  Camera,
  Archive,
  Route,
  BedDouble,
} from "lucide-react";
import { ModuleType } from "../types";

interface SidebarProps {
  currentModule: ModuleType;
  onSelectModule: (mod: ModuleType) => void;
  onOpenGeminiAI?: () => void;
  isResidualOpen?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentModule,
  onSelectModule,
  isResidualOpen = false,
}) => {
  const menuItems: { id: ModuleType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "colaboradores", label: "COLABORADORES", icon: IdCard },
    { id: "contratistas", label: "CONTRATISTA", icon: Building2 },
    { id: "extras", label: "EXTRAS", icon: PlusCircle },
    { id: "vird_card", label: "VIRD CARD", icon: CreditCard },
    { id: "radios", label: "RADIOS", icon: Radio },
    { id: "candados", label: "CANDADOS", icon: Lock },
    { id: "toyota", label: "TOYOTAS", icon: Car },
    { id: "planta_electrica", label: "PLANTA ELECTRICA", icon: Settings },
    { id: "gestion_materiales", label: "GESTION DE MATERIALES", icon: Package },
    { id: "gasolina", label: "GASOLINA", icon: Fuel },
    { id: "gasoil", label: "GASOIL", icon: Fuel },
    { id: "recorridos", label: "RECORRIDOS", icon: Route },
    { id: "habitaciones", label: "HABITACIONES", icon: BedDouble },
    { id: "master", label: "MASTER", icon: Wrench },
  ];

  return (
    <aside
      id="app-sidebar"
      className="w-full md:w-64 md:min-w-[16rem] bg-[#0c0d11] border-b md:border-b-0 md:border-r border-[#1a1c24] flex flex-col md:justify-between select-none md:min-h-screen py-5 shrink-0"
    >
      <div className="flex flex-col">
        {/* Navigation items starting directly from top */}
        <nav className="space-y-1.5 px-3 pt-1">
          {/* Universal QR Camera Scanner and Base de Datos Residual side by side above modules */}
          <div className="flex justify-center items-center gap-3 mb-2.5">
            <button
              id="sidebar-nav-scanner"
              type="button"
              onClick={() => onSelectModule("scanner")}
              className={`w-14 h-12 rounded-2xl flex items-center justify-center transition-all cursor-pointer shadow-xs border ${
                currentModule === "scanner"
                  ? "bg-[#222530] text-white border-white/40 ring-2 ring-white/20"
                  : "bg-[#16171d] hover:bg-[#20222a] text-white border-[#2b2d38]"
              }`}
              title="Escáner Universal QR"
              aria-label="Escáner Universal QR"
            >
              <Camera className="w-6 h-6 text-white stroke-[2.2]" />
            </button>

            <button
              id="sidebar-nav-residual"
              type="button"
              onClick={() => onSelectModule("residual")}
              className={`w-14 h-12 rounded-2xl flex items-center justify-center transition-all cursor-pointer shadow-xs border ${
                isResidualOpen || currentModule === "residual"
                  ? "bg-[#222530] text-white border-white/40 ring-2 ring-white/20"
                  : "bg-[#16171d] hover:bg-[#20222a] text-white border-[#2b2d38]"
              }`}
              title="Base de Datos - Residual"
              aria-label="Base de Datos - Residual"
            >
              <Archive className="w-6 h-6 text-white stroke-[2.2]" />
            </button>
          </div>

          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentModule === item.id;
            return (
              <button
                key={item.id}
                id={`sidebar-nav-${item.id}`}
                onClick={() => onSelectModule(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-xs md:text-[13px] font-bold tracking-wider transition-all text-left cursor-pointer ${
                  isActive
                    ? "bg-[#1e2028] text-white border border-[#2b2f3a] shadow-xs"
                    : "text-white hover:bg-[#15161c]"
                }`}
              >
                <Icon className={`w-4.5 h-4.5 shrink-0 ${isActive ? "text-white" : "text-white"}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};
