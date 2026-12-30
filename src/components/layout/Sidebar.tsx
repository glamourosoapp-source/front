"use client";

import { config } from "@/config";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Bot,
  Boxes,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  IdCard,
  ListChecks,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquareText,
  PackageCheck,
  PhoneCall,
  RotateCcw,
  Settings,
  Sparkles,
  type LucideIcon,
  UserCog,
  Users,
  Store,
  Droplets,
  Warehouse,
  Receipt,
  Truck,
  Factory,
  Handshake,
  ReceiptText,
  Navigation,
  Route,
  FileSpreadsheet,
  Tags,
  MapPinned,
  Trophy,
} from "lucide-react";
import type { PermissionModule } from "@glamouroso/shared";
import { useAuthStore } from "@/stores/auth.store";
import { usePermissions } from "@/lib/permissions";

type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  module?: PermissionModule;
  /** Visible si el usuario puede ver al menos uno de estos modulos. */
  anyModule?: PermissionModule[];
};

type NavGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  links: NavLink[];
};

type NavSection = {
  id: string;
  label: string;
  links?: NavLink[];
  groups?: NavGroup[];
};

const sections: NavSection[] = [
  {
    id: "operacion",
    label: "Operación",
    links: [
      { href: "/dashboard", label: "Overview", icon: BarChart3, module: "dashboard" },
      { href: "/dashboard/desempeno", label: "Desempeño del equipo", icon: Trophy, module: "dashboard" },
      { href: "/dashboard/orders", label: "Pedidos", icon: PackageCheck, module: "orders" },
      // El doble check de lo que salió a repartir: pago y fecha real de entrega.
      { href: "/dashboard/folios", label: "Folios", icon: ListChecks, module: "orderFolios" },
      { href: "/dashboard/customers", label: "Clientes", icon: Users, module: "customers" },
      { href: "/dashboard/seguimiento", label: "Seguimiento", icon: PhoneCall, module: "customerFollowup" },
      { href: "/dashboard/products", label: "Catálogo", icon: Boxes, module: "products" },
    ],
  },
  {
    id: "rutas",
    label: "Rutas",
    links: [
      { href: "/dashboard/rutas/en-vivo", label: "En vivo", icon: Navigation, module: "routes" },
      { href: "/dashboard/rutas/planes", label: "Planes de ruta", icon: Route, module: "routes" },
      { href: "/dashboard/rutas/pedidos", label: "Pedidos del día", icon: CalendarDays, module: "routes" },
      { href: "/dashboard/rutas/por-ubicar", label: "Por ubicar", icon: MapPin, module: "routes" },
      { href: "/dashboard/rutas/flota", label: "Flota", icon: Truck, module: "routes" },
      { href: "/dashboard/rutas/tripulacion", label: "Tripulación", icon: IdCard, module: "routes" },
      { href: "/dashboard/rutas/bodega", label: "Bodega y horarios", icon: Warehouse, module: "routes" },
    ],
  },
  {
    id: "punto-de-venta",
    label: "Punto de venta",
    links: [
      { href: "/dashboard/pos/sucursales", label: "Sucursales", icon: Store, module: "posBranches" },
      { href: "/dashboard/pos/clientes", label: "Clientes de sucursal", icon: Users, module: "customers" },
      { href: "/dashboard/pos/surtido", label: "Faltantes y surtido", icon: Truck, module: "posRestock" },
      { href: "/dashboard/pos/inventario", label: "Inventario", icon: Warehouse, module: "posInventory" },
      { href: "/dashboard/pos/conteos", label: "Conteos", icon: ClipboardCheck, module: "posCounts" },
      { href: "/dashboard/pos/cortes", label: "Cortes y reportes", icon: Receipt, module: "posReports" },
    ],
  },
  {
    id: "fabrica",
    label: "Fábrica",
    links: [
      { href: "/dashboard/fabrica", label: "Pedidos de surtido", icon: Factory, module: "posRestock" },
      { href: "/dashboard/fabrica/produccion", label: "Producción y compras", icon: ClipboardList, module: "posRestock" },
    ],
  },
  {
    id: "franquicias",
    label: "Franquicias",
    links: [
      { href: "/dashboard/franquicias", label: "Franquicias", icon: Handshake, module: "posBranches" },
      { href: "/dashboard/franquicias/pedidos", label: "Pedidos a fábrica", icon: Truck, module: "posRestock" },
    ],
  },
  {
    id: "crecimiento",
    label: "Crecimiento",
    links: [
      { href: "/dashboard/crecimiento", label: "Mapa de oportunidad", icon: MapPinned, module: "expansion" },
    ],
  },
  // Abajo y cerradas (como Sistema): lo que no es la operación diaria del punto de venta.
  {
    id: "whatsapp-ia",
    label: "WhatsApp IA",
    links: [
      { href: "/dashboard/conversations", label: "Conversaciones", icon: MessageCircle, module: "conversations" },
      {
        href: "/dashboard/prospeccion",
        label: "Prospección",
        icon: Sparkles,
        anyModule: ["prospects", "outreach"],
      },
      {
        href: "/dashboard/reactivacion",
        label: "Reactivación",
        icon: RotateCcw,
        module: "reactivation",
      },
    ],
    groups: [
      {
        id: "agente-ia",
        label: "Agente IA",
        icon: Bot,
        links: [
          { href: "/dashboard/agent", label: "Métricas IA", icon: BarChart3, module: "agent" },
          { href: "/dashboard/faqs", label: "FAQs IA", icon: Bot, module: "faqs" },
          {
            href: "/dashboard/plantillas",
            label: "Plantillas WhatsApp",
            icon: MessageSquareText,
            anyModule: ["outreach", "reactivation"],
          },
        ],
      },
    ],
  },
  {
    // Lo que se ajusta de vez en cuando, separado de la operación diaria.
    id: "pos-configuracion",
    label: "Configuración del POS",
    links: [
      { href: "/dashboard/pos/formato", label: "Formato de pedido", icon: FileSpreadsheet, module: "posRestock" },
      { href: "/dashboard/pos/lineas", label: "Líneas de líquidos", icon: Droplets, module: "posInventory" },
      { href: "/dashboard/pos/precios", label: "Precios por ciudad", icon: Tags, module: "products" },
      { href: "/dashboard/pos/ticket", label: "Ticket de venta", icon: ReceiptText, module: "settings" },
    ],
  },
  {
    id: "sistema",
    label: "Sistema",
    links: [
      { href: "/dashboard/notifications", label: "Notificaciones", icon: Bell, module: "notifications" },
      { href: "/dashboard/users", label: "Usuarios", icon: UserCog, module: "users" },
      { href: "/dashboard/settings", label: "Configuración", icon: Settings, module: "settings" },
    ],
  },
];

function isLinkActive(pathname: string, href: string) {
  if (href === "#") return false;
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * De todos los links que calzan con la ruta se ilumina solo el más específico:
 * en /dashboard/franquicias/pedidos calza también /dashboard/franquicias, y
 * sin esto se pintaban los dos.
 */
function findActiveHref(pathname: string, links: NavLink[]): string | null {
  let best: string | null = null;
  for (const link of links) {
    if (!isLinkActive(pathname, link.href)) continue;
    if (!best || link.href.length > best.length) best = link.href;
  }
  return best;
}

function sectionHasActive(pathname: string, section: NavSection) {
  const links = [
    ...(section.links ?? []),
    ...(section.groups?.flatMap((group) => group.links) ?? []),
  ];
  return links.some((link) => isLinkActive(pathname, link.href));
}

function groupHasActive(pathname: string, group: NavGroup) {
  return group.links.some((link) => isLinkActive(pathname, link.href));
}

/** Secciones que arrancan cerradas y se abren con un clic (o solas, si la pantalla actual vive ahí). */
const DEFAULT_COLLAPSED_SECTIONS = new Set(["rutas", "whatsapp-ia", "pos-configuracion", "sistema"]);

function getDefaultOpenSections(pathname: string) {
  const open: Record<string, boolean> = {};
  for (const section of sections) {
    open[section.id] = DEFAULT_COLLAPSED_SECTIONS.has(section.id)
      ? sectionHasActive(pathname, section)
      : true;
  }
  return open;
}

function getDefaultOpenGroups(pathname: string) {
  const open: Record<string, boolean> = {};
  for (const section of sections) {
    for (const group of section.groups ?? []) {
      open[group.id] = groupHasActive(pathname, group);
    }
  }
  return open;
}

function getAllNavLinks(sectionList: NavSection[]) {
  const links: NavLink[] = [];
  for (const section of sectionList) {
    links.push(...(section.links ?? []));
    for (const group of section.groups ?? []) {
      links.push(...group.links);
    }
  }
  return links;
}

type CanFn = (module: PermissionModule) => boolean;

/** Un link es visible si no está atado a un módulo (ej. Soporte) o el usuario puede verlo. */
function isLinkVisible(link: NavLink, can: CanFn): boolean {
  if (link.module === "routes" && !config.routesModuleEnabled) return false;
  if (link.anyModule) return link.anyModule.some((module) => can(module));
  return !link.module || can(link.module);
}

function filterSectionsByPermissions(can: CanFn): NavSection[] {
  return sections
    // Fábrica y Franquicias van detrás de bandera: apagadas, su sección no se pinta.
    .filter((section) => section.id !== "fabrica" || config.factoryModuleEnabled)
    .filter((section) => section.id !== "franquicias" || config.franchiseModuleEnabled)
    .map((section) => ({
      ...section,
      links: section.links?.filter((link) => isLinkVisible(link, can)),
      groups: section.groups
        ?.map((group) => ({ ...group, links: group.links.filter((link) => isLinkVisible(link, can)) }))
        .filter((group) => group.links.length > 0),
    }))
    .filter((section) => (section.links?.length ?? 0) > 0 || (section.groups?.length ?? 0) > 0);
}

const CONVERSATIONS_PATH = "/dashboard/conversations";

function isConversationsRoute(pathname: string) {
  return pathname === CONVERSATIONS_PATH || pathname.startsWith(`${CONVERSATIONS_PATH}/`);
}

function readCollapsedPreference() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("sidebar-collapsed") === "true";
}

type SidebarProps = {
  /** Drawer móvil (<=900px): abierto/cerrado. En desktop no tiene efecto. */
  mobileOpen?: boolean;
  onNavigate?: () => void;
};

export function Sidebar({ mobileOpen = false, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const { can } = usePermissions();
  // Los permisos salen de la sesión en localStorage: en el servidor no hay
  // sesión y el menú salía con otras secciones que en el navegador (React
  // tiraba "Hydration failed" en cada carga). El primer render pinta el menú
  // vacío en los dos lados y se llena al montar.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const visibleSections = mounted ? filterSectionsByPermissions(can) : [];
  const allNavLinks = getAllNavLinks(visibleSections);
  const activeHref = findActiveHref(pathname, allNavLinks);
  // Inbox a 3 columnas: colapsar al entrar da mas ancho util.
  const [isCollapsed, setIsCollapsed] = useState(() => isConversationsRoute(pathname));
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    getDefaultOpenSections(pathname),
  );
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    getDefaultOpenGroups(pathname),
  );

  useEffect(() => {
    if (isConversationsRoute(pathname)) {
      setIsCollapsed(true);
      return;
    }
    setIsCollapsed(readCollapsedPreference());
  }, [pathname]);

  useEffect(() => {
    setOpenSections((prev) => {
      const next = { ...prev };
      for (const section of sections) {
        if (DEFAULT_COLLAPSED_SECTIONS.has(section.id) && sectionHasActive(pathname, section)) {
          next[section.id] = true;
        }
      }
      return next;
    });
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const section of sections) {
        for (const group of section.groups ?? []) {
          if (groupHasActive(pathname, group)) {
            next[group.id] = true;
          }
        }
      }
      return next;
    });
  }, [pathname]);

  const handleToggle = () => {
    const nextState = !isCollapsed;
    setIsCollapsed(nextState);
    // En conversaciones el colapso es automatico al entrar; solo persistimos
    // la preferencia del usuario fuera de esa pantalla (o si la fuerza aqui).
    localStorage.setItem("sidebar-collapsed", String(nextState));
  };

  const toggleSection = (sectionId: string) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const renderNavLink = (item: NavLink, nested = false) => {
    const Icon = item.icon;
    const active = item.href === activeHref;

    return (
      <Link
        className={active ? "nav-item active" : "nav-item"}
        data-nested={nested ? "true" : undefined}
        href={item.href}
        key={item.href}
        title={isCollapsed ? item.label : undefined}
        onClick={onNavigate}
      >
        <Icon size={18} style={{ minWidth: "18px" }} />
        <span className="nav-label">{item.label}</span>
      </Link>
    );
  };

  const sidebarClass = [
    "sidebar",
    isCollapsed ? "collapsed" : "",
    mobileOpen ? "mobile-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <aside className={sidebarClass}>
      <button
        className="collapse-toggle"
        onClick={handleToggle}
        aria-label={isCollapsed ? "Expandir menú" : "Colapsar menú"}
      >
        {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      <Link className="brand" href="/dashboard" title="Glamouroso CRM" onClick={onNavigate}>
        <img
          className="brand-logo brand-logo-full"
          src="/branding/glamouroso-logo-azul-sobre-blanco.svg"
          alt="Glamouroso"
        />
        <img
          className="brand-logo brand-logo-mark"
          src="/branding/glamouroso-logo-g-azul.svg"
          alt="Glamouroso"
        />
        <span className="brand-kicker">CRM WhatsApp</span>
      </Link>

      <nav className="nav-scroll" aria-label="Navegación principal">
        {isCollapsed ? (
          <div className="nav-list">
            {allNavLinks.map((item) => renderNavLink(item))}
          </div>
        ) : (
          visibleSections.map((section) => {
            const collapsible = DEFAULT_COLLAPSED_SECTIONS.has(section.id);
            const isOpen = collapsible ? (openSections[section.id] ?? false) : true;

            return (
              <div className="nav-block" key={section.id}>
                {collapsible ? (
                  <button
                    type="button"
                    className="nav-section-toggle"
                    onClick={() => toggleSection(section.id)}
                    aria-expanded={isOpen}
                  >
                    <span className="nav-section">{section.label}</span>
                    <ChevronDown
                      size={12}
                      className={isOpen ? "nav-section-chevron open" : "nav-section-chevron"}
                    />
                  </button>
                ) : (
                  <span className="nav-section">{section.label}</span>
                )}

                {isOpen ? (
                  <div className="nav-list">
                    {section.links?.map((item) => renderNavLink(item))}
                    {section.groups?.map((group) => {
                      const GroupIcon = group.icon;
                      const groupOpen = openGroups[group.id] ?? false;
                      const groupActive = groupHasActive(pathname, group);

                      return (
                        <div className="nav-group" key={group.id}>
                          <button
                            type="button"
                            className={groupActive ? "nav-group-toggle active" : "nav-group-toggle"}
                            onClick={() => toggleGroup(group.id)}
                            aria-expanded={groupOpen}
                          >
                            <GroupIcon size={18} style={{ minWidth: "18px" }} />
                            <span className="nav-label">{group.label}</span>
                            <ChevronDown
                              size={14}
                              className={groupOpen ? "nav-group-chevron open" : "nav-group-chevron"}
                            />
                          </button>
                          {groupOpen ? (
                            <div className="nav-sublist">
                              {group.links.map((item) => renderNavLink(item, true))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </nav>

      <div className="sidebar-footer">
        <figure className="sidebar-family" aria-hidden="true">
          <img
            src="/branding/familia-glamouroso.svg"
            alt=""
            width={232}
            height={178}
          />
        </figure>

        <button
          className="logout"
          onClick={() => {
            logout();
            router.push("/login");
          }}
          title="Cerrar sesión"
        >
          <LogOut size={16} style={{ minWidth: "16px" }} />
          <span className="nav-label">Cerrar sesión</span>
        </button>
      </div>
    </aside>
  );
}
