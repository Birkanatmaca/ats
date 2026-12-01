import { Link } from "react-router-dom";
import { ArrowRight, FileText, Layers3, MessagesSquare, MonitorPlay, Puzzle, ReceiptText } from "lucide-react";
import { PageHero } from "../components/PageHero";
import { PageSeo } from "../components/PageSeo";
import { Reveal } from "../components/home/HomeSections";
import "../styles/home.css";
import "../styles/simple.css";

const principles = [
  { tone: "violet", icon: Puzzle, title: "Modüler lisans", text: "Kurumunuz yalnızca ihtiyaç duyduğu modülleri devreye alır; kullanmadığınız şeye ödemezsiniz." },
  { tone: "coral", icon: Layers3, title: "Kuruma özel yapı", text: "Öğrenci sayısı, kullanıcı rolleri ve kapsamınıza göre lisans planını birlikte şekillendiririz." },
  { tone: "mint", icon: ReceiptText, title: "Şeffaf teklif", text: "İhtiyaç görüşmesinin ardından net, yazılı bir kurumsal teklif alırsınız; sürpriz kalem olmaz." }
] as const;

const steps = [
  { icon: MessagesSquare, title: "Kısa bir görüşme", text: "Kurumunuzu, öğrenci sayınızı ve hangi işleri kolaylaştırmak istediğinizi dinleriz." },
  { icon: MonitorPlay, title: "Canlı demo", text: "Öğrenci, öğretmen, veli ve yönetici ekranlarını kendi senaryonuzla gösteririz." },
  { icon: FileText, title: "Yazılı teklif", text: "Seçtiğiniz modüllere göre hazırlanan teklifi e-postayla iletiriz." }
] as const;

export function LicensingPage() {
  return (
    <>
      <PageSeo
        description="OGTA modüler lisanslama modeli ile kurumunuza uygun okul yönetim çözümü. Demo talebi, fiyat teklifi ve iletişim için info@ogtasis.com."
        path="/lisanslama"
        title="Lisanslama | OGTA"
      />
      <main className="lp-home sp">
        <PageHero
          eyebrow="Lisanslama"
          lead="OGTA'da her kurum aynı pakete zorlanmaz. Modülleri birlikte belirler, fiyatı kurumunuza göre teklif aşamasında netleştiririz."
          title={
            <>
              İhtiyacınız kadar, <span className="lp-mark">fazlası değil.</span>
            </>
          }
        >
          <Link className="lp-btn lp-btn--primary" to="/iletisim">
            Teklif isteyin <ArrowRight aria-hidden size={18} />
          </Link>
        </PageHero>

        <section className="sp-section">
          <div className="lp-container sp-cards">
            {principles.map((item, index) => (
              <Reveal className={`sp-card lp-tone--${item.tone}`} delay={index * 0.08} key={item.title}>
                <span className="sp-card__icon">
                  <item.icon size={22} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="sp-section sp-section--tint">
          <div className="lp-container">
            <Reveal className="lp-section-head">
              <p className="lp-eyebrow">Süreç</p>
              <h2>Üç adımda teklif.</h2>
            </Reveal>
            <ol className="sp-steps">
              {steps.map((step, index) => (
                <Reveal className="sp-step" delay={index * 0.1} key={step.title}>
                  <span className="sp-step__num">{index + 1}</span>
                  <step.icon aria-hidden size={22} />
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        <section className="sp-section">
          <div className="lp-container">
            <Reveal className="sp-callout">
              <div>
                <h2>Kurumunuza özel teklif alın.</h2>
                <p>Formu doldurun ya da doğrudan yazın; talebinize e-postayla dönelim.</p>
              </div>
              <Link className="lp-btn lp-btn--light" to="/iletisim">
                İletişime geçin <ArrowRight aria-hidden size={18} />
              </Link>
            </Reveal>
          </div>
        </section>
      </main>
    </>
  );
}
