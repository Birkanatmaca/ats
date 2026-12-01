import { Link } from "react-router-dom";
import { ArrowUpRight, LifeBuoy, LogIn, Mail } from "lucide-react";
import { ContactRequestForm } from "../components/ContactRequestForm";
import { PageHero } from "../components/PageHero";
import { PageSeo } from "../components/PageSeo";
import { Reveal } from "../components/home/HomeSections";
import { APP_URL, CONTACT_EMAIL } from "../lib/constants";
import "../styles/home.css";
import "../styles/simple.css";

export function ContactPage() {
  return (
    <>
      <PageSeo
        description="OGTA demo talebi ve kurumsal teklif için info@ogtasis.com üzerinden bizimle iletişime geçin."
        path="/iletisim"
        title="İletişim | OGTA"
      />
      <main className="lp-home sp">
        <PageHero
          eyebrow="İletişim"
          lead="Demo, teklif ya da aklınızdaki bir soru için yazın. Kurumunuzu ne kadar anlatırsanız o kadar isabetli dönüş yaparız."
          title={
            <>
              Okulunuzu <span className="lp-mark lp-mark--coral">birlikte kuralım.</span>
            </>
          }
        />

        <section className="sp-section">
          <div className="lp-container sp-contact">
            <Reveal className="sp-contact__side">
              <a className="sp-link lp-tone--violet" href={`mailto:${CONTACT_EMAIL}`}>
                <span className="sp-card__icon">
                  <Mail size={20} />
                </span>
                <span>
                  <strong>E-posta</strong>
                  <small>{CONTACT_EMAIL}</small>
                </span>
                <ArrowUpRight aria-hidden size={18} />
              </a>
              <Link className="sp-link lp-tone--mint" to="/destek">
                <span className="sp-card__icon">
                  <LifeBuoy size={20} />
                </span>
                <span>
                  <strong>Destek</strong>
                  <small>Giriş ve bildirim sorunları</small>
                </span>
                <ArrowUpRight aria-hidden size={18} />
              </Link>
              <a className="sp-link lp-tone--coral" href={APP_URL}>
                <span className="sp-card__icon">
                  <LogIn size={20} />
                </span>
                <span>
                  <strong>Panel girişi</strong>
                  <small>Hesabınız varsa buradan girin</small>
                </span>
                <ArrowUpRight aria-hidden size={18} />
              </a>
              <p className="sp-contact__note">
                Form, e-posta uygulamanızı hazır bir mesajla açar. Açılmazsa doğrudan {CONTACT_EMAIL} adresine yazabilirsiniz.
              </p>
            </Reveal>

            <Reveal className="sp-form" delay={0.1}>
              <h2>Talebinizi yazın</h2>
              <ContactRequestForm embedded />
            </Reveal>
          </div>
        </section>
      </main>
    </>
  );
}
