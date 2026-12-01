import {
  ArrowRight,
  Building2,
  ChevronRight,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  X
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ThemeToggle } from "../components/ThemeToggle";
import type { Institution, UserAccount } from "../lib/api";
import { navTabs } from "./config/navTabs";
import { roleLabel } from "./utils/labels";
import "./AdminShell.css";

type Health = string | undefined;

type PaletteItem = { id: string; label: string; hint: string; to: string; icon: ReactNode; group: string };

/**
 * Platform yönetimi kabuğu: okul panellerinden bilinçli olarak farklıdır.
 * Solda gruplu koyu menü, üstte sayfa yolu, genel arama (⌘K), sistem durumu ve hızlı eylem.
 */
export function AdminShell({
  children,
  userName,
  userEmail,
  health,
  maintenance,
  institutions,
  users,
  onLogout
}: {
  children: ReactNode;
  userName: string;
  userEmail: string;
  health: Health;
  maintenance: boolean;
  institutions: Institution[];
  users: UserAccount[];
  onLogout: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const segments = location.pathname.replace(/^\/securityadmin\/?/, "").split("/").filter(Boolean);
  const activeTab = navTabs.find((tab) => tab.id === (segments[0] ?? "overview")) ?? navTabs[0];
  const detailInstitution = segments[0] === "institutions" && segments[1] ? institutions.find((item) => item.id === segments[1]) : undefined;

  const groups = useMemo(() => {
    const map = new Map<string, typeof navTabs>();
    for (const tab of navTabs) {
      map.set(tab.group, [...(map.get(tab.group) ?? []), tab]);
    }
    return [...map.entries()];
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setPaletteOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === "Escape") {
        setPaletteOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      setQuery("");
      setCursor(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [paletteOpen]);

  const results = useMemo<PaletteItem[]>(() => {
    const needle = query.trim().toLocaleLowerCase("tr-TR");
    const match = (text: string) => !needle || text.toLocaleLowerCase("tr-TR").includes(needle);
    const pages: PaletteItem[] = navTabs
      .filter((tab) => match(tab.label))
      .map((tab) => ({ id: `page-${tab.id}`, label: tab.label, hint: tab.group, to: `/securityadmin/${tab.id}`, icon: tab.icon, group: "Sayfalar" }));
    const schools: PaletteItem[] = institutions
      .filter((item) => match(item.name))
      .slice(0, needle ? 6 : 4)
      .map((item) => ({
        id: `inst-${item.id}`,
        label: item.name,
        hint: `${item.students} öğrenci · ${item.plan}`,
        to: `/securityadmin/institutions/${item.id}`,
        icon: <Building2 size={18} />,
        group: "Kurumlar"
      }));
    const people: PaletteItem[] = needle
      ? users
          .filter((item) => match(`${item.fullName} ${item.email}`))
          .slice(0, 6)
          .map((item) => ({
            id: `user-${item.id}`,
            label: item.fullName,
            hint: `${roleLabel(item.role)} · ${item.email}`,
            to: `/securityadmin/users`,
            icon: <UserRound size={18} />,
            group: "Kullanıcılar"
          }))
      : [];
    return [...pages, ...schools, ...people];
  }, [institutions, query, users]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  function go(item: PaletteItem | undefined) {
    if (!item) return;
    setPaletteOpen(false);
    navigate(item.to);
  }

  const statusTone = maintenance ? "warn" : health === "down" ? "down" : health === "degraded" ? "warn" : "ok";
  const statusText = maintenance ? "Bakım modu açık" : health === "down" ? "Sistem erişilemiyor" : health === "degraded" ? "Sistem yavaş" : "Sistem sağlıklı";
  const initials = userName
    .split(" ")
    .map((part) => part.slice(0, 1))
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase("tr-TR");

  let lastGroup = "";

  return (
    <div className={`sa-console admin-shell super-admin-app${menuOpen ? " is-menu-open" : ""}`}>
      <aside aria-label="Platform yönetimi menüsü" className="sa-side">
        <div className="sa-side__brand">
          <span className="sa-side__logo">
            <img alt="OGTA" height={28} src="/ogta-logo-light.png" width={92} />
          </span>
          <span className="sa-side__tag">
            <ShieldCheck aria-hidden size={13} /> Platform yönetimi
          </span>
        </div>

        <nav className="sa-side__nav">
          {groups.map(([group, tabs]) => (
            <div className="sa-side__group" key={group}>
              <p>{group}</p>
              {tabs.map((tab) => (
                <NavLink className={({ isActive }) => `sa-side__link${isActive ? " is-active" : ""}`} key={tab.id} to={`/securityadmin/${tab.id}`}>
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.id === "institutions" ? <em>{institutions.length}</em> : null}
                  {tab.id === "users" ? <em>{users.length}</em> : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sa-side__foot">
          <NavLink className="sa-side__user" to="/securityadmin/profile">
            <span className="sa-side__avatar">{initials || "A"}</span>
            <span>
              <strong>{userName}</strong>
              <small>{userEmail}</small>
            </span>
            <ChevronRight aria-hidden size={16} />
          </NavLink>
          <button className="sa-side__logout" onClick={onLogout} type="button">
            <LogOut aria-hidden size={16} /> Güvenli çıkış
          </button>
        </div>
      </aside>

      <button aria-label="Menüyü kapat" className="sa-scrim" onClick={() => setMenuOpen(false)} type="button" />

      <div className="sa-body">
        <header className="sa-top">
          <button aria-label="Menüyü aç" className="sa-top__burger" onClick={() => setMenuOpen(true)} type="button">
            <Menu size={20} />
          </button>

          <nav aria-label="Sayfa yolu" className="sa-crumbs">
            <span>Platform yönetimi</span>
            <ChevronRight aria-hidden size={14} />
            {detailInstitution ? (
              <>
                <NavLink to="/securityadmin/institutions">Kurumlar</NavLink>
                <ChevronRight aria-hidden size={14} />
                <strong>{detailInstitution.name}</strong>
              </>
            ) : (
              <strong>{activeTab.label}</strong>
            )}
          </nav>

          <button className="sa-top__search" onClick={() => setPaletteOpen(true)} type="button">
            <Search aria-hidden size={16} />
            <span>Kurum, kullanıcı veya sayfa ara</span>
            <kbd>⌘K</kbd>
          </button>

          <span className={`sa-status sa-status--${statusTone}`}>
            <i aria-hidden /> {statusText}
          </span>

          <button className="sa-top__action" onClick={() => navigate("/securityadmin/institutions?yeni=1")} type="button">
            <Plus aria-hidden size={16} /> Yeni kurum
          </button>

          <ThemeToggle className="theme-toggle sa-top__theme" />
        </header>

        <main className={`admin-workspace sa-content ${activeTab.id}-workspace`}>{children}</main>
      </div>

      {paletteOpen ? (
        <div className="sa-palette" onMouseDown={(event) => event.target === event.currentTarget && setPaletteOpen(false)} role="dialog" aria-label="Genel arama">
          <div className="sa-palette__box">
            <div className="sa-palette__input">
              <Search aria-hidden size={18} />
              <input
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setCursor((value) => Math.min(results.length - 1, value + 1));
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setCursor((value) => Math.max(0, value - 1));
                  } else if (event.key === "Enter") {
                    go(results[cursor]);
                  }
                }}
                placeholder="Kurum, kullanıcı veya sayfa ara…"
                ref={inputRef}
                value={query}
              />
              <button aria-label="Kapat" onClick={() => setPaletteOpen(false)} type="button">
                <X size={16} />
              </button>
            </div>
            <div className="sa-palette__list">
              {results.length === 0 ? <p className="sa-palette__empty">Eşleşen sonuç yok.</p> : null}
              {results.map((item, index) => {
                const heading = item.group !== lastGroup ? item.group : null;
                lastGroup = item.group;
                return (
                  <div key={item.id}>
                    {heading ? <p className="sa-palette__group">{heading}</p> : null}
                    <button
                      className={`sa-palette__item${index === cursor ? " is-active" : ""}`}
                      onClick={() => go(item)}
                      onMouseEnter={() => setCursor(index)}
                      type="button"
                    >
                      <span className="sa-palette__icon">{item.icon}</span>
                      <span>
                        <strong>{item.label}</strong>
                        <small>{item.hint}</small>
                      </span>
                      <ArrowRight aria-hidden size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="sa-palette__foot">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> gezin
              </span>
              <span>
                <kbd>↵</kbd> aç
              </span>
              <span>
                <kbd>esc</kbd> kapat
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
