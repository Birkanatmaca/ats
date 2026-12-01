import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Check,
  Eye,
  HeartHandshake,
  Layers3,
  ShieldCheck,
  X
} from "lucide-react";
import { PageSeo } from "../components/PageSeo";
import { HomeCta, Reveal } from "../components/home/HomeSections";
import { trustTags } from "../lib/constants";
import "../styles/home.css";
import "../styles/about.css";

const before = ["Yoklama defteri", "Excel not listesi", "WhatsApp grupları", "Kâğıt duyurular", "Telefonla veli arama"];
const after = ["Tek dokunuşla yoklama", "Ödev ve notlar tek yerde", "Anlık veli bildirimi", "Herkese kendi ekranı", "Kurum geneli görünürlük"];

const principles = [
  {
    tone: "violet",
    icon: Layers3,
    title: "Sade olsun",
    text: "Bir öğretmenin yoklama alması, bir velinin not görmesi birkaç dokunuştan fazla sürmemeli. Ekranları buna göre tasarlıyoruz."
  },
  {
    tone: "coral",
    icon: Eye,
    title: "Herkes kendi işini görsün",
    text: "Öğrenci, veli, öğretmen ve yönetici aynı okula farklı yerden bakar. Her role yalnızca ihtiyacı olan ekranı veriyoruz."
  },
  {
    tone: "mint",
    icon: HeartHandshake,
    title: "Kimse arada kaybolmasın",
    text: "Ödev verildiğinde öğrenci, değerlendirildiğinde veli haberdar olur. Okul ile aile arasındaki bilgi kendiliğinden akar."
  },
  {
    tone: "amber",
    icon: ShieldCheck,
    title: "Veri okulun olsun",
    text: "Her kurumun verisi diğerlerinden ayrı tutulur. Öğrenci verisini reklam için kullanmaz, kimseyle satmaz, paylaşmayız."
  }
] as const;

export function AboutPage() {
  const reduced = useReducedMotion();

  return (
    <>
      <PageSeo
        description="OGTA, özel okul ve kolejler için bulut tabanlı okul yönetim platformudur. Eğitim kurumlarının operasyon yükünü azaltmak ve günlük süreçleri tek merkezden yönetmek için tasarlandı."
        path="/hakkimizda"
        title="Hakkımızda | OGTA"
      />
      <main className="lp-home ab">
        {/* Giriş paneli */}
        <section className="ab-hero">
          <div className="ab-hero__panel">
            <span aria-hidden className="lp-blob lp-blob--violet" />
            <span aria-hidden className="lp-blob lp-blob--coral" />
          </div>
          <div className="lp-container ab-hero__inner">
            <motion.p animate={{ opacity: 1, y: 0 }} className="lp-eyebrow" initial={{ opacity: 0, y: 16 }} transition={{ duration: 0.5 }}>
              Hakkımızda
            </motion.p>
            <motion.h1 animate={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 24 }} transition={{ duration: 0.6, delay: 0.08 }}>
              Okul eğitime baksın, <span className="lp-mark">gerisini biz toplayalım.</span>
            </motion.h1>
            <motion.p
              animate={{ opacity: 1, y: 0 }}
              className="ab-hero__lead"
              initial={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.6, delay: 0.16 }}
            >
              OGTA; yoklamadan ödeve, nottan veli bilgilendirmeye okulun günlük işlerini tek platformda toplayan bulut tabanlı
              bir okul yönetim yazılımıdır.
            </motion.p>
          </div>
        </section>

        {/* Hikâye: önce / sonra */}
        <section className="ab-story">
          <div className="lp-container ab-story__grid">
            <Reveal className="ab-story__copy">
              <p className="lp-eyebrow">Neden yaptık?</p>
              <h2>Okulun işi çok, araçları dağınıktı.</h2>
              <p>
                Bir okulda gün; yoklama defteri, Excel listeleri, mesaj grupları ve kâğıt duyurular arasında geçer. Bilgi bir
                yerde durur, ona ihtiyacı olan başka yerdedir. Öğretmen evrakla uğraşır, veli haberi geç alır, yönetim
                resmin bütününü göremez.
              </p>
              <p>
                OGTA'yı bu dağınıklığı toplamak için yaptık. Aynı bilgi bir kez girilir; öğrenci, veli, öğretmen ve yönetim
                onu kendi ekranında, kendi ihtiyacına göre görür.
              </p>
            </Reveal>

            <div className="ab-compare">
              <Reveal className="ab-compare__card ab-compare__card--before">
                <strong>OGTA'dan önce</strong>
                <ul>
                  {before.map((item, index) => (
                    <motion.li
                      initial={reduced ? false : { opacity: 0, x: -16 }}
                      key={item}
                      transition={{ delay: 0.15 + index * 0.08 }}
                      viewport={{ once: true }}
                      whileInView={{ opacity: 1, x: 0 }}
                    >
                      <X aria-hidden size={16} /> {item}
                    </motion.li>
                  ))}
                </ul>
              </Reveal>
              <Reveal className="ab-compare__card ab-compare__card--after" delay={0.12}>
                <strong>OGTA ile</strong>
                <ul>
                  {after.map((item, index) => (
                    <motion.li
                      initial={reduced ? false : { opacity: 0, x: 16 }}
                      key={item}
                      transition={{ delay: 0.3 + index * 0.08 }}
                      viewport={{ once: true }}
                      whileInView={{ opacity: 1, x: 0 }}
                    >
                      <Check aria-hidden size={16} /> {item}
                    </motion.li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        {/* İlkeler */}
        <section className="ab-principles">
          <div className="lp-container">
            <Reveal className="lp-section-head">
              <p className="lp-eyebrow">Nasıl çalışıyoruz?</p>
              <h2>
                Her kararda baktığımız <span className="lp-mark lp-mark--mint">dört şey.</span>
              </h2>
            </Reveal>
            <div className="ab-principles__grid">
              {principles.map((item, index) => (
                <motion.article
                  className={`ab-principle lp-tone--${item.tone}`}
                  initial={reduced ? false : { opacity: 0, y: 40 }}
                  key={item.title}
                  transition={{ duration: 0.55, delay: (index % 2) * 0.1, ease: [0.22, 1, 0.36, 1] }}
                  viewport={{ once: true, margin: "-60px" }}
                  whileInView={{ opacity: 1, y: 0 }}
                >
                  <span className="ab-principle__num">{index + 1}</span>
                  <span className="ab-principle__icon">
                    <item.icon size={22} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* Kimler için */}
        <section className="ab-who">
          <div className="lp-container ab-who__panel">
            <Reveal className="ab-who__copy">
              <p className="lp-eyebrow">Kimler için?</p>
              <h2>Öğrencisi olan her kurum.</h2>
              <p>
                OGTA kurumun büyüklüğüne göre şekillenir; küçük bir etüt merkezinde de, çok şubeli bir kolejde de aynı
                sadelikle çalışır.
              </p>
              <Link className="lp-btn lp-btn--primary" to="/iletisim">
                Kurumunuzu anlatın <ArrowRight aria-hidden size={18} />
              </Link>
            </Reveal>
            <div className="ab-who__tags">
              {trustTags.map((tag, index) => (
                <motion.span
                  initial={reduced ? false : { opacity: 0, scale: 0.8 }}
                  key={tag}
                  transition={{ delay: 0.1 + index * 0.08, type: "spring", stiffness: 280, damping: 20 }}
                  viewport={{ once: true }}
                  whileInView={{ opacity: 1, scale: 1 }}
                >
                  <i aria-hidden /> {tag}
                </motion.span>
              ))}
            </div>
          </div>
        </section>

        <HomeCta />
      </main>
    </>
  );
}
