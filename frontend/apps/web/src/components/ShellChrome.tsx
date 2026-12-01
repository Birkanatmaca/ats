import { LogOut, MoreHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { NotificationBell } from "../role-dashboard/components/NotificationBell";
import { api } from "../lib/api";
import { ThemeToggle } from "./ThemeToggle";

export type SidebarNavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  group?: string;
  badge?: ReactNode;
  end?: boolean;
};

const RAIL_ITEM_HEIGHT = 58;
const COMPACT_BREAKPOINT = 768;

/** Şeride sığan öğe sayısını ölçer; dar ekranda (yatay çubuk) hepsi gösterilir. */
function useVisibleCount(navRef: React.RefObject<HTMLElement | null>, total: number) {
  const [count, setCount] = useState(total);
  useLayoutEffect(() => {
    function measure() {
      const nav = navRef.current;
      if (!nav || window.innerWidth <= COMPACT_BREAKPOINT) {
        setCount(total);
        return;
      }
      const fits = Math.floor(nav.clientHeight / RAIL_ITEM_HEIGHT);
      setCount(fits >= total ? total : Math.max(1, fits - 1));
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [navRef, total]);
  return count;
}

export function SidebarNav({
  ariaLabel,
  basePath,
  items
}: {
  ariaLabel: string;
  basePath: string;
  items: SidebarNavItem[];
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [panelBottom, setPanelBottom] = useState(12);
  const visibleCount = useVisibleCount(navRef, items.length);

  const isActive = (item: SidebarNavItem) => {
    const path = `${basePath}/${item.id}`;
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  // Aktif sayfa taşan öğeler arasındaysa şeritteki son yerle yer değiştirir (Teams davranışı).
  let visible = items.slice(0, visibleCount);
  let overflow = items.slice(visibleCount);
  const activeOverflowIndex = overflow.findIndex(isActive);
  if (activeOverflowIndex >= 0 && visible.length > 0) {
    const active = overflow[activeOverflowIndex];
    const displaced = visible[visible.length - 1];
    visible = [...visible.slice(0, -1), active];
    overflow = [displaced, ...overflow.filter((_, index) => index !== activeOverflowIndex)];
  }
  const overflowHasBadge = overflow.some((item) => Boolean(item.badge));

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const rect = moreRef.current?.getBoundingClientRect();
    if (rect) {
      setPanelBottom(Math.max(12, window.innerHeight - rect.bottom));
    }
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !moreRef.current?.contains(target)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        moreRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  let lastGroup = "";
  return (
    <>
      <nav className="admin-nav" aria-label={ariaLabel} ref={navRef}>
        {visible.map((tab) => (
          <NavLink
            key={tab.id}
            className={({ isActive: active }) => (active ? "nav-button active" : "nav-button")}
            end={tab.end}
            title={tab.label}
            to={`${basePath}/${tab.id}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge}
          </NavLink>
        ))}
        {overflow.length > 0 ? (
          <button
            type="button"
            ref={moreRef}
            className={`nav-button nav-more-button${open ? " active" : ""}`}
            aria-haspopup="menu"
            aria-expanded={open}
            title="Diğer sayfalar"
            onClick={() => setOpen((current) => !current)}
          >
            <MoreHorizontal size={18} aria-hidden />
            <span>Daha fazla</span>
            {overflowHasBadge ? <span className="nav-unread-badge nav-unread-badge--dot" aria-label="Okunmamış var" /> : null}
          </button>
        ) : null}
      </nav>
      {open ? (
        <div className="rail-flyout" role="menu" ref={panelRef} style={{ bottom: panelBottom }}>
          {overflow.map((tab) => {
            const showGroup = Boolean(tab.group && tab.group !== lastGroup);
            if (tab.group) {
              lastGroup = tab.group;
            }
            return (
              <div key={tab.id} className="rail-flyout__entry">
                {showGroup ? <p className="rail-flyout__group">{tab.group}</p> : null}
                <NavLink className="rail-flyout__item" role="menuitem" end={tab.end} to={`${basePath}/${tab.id}`}>
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge}
                </NavLink>
              </div>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

export function SidebarFooter({
  tenantName,
  tenantSubtitle,
  userName,
  userMeta,
  profilePath = "/dashboard/profile",
  showNotifications = true,
  notificationMode = "user",
  onUnreadNotificationsChange,
  onLogout
}: {
  tenantName: string;
  tenantSubtitle?: string;
  userName?: string;
  userMeta?: string;
  profilePath?: string;
  showNotifications?: boolean;
  notificationMode?: "user" | "guardian";
  onUnreadNotificationsChange?: (count: number) => void;
  onLogout: () => void;
}) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [accent, setAccent] = useState("#5b5fc7");
  const initial = (userName ?? tenantName).slice(0, 1).toLocaleUpperCase("tr-TR");
  const profileTitle = [userName, userMeta, tenantName, tenantSubtitle].filter(Boolean).join(" · ");

  useEffect(() => {
    if (!userName) {
      return;
    }
    void api
      .profile()
      .then((profile) => {
        setAvatarUrl(profile.avatarUrl || null);
        setAccent(profile.profileAccent || "#5b5fc7");
      })
      .catch(() => {
        setAvatarUrl(null);
      });
  }, [userName]);

  return (
    <div className="sidebar-footer">
      {userName && showNotifications ? (
        <NotificationBell
          mode={notificationMode}
          managePath={`${profilePath.replace(/\/profile$/, "")}/notifications`}
          onUnreadChange={onUnreadNotificationsChange}
        />
      ) : null}
      <ThemeToggle className="rail-action" />
      {userName ? (
        <NavLink className="sidebar-user-link" to={profilePath} aria-label={`Profil: ${profileTitle}`} title={profileTitle}>
          <div className="profile-avatar" style={{ background: avatarUrl ? "#fff" : accent }}>
            {avatarUrl ? <img src={avatarUrl} alt="" className="profile-avatar-image" /> : initial}
          </div>
        </NavLink>
      ) : null}
      <button type="button" className="rail-action sidebar-logout" onClick={onLogout} aria-label="Çıkış yap" title="Çıkış yap">
        <LogOut size={18} aria-hidden />
      </button>
    </div>
  );
}

export function AppSidebar({
  ariaLabel,
  basePath,
  items,
  tenantName,
  tenantSubtitle,
  userName,
  userMeta,
  profilePath,
  showNotifications,
  notificationMode,
  onUnreadNotificationsChange,
  extra,
  onLogout
}: {
  ariaLabel: string;
  basePath: string;
  items: SidebarNavItem[];
  tenantName: string;
  tenantSubtitle?: string;
  userName?: string;
  userMeta?: string;
  profilePath?: string;
  showNotifications?: boolean;
  notificationMode?: "user" | "guardian";
  onUnreadNotificationsChange?: (count: number) => void;
  extra?: ReactNode;
  onLogout: () => void;
}) {
  return (
    <aside className="admin-sidebar app-rail">
      <NavLink className="sidebar-brand" to={basePath} aria-label={`OGTA ana sayfa — ${tenantName}`} title={tenantName}>
        <img className="rail-logo" src="/ogta-mark-light.png" alt="OGTA" width={34} height={34} decoding="async" />
      </NavLink>
      {extra}
      <SidebarNav ariaLabel={ariaLabel} basePath={basePath} items={items} />
      <SidebarFooter
        notificationMode={notificationMode}
        onLogout={onLogout}
        onUnreadNotificationsChange={onUnreadNotificationsChange}
        profilePath={profilePath}
        showNotifications={showNotifications}
        tenantName={tenantName}
        tenantSubtitle={tenantSubtitle}
        userMeta={userMeta}
        userName={userName}
      />
    </aside>
  );
}
