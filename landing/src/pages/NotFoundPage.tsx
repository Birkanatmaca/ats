import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpenCheck, HelpCircle, Home, Mail } from "lucide-react";
import "../styles/pages.css";

const shortcuts = [
  { to: "/", label: "Anasayfa", hint: "OGTA'yı tanıyın", icon: Home },
  { to: "/cozumler", label: "Çözümler", hint: "Modüllere göz atın", icon: BookOpenCheck },
  { to: "/sss", label: "SSS", hint: "Kısa cevaplar", icon: HelpCircle },
  { to: "/iletisim", label: "İletişim", hint: "Bize yazın", icon: Mail }
] as const;

/** 404 — sayfa bulunamadı. Arama motorları dizine eklemesin diye noindex işaretlenir. */
export function NotFoundPage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Sayfa bulunamadı | OGTA";
    let robots = document.head.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const previousRobots = robots?.content;
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }
    robots.content = "noindex, follow";
    return () => {
      document.title = previousTitle;
      if (robots && previousRobots) robots.content = previousRobots;
    };
  }, []);

  return (
    <main className="nf">
      <div className="nf__inner">
        <div aria-hidden className="nf__code">
          <span>4</span>
          <span className="nf__zero">
            <i />
          </span>
          <span>4</span>
        </div>
        <p className="nf__eyebrow">Sayfa bulunamadı</p>
        <h1>Bu sayfa yoklamada yok.</h1>
        <p className="nf__lead">
          Aradığınız sayfa taşınmış, silinmiş ya da adres yanlış yazılmış olabilir. Aşağıdan devam edebilirsiniz.
        </p>
        <Link className="nf__home" to="/">
          Anasayfaya dön <ArrowRight aria-hidden size={18} />
        </Link>
        <div className="nf__grid">
          {shortcuts.map((item) => (
            <Link className="nf__tile" key={item.to} to={item.to}>
              <span className="nf__icon">
                <item.icon size={18} />
              </span>
              <span>
                <strong>{item.label}</strong>
                <small>{item.hint}</small>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
