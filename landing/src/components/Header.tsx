import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ArrowRight, ArrowUpRight, BookOpen, CreditCard, HelpCircle, Home, Info, LayoutGrid, Mail } from "lucide-react";
import { APP_URL } from "../lib/constants";
import "./Header.css";

/**
 * Üst menü — "ayrık ada".
 * Sayfanın en üstünde üç ayrı yüzen ada vardır (logo · bağlantılar · eylemler).
 * Kaydırınca tek bir kompakt adada birleşirler. Telefonda adanın kendisi menüye dönüşür.
 */
const LINKS = [
  { to: "/", label: "Anasayfa", hint: "OGTA'yı tanıyın", icon: Home },
  { to: "/cozumler", label: "Çözümler", hint: "Modüller ve kullanım alanları", icon: LayoutGrid },
  { to: "/hakkimizda", label: "Hakkımızda", hint: "Neden OGTA?", icon: Info },
  { to: "/lisanslama", label: "Lisanslama", hint: "Paketler ve teklif", icon: CreditCard },
  { to: "/blog", label: "Rehber", hint: "Okul yönetimi yazıları", icon: BookOpen },
  { to: "/sss", label: "SSS", hint: "Kısa cevaplar", icon: HelpCircle },
  { to: "/iletisim", label: "İletişim", hint: "Demo isteyin", icon: Mail }
] as const;

const SPRING = { type: "spring", stiffness: 380, damping: 34, mass: 0.8 } as const;

function useScrolled(px = 36) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const update = () => setOn(window.scrollY > px);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [px]);
  return on;
}

function Logo({ small }: { small?: boolean }) {
  return (
    <Link aria-label="OGTA ana sayfa" className="nv-logo" to="/">
      <motion.img alt="OGTA" height={small ? 24 : 30} layout src="/ogta-logo-light.png" style={{ height: small ? 24 : 30 }} />
    </Link>
  );
}

/** Üzerine gelinen bağlantıyı izleyen kayan mercek ve etkin sayfanın altındaki nokta. */
function NavLinks({ compact }: { compact: boolean }) {
  const { pathname } = useLocation();
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="nv-links" onMouseLeave={() => setHover(null)}>
      {LINKS.map((link) => {
        const active = pathname === link.to;
        return (
          <Link
            className={`nv-link${active ? " is-active" : ""}${compact ? " is-compact" : ""}`}
            key={link.to}
            onMouseEnter={() => setHover(link.to)}
            to={link.to}
          >
            {hover === link.to ? <motion.span className="nv-link__lens" layoutId="nv-lens" transition={SPRING} /> : null}
            <span className="nv-link__label">{link.label}</span>
            {active ? <motion.span className="nv-link__dot" layoutId="nv-dot" transition={SPRING} /> : null}
          </Link>
        );
      })}
    </div>
  );
}

export function Header() {
  const scrolled = useScrolled();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const mobileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!mobileRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      {/* Masaüstü */}
      <header className="nv nv--desktop" id="top">
        <LayoutGroup>
          <motion.nav
            aria-label="Ana menü"
            className={`nv-bar${scrolled ? " is-merged nv-glass" : ""}`}
            layout
            transition={SPRING}
          >
            <motion.div className={`nv-island nv-island--brand${scrolled ? "" : " nv-glass"}`} layout transition={SPRING}>
              <Logo small={scrolled} />
              {!scrolled ? (
                <span className="nv-chip">
                  <i aria-hidden /> Okullar için
                </span>
              ) : null}
            </motion.div>

            {scrolled ? <motion.span aria-hidden className="nv-divider" layout /> : null}

            <motion.div className={`nv-island nv-island--links${scrolled ? "" : " nv-glass"}`} layout transition={SPRING}>
              <NavLinks compact={scrolled} />
            </motion.div>

            <motion.div className={`nv-island nv-island--actions${scrolled ? "" : " nv-glass"}`} layout transition={SPRING}>
              {!scrolled ? (
                <a className="nv-signin" href={APP_URL}>
                  Panel girişi
                </a>
              ) : null}
              <Link className="nv-cta" to="/iletisim">
                {scrolled ? "Demo" : "Demo isteyin"}
                <span aria-hidden className="nv-cta__arrow">
                  <ArrowRight size={14} />
                </span>
              </Link>
            </motion.div>

            <AnimatePresence>
              {scrolled ? (
                <motion.span
                  animate={{ opacity: 0.9, scaleX: 1 }}
                  aria-hidden
                  className="nv-hairline"
                  exit={{ opacity: 0 }}
                  initial={{ opacity: 0, scaleX: 0.3 }}
                  transition={{ duration: 0.45 }}
                />
              ) : null}
            </AnimatePresence>
          </motion.nav>
        </LayoutGroup>
      </header>

      {/* Telefon: ada büyüyerek menüye dönüşür */}
      <header className="nv nv--mobile">
        <AnimatePresence>
          {open ? (
            <motion.div animate={{ opacity: 1 }} className="nv-scrim" exit={{ opacity: 0 }} initial={{ opacity: 0 }} />
          ) : null}
        </AnimatePresence>
        <motion.div
          className="nv-mobile nv-glass"
          layout
          ref={mobileRef}
          style={{ borderRadius: open ? 28 : 999 }}
          transition={SPRING}
        >
          <motion.div className="nv-mobile__bar" layout="position">
            <Logo />
            <button
              aria-expanded={open}
              aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
              className="nv-burger"
              onClick={() => setOpen((value) => !value)}
              type="button"
            >
              <span>
                <motion.i animate={open ? { rotate: 45, top: 5 } : { rotate: 0, top: 0 }} transition={SPRING} />
                <motion.i animate={open ? { rotate: -45, top: 5, width: 16 } : { rotate: 0, top: 10, width: 10 }} transition={SPRING} />
              </span>
            </button>
          </motion.div>

          <AnimatePresence initial={false}>
            {open ? (
              <motion.div
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                initial={{ opacity: 0, height: 0 }}
                key="menu"
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="nv-menu">
                  <div className="nv-menu__grid">
                    {LINKS.map((link, index) => (
                      <motion.div
                        animate={{ opacity: 1, y: 0 }}
                        initial={{ opacity: 0, y: 8 }}
                        key={link.to}
                        transition={{ delay: 0.04 * index + 0.08 }}
                      >
                        <Link className={`nv-tile${pathname === link.to ? " is-active" : ""}`} to={link.to}>
                          <span className="nv-tile__top">
                            <span className="nv-tile__icon">
                              <link.icon size={15} />
                            </span>
                            <ArrowUpRight aria-hidden size={14} />
                          </span>
                          <span>
                            <strong>{link.label}</strong>
                            <small>{link.hint}</small>
                          </span>
                        </Link>
                      </motion.div>
                    ))}
                  </div>
                  <div className="nv-menu__actions">
                    <a className="nv-menu__ghost" href={APP_URL}>
                      Panel girişi
                    </a>
                    <Link className="nv-menu__primary" to="/iletisim">
                      Demo isteyin <ArrowRight aria-hidden size={15} />
                    </Link>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
      </header>
    </>
  );
}
