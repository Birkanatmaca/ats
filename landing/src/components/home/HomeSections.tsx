import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue
} from "motion/react";
import {
  ArrowRight,
  Bell,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  MessageCircleHeart,
  ShieldCheck,
  Star,
  Users
} from "lucide-react";
import { APP_URL, ogtaChecks, trustTags } from "../../lib/constants";

/** Görünür olunca aşağıdan yumuşakça gelen blok. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 36 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      viewport={{ once: true, margin: "-80px" }}
      whileInView={{ opacity: 1, y: 0 }}
    >
      {children}
    </motion.div>
  );
}

/** Kaydırma ilerlemesine bağlı dikey kayma (paralaks). Hareket azaltma açıksa sabit kalır. */
function useParallax(progress: MotionValue<number>, distance: number) {
  const reduced = useReducedMotion();
  return useTransform(progress, [0, 1], reduced ? [0, 0] : [0, distance]);
}

/* ------------------------------------------------------------------ Hero */

/** Sağdaki sahne: okulda bir günün canlı akışı. Her adımda ilgili rol parlar, telefona yeni satır düşer. */
const heroFeed = [
  { role: "teacher", icon: <BookOpenCheck size={16} />, title: "Yeni ödev verildi", sub: "Geometrik şekiller posteri · 5/A" },
  { role: "student", icon: <GraduationCap size={16} />, title: "Efe ödevini teslim etti", sub: "Matematik · az önce" },
  { role: "teacher", icon: <Star size={16} />, title: "85 puan verildi", sub: "“Çok güzel olmuş, eline sağlık.”" },
  { role: "guardian", icon: <Bell size={16} />, title: "Veliye bildirim gitti", sub: "Ödev değerlendirildi" },
  { role: "school", icon: <ClipboardCheck size={16} />, title: "Yoklama tamamlandı", sub: "Bugün 32 sınıfın 32'si" }
] as const;

const heroRoles = [
  { key: "teacher", label: "Öğretmen", icon: <BookOpenCheck size={20} /> },
  { key: "student", label: "Öğrenci", icon: <GraduationCap size={20} /> },
  { key: "guardian", label: "Veli", icon: <HeartHandshake size={20} /> },
  { key: "school", label: "Yönetim", icon: <LayoutDashboard size={20} /> }
] as const;

function HeroScene({ progress }: { progress: MotionValue<number> }) {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const lift = useParallax(progress, -110);
  const ringDrift = useParallax(progress, -40);

  // İmleç sahnenin üzerinde gezerken telefon hafifçe ona doğru eğilir.
  const tiltX = useSpring(0, { stiffness: 140, damping: 18 });
  const tiltY = useSpring(0, { stiffness: 140, damping: 18 });

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => setStep((value) => value + 1), 2400);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const current = heroFeed[step % heroFeed.length];
  // En yeni olay cihazın üzerinden taşan bildirimde, ondan önceki ikisi ekrandaki listede görünür.
  const visible = [1, 2].map((offset) => {
    const index = step - offset;
    return index < 0 ? null : { ...heroFeed[index % heroFeed.length], id: index };
  });

  return (
    <div
      aria-hidden
      className="lp-scene"
      onPointerLeave={() => {
        tiltX.set(0);
        tiltY.set(0);
      }}
      onPointerMove={(event) => {
        if (reduced) return;
        const box = event.currentTarget.getBoundingClientRect();
        tiltY.set(((event.clientX - box.left) / box.width - 0.5) * 14);
        tiltX.set(((event.clientY - box.top) / box.height - 0.5) * -12);
      }}
    >
      <motion.div className="lp-scene__rings" style={{ y: ringDrift }}>
        <span className="lp-ring lp-ring--outer" />
        <span className="lp-ring lp-ring--inner" />
      </motion.div>

      <span className="lp-doodle lp-doodle--plus" />
      <span className="lp-doodle lp-doodle--dot" />
      <span className="lp-doodle lp-doodle--square" />

      {heroRoles.map((role) => (
        <div className={`lp-node lp-node--${role.key}${current.role === role.key ? " is-active" : ""}`} key={role.key}>
          <span className="lp-node__icon">{role.icon}</span>
          <span className="lp-node__label">{role.label}</span>
        </div>
      ))}

      <motion.div className="lp-scene__phone" style={{ y: lift, rotateX: tiltX, rotateY: tiltY }}>
        <div className="lp-iphone">
          <img alt="" className="lp-iphone__frame" draggable={false} height={1500} src="/iphone-16-pro.webp" width={735} />
          <div className="lp-iphone__screen">
            <div className="lp-iphone__status">
              <span>9:41</span>
              <span className="lp-iphone__battery" />
            </div>
            <div className="lp-device__head">
              <span>Bugün okulda</span>
              <strong>Canlı akış</strong>
              <i />
            </div>
            <div className="lp-device__feed">
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map((item) =>
                  item ? (
                    <motion.div
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      className={`lp-feed lp-feed--${item.role}`}
                      exit={{ opacity: 0, scale: 0.92 }}
                      initial={{ opacity: 0, y: -26, scale: 0.92 }}
                      key={item.id}
                      layout
                      transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    >
                      <span className="lp-feed__icon">{item.icon}</span>
                      <span>
                        <strong>{item.title}</strong>
                        <small>{item.sub}</small>
                      </span>
                    </motion.div>
                  ) : null
                )}
              </AnimatePresence>
            </div>
            <div className="lp-device__tabs">
              <i className="is-active" />
              <i />
              <i />
              <i />
            </div>
          </div>

          {/* Cihazın üzerinden taşan bildirim: her adımda yenisi düşer */}
          <AnimatePresence mode="wait">
            <motion.div
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className={`lp-banner lp-feed--${current.role}`}
              exit={{ opacity: 0, y: -14, scale: 0.94 }}
              initial={{ opacity: 0, y: -30, scale: 0.9 }}
              key={step}
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
            >
              <span className="lp-feed__icon">{current.icon}</span>
              <span>
                <strong>{current.title}</strong>
                <small>OGTA · şimdi</small>
              </span>
            </motion.div>
          </AnimatePresence>

          <div className="lp-sticker lp-sticker--score">
            <Star fill="currentColor" size={16} /> 85
          </div>
          <div className="lp-sticker lp-sticker--ok">
            <CheckCircle2 size={16} /> Teslim edildi
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function HomeHero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const slow = useParallax(scrollYProgress, -70);
  const mid = useParallax(scrollYProgress, -150);
  const blob = useParallax(scrollYProgress, 160);

  return (
    <section className="lp-hero" ref={ref}>
      {/* Arkadaki yuvarlak köşeli renkli panel; alt kenarında kayan şerit durur. */}
      <div className="lp-hero__panel">
        <motion.span aria-hidden className="lp-blob lp-blob--violet" style={{ y: blob }} />
        <motion.span aria-hidden className="lp-blob lp-blob--coral" style={{ y: mid }} />
        <motion.span aria-hidden className="lp-blob lp-blob--mint" style={{ y: slow }} />
        <HomeMarquee />
      </div>

      <div className="lp-container lp-hero__grid">
        <div className="lp-hero__copy">
          <motion.p
            animate={{ opacity: 1, y: 0 }}
            className="lp-eyebrow"
            initial={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.5 }}
          >
            Okul yönetim platformu
          </motion.p>
          <motion.h1
            animate={{ opacity: 1, y: 0 }}
            initial={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.6, delay: 0.08 }}
          >
            Okul, artık <span className="lp-mark">herkesin cebinde.</span>
          </motion.h1>
          <motion.p
            animate={{ opacity: 1, y: 0 }}
            className="lp-hero__lead"
            initial={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.6, delay: 0.16 }}
          >
            Ödev, yoklama, not ve duyurular tek platformda. Öğrenci ne yapacağını bilir, veli gelişmeleri anında görür,
            öğretmen zamanını öğrenciye ayırır.
          </motion.p>
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            className="lp-hero__actions"
            initial={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.6, delay: 0.24 }}
          >
            <Link className="lp-btn lp-btn--primary" to="/iletisim">
              Demo isteyin <ArrowRight aria-hidden size={18} />
            </Link>
            <a className="lp-btn lp-btn--ghost" href={APP_URL}>
              Panele giriş
            </a>
          </motion.div>
          <motion.p
            animate={{ opacity: 1 }}
            className="lp-hero__devices"
            initial={{ opacity: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
          >
            Telefon, tablet ve bilgisayarda çalışır.
          </motion.p>
        </div>

        <motion.div
          animate={{ opacity: 1, scale: 1 }}
          initial={{ opacity: 0, scale: 0.94 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          <HeroScene progress={scrollYProgress} />
        </motion.div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- Marquee */

const MARQUEE_TONES = ["violet", "coral", "mint", "amber", "sky"] as const;

/** Hero panelinin alt kenarındaki düz, yarı saydam kayan şerit. */
export function HomeMarquee() {
  const items = [...trustTags, ...trustTags, ...trustTags, ...trustTags];
  return (
    <div aria-label="Kimler için" className="lp-marquee">
      <div className="lp-marquee__track">
        {items.map((tag, index) => (
          <span key={`${tag}-${index}`}>
            <i className={`lp-marquee__dot lp-marquee__dot--${MARQUEE_TONES[index % trustTags.length % MARQUEE_TONES.length]}`} />
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Neden OGTA */

/** Okulun dağınık işleri: kaydırdıkça ortadaki OGTA'ya doğru toplanırlar. x: vw, y: vh, r: derece. */
const scattered = [
  { label: "Yoklama defteri", tone: "mint", icon: <ClipboardCheck size={16} />, x: -34, y: -26, r: -9 },
  { label: "WhatsApp grubu", tone: "coral", icon: <MessageCircleHeart size={16} />, x: 30, y: -30, r: 7 },
  { label: "Excel not listesi", tone: "sky", icon: <LayoutDashboard size={16} />, x: -37, y: 15, r: 6 },
  { label: "Kâğıt duyuru", tone: "amber", icon: <Bell size={16} />, x: 36, y: -14, r: -6 },
  { label: "Ödev fotokopisi", tone: "violet", icon: <BookOpenCheck size={16} />, x: -28, y: 30, r: 10 },
  { label: "Veli telefonu", tone: "coral", icon: <HeartHandshake size={16} />, x: 27, y: 29, r: -10 },
  { label: "Ders programı çıktısı", tone: "mint", icon: <CalendarDays size={16} />, x: -4, y: -27, r: 4 },
  { label: "Gözlem notları", tone: "violet", icon: <Users size={16} />, x: 4, y: 35, r: -4 }
] as const;

const outcomes = [
  { tone: "violet", icon: <BookOpenCheck size={20} />, title: "Öğretmen öğretir", text: "Evrak işine değil, sınıfına zaman ayırır." },
  { tone: "coral", icon: <GraduationCap size={20} />, title: "Öğrenci öğrenir", text: "Ne yapacağını bilir, geri bildirimini görür." },
  { tone: "mint", icon: <HeartHandshake size={20} />, title: "Velinin içi rahat eder", text: "Sormadan haberdar olur." }
] as const;

function ScatterChip({ item, index, progress }: { item: (typeof scattered)[number]; index: number; progress: MotionValue<number> }) {
  // Her parça biraz farklı anda yola çıkar; merkeze varınca küçülüp kaybolur.
  const start = 0.12 + index * 0.018;
  const end = start + 0.3;
  const x = useTransform(progress, [start, end], [`${item.x}vw`, "0vw"]);
  const y = useTransform(progress, [start, end], [`${item.y}vh`, "0vh"]);
  const rotate = useTransform(progress, [0, start, end], [item.r, item.r * 1.4, 0]);
  const scale = useTransform(progress, [start, end - 0.05, end], [1, 0.8, 0.2]);
  const opacity = useTransform(progress, [end - 0.08, end], [1, 0]);
  return (
    <motion.span className={`lp-scatter lp-scatter--${item.tone}`} style={{ x, y, rotate, scale, opacity }}>
      {item.icon} {item.label}
    </motion.span>
  );
}

function OutcomeCard({ item, index, progress }: { item: (typeof outcomes)[number]; index: number; progress: MotionValue<number> }) {
  const start = 0.62 + index * 0.07;
  const opacity = useTransform(progress, [start, start + 0.1], [0, 1]);
  const y = useTransform(progress, [start, start + 0.1], [40, 0]);
  return (
    <motion.article className={`lp-outcome lp-outcome--${item.tone}`} style={{ opacity, y }}>
      <span className="lp-outcome__icon">{item.icon}</span>
      <div>
        <h3>{item.title}</h3>
        <p>{item.text}</p>
      </div>
    </motion.article>
  );
}

/** Dağınıklıktan düzene: sahne sabit kalır, kaydırdıkça parçalar OGTA'da toplanır. */
export function HomeManifesto() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });

  const beforeOpacity = useTransform(progress, [0.22, 0.36], [1, 0]);
  const beforeY = useTransform(progress, [0.22, 0.36], [0, -30]);
  const afterOpacity = useTransform(progress, [0.44, 0.56], [0, 1]);
  const afterY = useTransform(progress, [0.44, 0.56], [30, 0]);
  const hubScale = useTransform(progress, [0.3, 0.5, 0.56], [0.5, 1.12, 1]);
  const hubOpacity = useTransform(progress, [0.3, 0.42], [0, 1]);
  const hubY = useTransform(progress, [0.56, 0.7], ["0vh", "-3vh"]);
  const ringScale = useTransform(progress, [0.42, 0.62], [0.6, 2.4]);
  const ringOpacity = useTransform(progress, [0.42, 0.5, 0.62], [0, 0.6, 0]);

  if (reduced) {
    return (
      <section className="lp-why lp-why--static">
        <div className="lp-container">
          <p className="lp-eyebrow">Neden OGTA?</p>
          <h2>
            Dağınık işler, <span className="lp-mark">tek yerde.</span>
          </h2>
          <div className="lp-why__outcomes">
            {outcomes.map((item) => (
              <article className={`lp-outcome lp-outcome--${item.tone}`} key={item.title}>
                <span className="lp-outcome__icon">{item.icon}</span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="lp-why" ref={ref}>
      <div className="lp-why__sticky">
        <p className="lp-eyebrow lp-why__eyebrow">Neden OGTA?</p>

        <div className="lp-why__stage">
          <motion.h2 className="lp-why__title" style={{ opacity: beforeOpacity, y: beforeY }}>
            Okulda her gün
            <br />
            yüzlerce küçük iş olur.
          </motion.h2>

          <div aria-hidden className="lp-why__cloud">
            {scattered.map((item, index) => (
              <ScatterChip index={index} item={item} key={item.label} progress={progress} />
            ))}
          </div>

          <motion.div className="lp-why__hub" style={{ y: hubY }}>
            <motion.span aria-hidden className="lp-why__ring" style={{ scale: ringScale, opacity: ringOpacity }} />
            <motion.div className="lp-why__logo" style={{ scale: hubScale, opacity: hubOpacity }}>
              <img alt="OGTA" height={44} src="/ogta-logo-light.png" width={143} />
            </motion.div>
          </motion.div>

          <motion.h2 className="lp-why__title lp-why__title--after" style={{ opacity: afterOpacity, y: afterY }}>
            OGTA hepsini <span className="lp-mark">tek yerde toplar.</span>
          </motion.h2>

          <div className="lp-why__outcomes">
            {outcomes.map((item, index) => (
              <OutcomeCard index={index} item={item} key={item.title} progress={progress} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Roles */

const roles = [
  {
    key: "student",
    label: "Öğrenci",
    icon: <GraduationCap size={20} />,
    title: "Bugün ne yapacağını bilir",
    text: "Dersleri, bekleyen ödevleri ve notları tek ekranda görür. Ödevini telefondan teslim eder, öğretmeninin geri bildirimini anında okur.",
    points: ["Bugünkü dersler", "Ödev teslimi", "Notlar ve geri bildirim"],
    screen: {
      title: "Merhaba, Efe",
      badge: "5/A",
      stats: [["2", "ders"], ["1", "ödev"], ["%92", "devam"]],
      rows: [["Geometrik şekiller posteri", "Matematik · 7 gün kaldı"], ["Ondalık gösterim çalışması", "Matematik · teslim edildi"]]
    },
    banner: { icon: <Star size={18} />, title: "Ödevin notlandı: 85", sub: "“Çok güzel olmuş, eline sağlık.”" },
    sticker: "Teslim edildi"
  },
  {
    key: "teacher",
    label: "Öğretmen",
    icon: <BookOpenCheck size={20} />,
    title: "Zamanını öğrenciye ayırır",
    text: "Ödevi saniyeler içinde verir, teslimleri tek listede görür ve puanlar. Yoklama, sıradaki dersle birlikte hazır gelir.",
    points: ["Ödev ver ve değerlendir", "Hızlı yoklama", "Öğrenci gözlemleri"],
    screen: {
      title: "Teslimler",
      badge: "5/A",
      stats: [["18", "teslim"], ["6", "bekliyor"], ["24", "öğrenci"]],
      rows: [["Efe Demir", "Teslim etti · puan bekliyor"], ["Zeynep Kaya", "Henüz teslim etmedi"]]
    },
    banner: { icon: <BookOpenCheck size={18} />, title: "Efe ödevini teslim etti", sub: "Geometrik şekiller posteri" },
    sticker: "Yoklama tamam"
  },
  {
    key: "guardian",
    label: "Veli",
    icon: <HeartHandshake size={20} />,
    title: "Gelişmeleri anında görür",
    text: "Devamsızlık, ödev durumu ve okul duyuruları telefonuna gelir. “Bugün okulda ne oldu?” sorusunun cevabı hep hazırdır.",
    points: ["Anlık bildirimler", "Ödev ve not takibi", "Okul duyuruları"],
    screen: {
      title: "Efe'nin haftası",
      badge: "Veli",
      stats: [["0", "devamsızlık"], ["85", "son not"], ["2", "duyuru"]],
      rows: [["Ödev değerlendirildi", "Matematik · 85 puan"], ["Veli toplantısı", "Perşembe 18:00"]]
    },
    banner: { icon: <Bell size={18} />, title: "Efe bugün tüm derslerdeydi", sub: "Devamsızlık yok" },
    sticker: "Yeni duyuru"
  },
  {
    key: "school",
    label: "Okul yönetimi",
    icon: <LayoutDashboard size={20} />,
    title: "Okulun nabzını tek panelden tutar",
    text: "Ders programı, sınıflar, öğretmenler ve devam oranları tek yerde. Kararlar tahmine değil veriye dayanır.",
    points: ["Ders programı", "Sınıf ve öğretmen yönetimi", "Kurum geneli raporlar"],
    screen: {
      title: "Bugün okulda",
      badge: "Canlı",
      stats: [["%96", "devam"], ["32", "sınıf"], ["3", "uyarı"]],
      rows: [["Yoklama", "32 sınıfın 32'si tamamladı"], ["Ders programı", "Bu hafta yayında"]]
    },
    banner: { icon: <ClipboardCheck size={18} />, title: "Tüm yoklamalar tamamlandı", sub: "Bugün · 09:50" },
    sticker: "%96 devam"
  }
] as const;

export function HomeRoles() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    const next = Math.min(roles.length - 1, Math.max(0, Math.floor(value * roles.length)));
    setActive(next);
  });

  const role = roles[active];

  return (
    <section className="lp-roles" ref={ref} style={{ height: `${roles.length * 85 + 40}vh` }}>
      <div className="lp-roles__sticky">
        <div className="lp-container lp-roles__grid">
          <div className="lp-roles__copy">
            <p className="lp-eyebrow">Herkes için bir ekran</p>
            <h2>
              Aynı okul, <span className="lp-mark lp-mark--mint">dört farklı gözle.</span>
            </h2>

            <div className="lp-roles__tabs" role="tablist">
              {roles.map((item, index) => (
                <span
                  aria-selected={index === active}
                  className={`lp-tab lp-tab--${item.key}${index === active ? " is-active" : ""}`}
                  key={item.key}
                  role="tab"
                >
                  {item.icon} {item.label}
                </span>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="lp-roles__text"
                exit={{ opacity: 0, y: -16 }}
                initial={{ opacity: 0, y: 16 }}
                key={role.key}
                transition={{ duration: 0.3 }}
              >
                <h3>{role.title}</h3>
                <p>{role.text}</p>
                <ul>
                  {role.points.map((point) => (
                    <li key={point}>
                      <CheckCircle2 aria-hidden size={18} /> {point}
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>

            <div aria-hidden className="lp-roles__progress">
              <motion.span style={{ scaleX: bar }} />
            </div>
          </div>

          <div aria-hidden className={`lp-roles__device lp-roles__device--${role.key}`}>
            <div className="lp-iphone">
              <img alt="" className="lp-iphone__frame" draggable={false} height={1500} src="/iphone-16-pro.webp" width={735} />
              <div className="lp-iphone__screen">
                <div className="lp-iphone__status">
                  <span>9:41</span>
                  <span className="lp-iphone__battery" />
                </div>
                <AnimatePresence initial={false} mode="wait">
                  <motion.div
                    animate={{ opacity: 1, y: 0 }}
                    className="lp-roles__screen"
                    exit={{ opacity: 0, y: -14 }}
                    initial={{ opacity: 0, y: 18 }}
                    key={role.key}
                    transition={{ duration: 0.3 }}
                  >
                    <div className="lp-device__head">
                      <span>{role.label}</span>
                      <strong>{role.screen.title}</strong>
                      <em>{role.screen.badge}</em>
                      <i />
                    </div>
                    <div className="lp-roles__stats">
                      {role.screen.stats.map(([value, label]) => (
                        <span key={label}>
                          <b>{value}</b>
                          {label}
                        </span>
                      ))}
                    </div>
                    {role.screen.rows.map(([title, sub]) => (
                      <div className="lp-feed" key={title}>
                        <span className="lp-feed__bar" />
                        <span>
                          <strong>{title}</strong>
                          <small>{sub}</small>
                        </span>
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
                <div className="lp-device__tabs">
                  <i className="is-active" />
                  <i />
                  <i />
                  <i />
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="lp-banner"
                  exit={{ opacity: 0, y: -14, scale: 0.94 }}
                  initial={{ opacity: 0, y: -30, scale: 0.9 }}
                  key={role.key}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                >
                  <span className="lp-feed__icon">{role.banner.icon}</span>
                  <span>
                    <strong>{role.banner.title}</strong>
                    <small>{role.banner.sub}</small>
                  </span>
                </motion.div>
              </AnimatePresence>

              <AnimatePresence mode="wait">
                <motion.div
                  animate={{ opacity: 1, scale: 1 }}
                  className="lp-sticker lp-sticker--role"
                  exit={{ opacity: 0, scale: 0.6 }}
                  initial={{ opacity: 0, scale: 0.6 }}
                  key={role.key}
                  transition={{ type: "spring", stiffness: 320, damping: 20 }}
                >
                  <CheckCircle2 size={16} /> {role.sticker}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- Journey */

const journey = [
  { icon: <BookOpenCheck size={22} />, tone: "violet", who: "Öğretmen", status: "Verildi", title: "Öğretmen ödevi verir", text: "Sınıfı seçer, son teslim tarihini yazar. Ödev tüm sınıfa aynı anda ulaşır." },
  { icon: <GraduationCap size={22} />, tone: "coral", who: "Öğrenci", status: "Teslim edildi", title: "Öğrenci teslim eder", text: "Telefondan, tabletten ya da bilgisayardan; nerede olursa olsun." },
  { icon: <Star size={22} />, tone: "amber", who: "Öğretmen", status: "85 puan", title: "Öğretmen değerlendirir", text: "Puan ve kısa bir geri bildirim yazar; kimin teslim etmediğini de görür." },
  { icon: <MessageCircleHeart size={22} />, tone: "mint", who: "Veli", status: "Veli gördü", title: "Veli haberdar olur", text: "Sonuç öğrenciye ve veliye bildirim olarak gider. Kimse arada kaybolmaz." }
] as const;

/** Ödevin izlediği yol: geniş ekranda yatay dalga, dar ekranda dikey kıvrım. Duraklar yolun üzerindeki oranlardır. */
const ROUTES = {
  wide: { w: 1200, h: 330, d: "M 110 260 C 250 60, 390 60, 480 180 S 740 320, 850 180 S 1030 50, 1100 150" },
  tall: { w: 360, h: 470, d: "M 70 40 C 330 60, 330 150, 180 175 S 20 280, 180 310 S 340 400, 290 440" }
} as const;
const STOPS = [0.03, 0.35, 0.66, 0.97];

/** Tek bir ödev kartı kıvrımlı yolda dört duraktan geçer; her durakta durumu değişir. */
export function HomeJourney() {
  const ref = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const reduced = useReducedMotion();
  const [narrow, setNarrow] = useState(false);
  const [scale, setScale] = useState(1);
  const [stops, setStops] = useState<{ x: number; y: number }[]>([]);
  const [active, setActive] = useState(0);
  const route = narrow ? ROUTES.tall : ROUTES.wide;

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });
  const travel = useTransform(smooth, [0.06, 0.92], [STOPS[0], STOPS[3]], { clamp: true });
  const x = useSpring(0, { stiffness: 400, damping: 40 });
  const y = useSpring(0, { stiffness: 400, damping: 40 });
  const tilt = useTransform(smooth, [0, 0.33, 0.66, 1], [-6, 5, -4, 3]);

  // Sahne genişliğine göre ölçek ve durakların ekrandaki yerleri.
  useEffect(() => {
    const measure = () => {
      const isNarrow = window.innerWidth < 760;
      setNarrow(isNarrow);
      const target = isNarrow ? ROUTES.tall : ROUTES.wide;
      const width = stageRef.current?.clientWidth ?? target.w;
      setScale(width / target.w);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const length = path.getTotalLength();
    setStops(STOPS.map((stop) => {
      const point = path.getPointAtLength(length * stop);
      return { x: point.x * scale, y: point.y * scale };
    }));
    const point = path.getPointAtLength(length * travel.get());
    x.jump(point.x * scale);
    y.jump(point.y * scale);
  }, [route.d, scale, travel, x, y]);

  useMotionValueEvent(travel, "change", (value) => {
    const path = pathRef.current;
    if (!path) return;
    const point = path.getPointAtLength(path.getTotalLength() * value);
    x.set(point.x * scale);
    y.set(point.y * scale);
    // En yakın durak etkin olur.
    let nearest = 0;
    STOPS.forEach((stop, index) => {
      if (Math.abs(stop - value) < Math.abs(STOPS[nearest] - value)) nearest = index;
    });
    setActive(nearest);
  });

  const step = journey[active];

  if (reduced) {
    return (
      <section className="lp-trip lp-trip--static">
        <div className="lp-container">
          <div className="lp-section-head">
            <p className="lp-eyebrow">Bir ödevin yolculuğu</p>
            <h2>
              Verildi, yapıldı, <span className="lp-mark lp-mark--coral">herkes gördü.</span>
            </h2>
          </div>
          <div className="lp-trip__list">
            {journey.map((item, index) => (
              <article className={`lp-trip__static lp-tone--${item.tone}`} key={item.title}>
                <span className="lp-trip__dot">{index + 1}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="lp-trip" ref={ref}>
      <div className="lp-trip__sticky">
        <div className="lp-container lp-trip__inner">
          <div className="lp-trip__head">
            <p className="lp-eyebrow">Bir ödevin yolculuğu</p>
            <h2>
              Verildi, yapıldı, <span className="lp-mark lp-mark--coral">herkes gördü.</span>
            </h2>
          </div>

          <div className="lp-trip__stage" ref={stageRef} style={{ height: route.h * scale }}>
            <svg aria-hidden className="lp-trip__svg" viewBox={`0 0 ${route.w} ${route.h}`}>
              <defs>
                <linearGradient gradientUnits="userSpaceOnUse" id="lp-trip-ramp" x1="0" x2={route.w} y1="0" y2={narrow ? route.h : 0}>
                  <stop offset="0" stopColor="#5b5fc7" />
                  <stop offset="0.35" stopColor="#ff7a59" />
                  <stop offset="0.66" stopColor="#e8930c" />
                  <stop offset="1" stopColor="#12a67c" />
                </linearGradient>
              </defs>
              <path className="lp-trip__track" d={route.d} />
              <motion.path className="lp-trip__fill" d={route.d} ref={pathRef} stroke="url(#lp-trip-ramp)" style={{ pathLength: travel }} />
            </svg>

            {stops.map((stop, index) => (
              <div
                className={`lp-stop lp-tone--${journey[index].tone}${index <= active ? " is-reached" : ""}${index === active ? " is-active" : ""}`}
                key={journey[index].title}
                style={{ left: stop.x, top: stop.y }}
              >
                <span className="lp-stop__dot">{journey[index].icon}</span>
                <span className="lp-stop__label">{journey[index].who}</span>
              </div>
            ))}

            {/* Yolda ilerleyen ödev kartı */}
            <motion.div className={`lp-paper lp-tone--${step.tone}`} style={{ x, y, rotate: tilt }}>
              <span className="lp-paper__lines" />
              <strong>Geometrik şekiller posteri</strong>
              <small>Matematik · 5/A</small>
              <AnimatePresence initial={false} mode="wait">
                <motion.em
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  initial={{ opacity: 0, scale: 0.7 }}
                  key={step.status}
                  transition={{ type: "spring", stiffness: 380, damping: 22 }}
                >
                  <CheckCircle2 size={14} /> {step.status}
                </motion.em>
              </AnimatePresence>
            </motion.div>
          </div>

          <div className="lp-trip__caption">
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className={`lp-trip__text lp-tone--${step.tone}`}
                exit={{ opacity: 0, y: -14 }}
                initial={{ opacity: 0, y: 16 }}
                key={step.title}
                transition={{ duration: 0.28 }}
              >
                <span className="lp-trip__num">{active + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </motion.div>
            </AnimatePresence>
            <div aria-hidden className="lp-trip__pips">
              {journey.map((item, index) => (
                <i className={index <= active ? "is-on" : undefined} key={item.title} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- Features */

/** Bento düzeni: her kutunun içinde o özelliğin küçük, canlı bir örneği durur. */
function BentoCell({ className, children, delay = 0 }: { className: string; children: ReactNode; delay?: number }) {
  const reduced = useReducedMotion();
  return (
    <motion.article
      className={`lp-bento__cell ${className}`}
      initial={reduced ? false : { opacity: 0, y: 44, scale: 0.97 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      viewport={{ once: true, margin: "-70px" }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
    >
      {children}
    </motion.article>
  );
}

const rollCall = [
  { name: "Efe Demir", here: true },
  { name: "Zeynep Kaya", here: true },
  { name: "Mert Aydın", here: false },
  { name: "Elif Şahin", here: true }
] as const;

const timetable = [
  ["violet", "mint", "", "coral", "violet"],
  ["coral", "", "violet", "amber", "mint"],
  ["mint", "violet", "amber", "", "coral"]
] as const;

export function HomeFeatures() {
  const ringRef = useRef<SVGCircleElement>(null);
  const ringInView = useInView(ringRef, { once: true, margin: "-80px" });

  return (
    <section className="lp-features">
      <div className="lp-container">
        <Reveal className="lp-section-head">
          <p className="lp-eyebrow">Neler var?</p>
          <h2>
            Okulun her günü için <span className="lp-mark">küçük kolaylıklar.</span>
          </h2>
          <p>Altı modül, tek platform. Her biri gerçek bir okul gününden bir an.</p>
        </Reveal>

        <div className="lp-bento">
          <BentoCell className="lp-bento__cell--wide lp-tone--mint">
            <div className="lp-bento__copy">
              <span className="lp-bento__icon">
                <ClipboardCheck size={22} />
              </span>
              <h3>Akıllı yoklama</h3>
              <p>Sıradaki ders hazır gelir; yoklama birkaç dokunuşla biter, devamsızlık veliye anında ulaşır.</p>
            </div>
            <div aria-hidden className="lp-roll">
              <div className="lp-roll__head">
                <strong>5/A · Matematik</strong>
                <span>09:00</span>
              </div>
              {rollCall.map((student, index) => (
                <motion.div
                  className="lp-roll__row"
                  initial={{ opacity: 0, x: 24 }}
                  key={student.name}
                  transition={{ delay: 0.25 + index * 0.12, duration: 0.4 }}
                  viewport={{ once: true }}
                  whileInView={{ opacity: 1, x: 0 }}
                >
                  <i>{student.name.slice(0, 1)}</i>
                  <span>{student.name}</span>
                  <em className={student.here ? "is-here" : "is-away"}>{student.here ? "Var" : "Yok"}</em>
                </motion.div>
              ))}
            </div>
          </BentoCell>

          <BentoCell className="lp-tone--violet" delay={0.08}>
            <span className="lp-bento__icon">
              <BookOpenCheck size={22} />
            </span>
            <h3>Ödev takibi</h3>
            <p>Kim teslim etti, kim gecikti: sınıfın durumu tek bakışta.</p>
            <div aria-hidden className="lp-donut">
              <svg viewBox="0 0 120 120">
                <circle className="lp-donut__track" cx="60" cy="60" r="50" />
                <motion.circle
                  animate={{ pathLength: ringInView ? 0.75 : 0 }}
                  className="lp-donut__fill"
                  cx="60"
                  cy="60"
                  initial={{ pathLength: 0 }}
                  r="50"
                  ref={ringRef}
                  transition={{ duration: 1.3, ease: "easeOut", delay: 0.2 }}
                />
              </svg>
              <div>
                <strong>18/24</strong>
                <small>teslim</small>
              </div>
            </div>
          </BentoCell>

          <BentoCell className="lp-tone--sky">
            <span className="lp-bento__icon">
              <CalendarDays size={22} />
            </span>
            <h3>Ders programı</h3>
            <p>Çakışmalar gözetilerek hazırlanır, tek tıkla yayınlanır.</p>
            <div aria-hidden className="lp-grid5">
              {timetable.flatMap((row, rowIndex) =>
                row.map((tone, columnIndex) => (
                  <motion.i
                    className={tone ? `lp-grid5__on lp-tone--${tone}` : undefined}
                    initial={{ opacity: 0, scale: 0.4 }}
                    key={`${rowIndex}-${columnIndex}`}
                    transition={{ delay: 0.15 + (rowIndex * 5 + columnIndex) * 0.035, type: "spring", stiffness: 300, damping: 20 }}
                    viewport={{ once: true }}
                    whileInView={{ opacity: 1, scale: 1 }}
                  />
                ))
              )}
            </div>
          </BentoCell>

          <BentoCell className="lp-tone--amber" delay={0.08}>
            <span className="lp-bento__icon">
              <Bell size={22} />
            </span>
            <h3>Veli bilgilendirme</h3>
            <p>Duyuru, devamsızlık ve ödev sonuçları doğru veliye gider.</p>
            <div aria-hidden className="lp-stack">
              {["Ödev değerlendirildi: 85", "Yarın veli toplantısı", "Efe bugün derste"].map((text, index) => (
                <motion.span
                  initial={{ opacity: 0, y: 18 }}
                  key={text}
                  style={{ rotate: (index - 1) * 2.5 }}
                  transition={{ delay: 0.25 + index * 0.14, duration: 0.4 }}
                  viewport={{ once: true }}
                  whileInView={{ opacity: 1, y: 0 }}
                >
                  <Bell size={13} /> {text}
                </motion.span>
              ))}
            </div>
          </BentoCell>

          <BentoCell className="lp-tone--coral" delay={0.16}>
            <span className="lp-bento__icon">
              <Users size={22} />
            </span>
            <h3>Öğretmen gözlemleri</h3>
            <p>Desteğe ihtiyacı olan öğrenci erken fark edilir.</p>
            <div aria-hidden className="lp-notes">
              <span>“Bu hafta derse katılımı arttı.”</span>
              <span className="lp-notes__flag">
                <HeartHandshake size={14} /> Veliye bilgi verildi
              </span>
            </div>
          </BentoCell>

          <BentoCell className="lp-bento__cell--band lp-tone--ink">
            <div className="lp-bento__copy">
              <span className="lp-bento__icon">
                <ShieldCheck size={22} />
              </span>
              <h3>Güvenli ve kuruma özel</h3>
              <p>Her kurumun verisi ayrıdır; herkes yalnızca kendi yetkisindeki bilgiyi görür.</p>
            </div>
            <div aria-hidden className="lp-vaults">
              {["Atlas Koleji", "Nova Etüt", "Bilge Kreş"].map((name, index) => (
                <motion.span
                  initial={{ opacity: 0, y: 20 }}
                  key={name}
                  transition={{ delay: 0.2 + index * 0.12, duration: 0.45 }}
                  viewport={{ once: true }}
                  whileInView={{ opacity: 1, y: 0 }}
                >
                  <ShieldCheck size={16} /> {name}
                </motion.span>
              ))}
            </div>
          </BentoCell>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Stats */

function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const reduced = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduced) {
      setValue(to);
      return;
    }
    const controls = animate(0, to, { duration: 1.2, ease: "easeOut", onUpdate: (latest) => setValue(Math.round(latest)) });
    return () => controls.stop();
  }, [inView, reduced, to]);

  return (
    <span ref={ref}>
      {value}
      {suffix}
    </span>
  );
}

export function HomeStats() {
  const stats = [
    { value: 4, label: "rol, tek platform", note: "Öğrenci, öğretmen, veli, yönetim" },
    { value: 3, label: "cihazda aynı deneyim", note: "Telefon, tablet, bilgisayar" },
    { value: 1, label: "dokunuşla yoklama", note: "Sıradaki ders hazır gelir" },
    { value: 0, label: "kâğıt, sıfır karmaşa", note: "Ödevden duyuruya her şey dijital" }
  ];
  return (
    <section className="lp-stats">
      <div className="lp-container">
        <Reveal className="lp-stats__panel">
          {stats.map((stat) => (
            <div className="lp-stat" key={stat.label}>
              <strong>
                <CountUp to={stat.value} />
              </strong>
              <span>{stat.label}</span>
              <small>{stat.note}</small>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- AI */

export function HomeAi() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const drift = useParallax(scrollYProgress, -90);
  const driftSlow = useParallax(scrollYProgress, 70);

  return (
    <section className="lp-ai" ref={ref}>
      <div className="lp-container lp-ai__card">
        <motion.span aria-hidden className="lp-ai__glow lp-ai__glow--a" style={{ y: driftSlow }} />
        <motion.span aria-hidden className="lp-ai__glow lp-ai__glow--b" style={{ y: drift }} />

        <Reveal className="lp-ai__copy">
          <p className="lp-eyebrow">ogta.ai</p>
          <h2>Yazın, o halletsin.</h2>
          <p>Okulun yapay zekâ asistanı günlük işleri sizin için hazırlar; son söz her zaman sizde kalır.</p>
          <ul>
            {ogtaChecks.map((check) => (
              <li key={check}>
                <CheckCircle2 aria-hidden size={18} /> {check}
              </li>
            ))}
          </ul>
        </Reveal>

        <div className="lp-ai__chat">
          {[
            { me: true, text: "5/A'da bu hafta ödevini teslim etmeyen kim var?" },
            { me: false, text: "3 öğrenci teslim etmedi. Velilerine hatırlatma göndermemi ister misiniz?" },
            { me: true, text: "Evet, gönder." }
          ].map((message, index) => (
            <motion.div
              className={`lp-bubble ${message.me ? "lp-bubble--me" : "lp-bubble--ai"}`}
              initial={{ opacity: 0, y: 22, scale: 0.94 }}
              key={message.text}
              transition={{ delay: 0.15 + index * 0.35, type: "spring", stiffness: 260, damping: 22 }}
              viewport={{ once: true, margin: "-80px" }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
            >
              {message.me ? null : <span className="lp-bubble__from">ogta.ai</span>}
              {message.text}
            </motion.div>
          ))}
          <motion.div
            className="lp-bubble lp-bubble--ai lp-bubble--typing"
            initial={{ opacity: 0 }}
            transition={{ delay: 1.3 }}
            viewport={{ once: true, margin: "-80px" }}
            whileInView={{ opacity: 1 }}
          >
            <i />
            <i />
            <i />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Solutions */

const solutionLinks = [
  { to: "/okul-yonetim-sistemi", label: "Okul yönetim sistemi", icon: <LayoutDashboard size={18} /> },
  { to: "/ogrenci-takip-sistemi", label: "Öğrenci takip sistemi", icon: <GraduationCap size={18} /> },
  { to: "/yoklama-sistemi", label: "Yoklama sistemi", icon: <ClipboardCheck size={18} /> },
  { to: "/okul-takip-sistemi", label: "Okul takip sistemi", icon: <Users size={18} /> },
  { to: "/veli-takip-sistemi", label: "Veli takip sistemi", icon: <Bell size={18} /> },
  { to: "/ders-programi-yazilimi", label: "Ders programı yazılımı", icon: <CalendarDays size={18} /> },
  { to: "/ozel-okul-yazilimi", label: "Özel okul yazılımı", icon: <BookOpenCheck size={18} /> }
] as const;

export function HomeSolutions() {
  return (
    <section aria-labelledby="lp-solutions-title" className="lp-solutions">
      <div className="lp-container lp-solutions__inner">
        <Reveal className="lp-solutions__copy">
          <p className="lp-eyebrow">Çözümler</p>
          <h2 id="lp-solutions-title">Aradığınız çözüme doğrudan gidin.</h2>
          <p>Okul yönetimi, öğrenci takibi, yoklama ve veli iletişimi: hepsi aynı platformun parçası.</p>
          <Link className="lp-btn lp-btn--ghost" to="/cozumler">
            Tüm çözümler <ArrowRight aria-hidden size={18} />
          </Link>
        </Reveal>
        <div className="lp-solutions__grid">
          {solutionLinks.map((item, index) => (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              key={item.to}
              transition={{ delay: index * 0.05, duration: 0.4 }}
              viewport={{ once: true, margin: "-60px" }}
              whileInView={{ opacity: 1, y: 0 }}
            >
              <Link className="lp-solution" to={item.to}>
                <span className="lp-solution__icon">{item.icon}</span>
                {item.label}
                <ArrowRight aria-hidden className="lp-solution__arrow" size={16} />
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ CTA */

export function HomeCta() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], [56, 32]);
  const reduced = useReducedMotion();

  return (
    <section className="lp-cta" ref={ref}>
      <motion.div className="lp-container lp-cta__card" style={reduced ? undefined : { scale, borderRadius: radius }}>
        <span aria-hidden className="lp-cta__shape lp-cta__shape--a" />
        <span aria-hidden className="lp-cta__shape lp-cta__shape--b" />
        <h2>Okulunuzu birlikte kuralım.</h2>
        <p>Kısa bir demo ile öğrenci, öğretmen ve veli ekranlarını kendi gözünüzle görün.</p>
        <div className="lp-hero__actions">
          <Link className="lp-btn lp-btn--light" to="/iletisim">
            Demo isteyin <ArrowRight aria-hidden size={18} />
          </Link>
          <Link className="lp-btn lp-btn--outline" to="/lisanslama">
            Paketleri inceleyin
          </Link>
        </div>
      </motion.div>
    </section>
  );
}
