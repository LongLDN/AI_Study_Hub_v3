import { useRef } from "react";
import { Link } from "react-router-dom";
import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import {
  Maximize2,
  X,
  Sparkles,
  Lock,
  CloudUpload,
  ArrowRight,
  MessageSquare,
  BookOpen,
  GraduationCap,
  Atom,
  BrainCircuit,
  Database,
  Library,
  Network,
} from "lucide-react";
import Navbar from "../../components/landing/Navbar";
import Footer from "../../components/landing/Footer";
import { useTheme } from "../../context/ThemeContext";

import homeDark from "../../assets/landing/student-home-dark.jpg";
import homeLight from "../../assets/landing/student-home-light.jpg";
import "../../styles/landing.css";

// ── Shared Animation Variants ──
const fadeInUp = {
  hidden: { opacity: 0, y: 40 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
    },
  },
};

// ── Floating Background (Theme Responsive) ──
function FloatingBackground({ isDark }) {
  const reduceMotion = useReducedMotion();
  const elements = [
    { Icon: BrainCircuit, size: 120, left: "-5%", top: "10%", delay: 0, duration: 20, color: isDark ? "text-indigo-500/20" : "text-indigo-600/15", blur: "blur-[8px]" },
    { Icon: Database, size: 150, left: "85%", top: "60%", delay: 2, duration: 25, color: isDark ? "text-fuchsia-500/20" : "text-purple-600/15", blur: "blur-[12px]" },
    { Icon: Library, size: 100, left: "80%", top: "5%", delay: 5, duration: 22, color: isDark ? "text-purple-500/20" : "text-fuchsia-600/15", blur: "blur-[6px]" },
    { Icon: Network, size: 180, left: "-10%", top: "65%", delay: 1, duration: 28, color: isDark ? "text-blue-500/20" : "text-blue-600/15", blur: "blur-[16px]" },
    { Icon: Atom, size: 48, left: "15%", top: "35%", delay: 0.5, duration: 12, color: isDark ? "text-indigo-400/40" : "text-indigo-500/30", blur: "" },
    { Icon: GraduationCap, size: 56, left: "75%", top: "25%", delay: 1.5, duration: 15, color: isDark ? "text-fuchsia-400/40" : "text-fuchsia-500/30", blur: "" },
    { Icon: BookOpen, size: 40, left: "25%", top: "75%", delay: 3, duration: 14, color: isDark ? "text-purple-400/40" : "text-purple-500/30", blur: "" },
    { Icon: BrainCircuit, size: 50, left: "65%", top: "80%", delay: 2.5, duration: 16, color: isDark ? "text-indigo-300/40" : "text-indigo-400/30", blur: "" },
    { Icon: Sparkles, size: 24, left: "10%", top: "20%", delay: 0, duration: 6, color: isDark ? "text-yellow-400/60" : "text-amber-500/50", blur: "" },
    { Icon: Sparkles, size: 32, left: "85%", top: "45%", delay: 1, duration: 5, color: isDark ? "text-yellow-300/60" : "text-amber-400/50", blur: "" },
    { Icon: Sparkles, size: 20, left: "5%", top: "55%", delay: 2, duration: 7, color: isDark ? "text-fuchsia-300/60" : "text-fuchsia-500/50", blur: "" },
    { Icon: Sparkles, size: 28, left: "90%", top: "15%", delay: 0.5, duration: 6.5, color: isDark ? "text-indigo-300/60" : "text-indigo-500/50", blur: "" },
    { Icon: Sparkles, size: 18, left: "30%", top: "10%", delay: 1.2, duration: 4.5, color: isDark ? "text-yellow-400/60" : "text-amber-500/50", blur: "" },
    { Icon: BookOpen, size: 20, left: "50%", top: "85%", delay: 4, duration: 10, color: isDark ? "text-fuchsia-300/40" : "text-purple-400/30", blur: "" },
  ];

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none -z-10">
      <div className={`absolute inset-0 bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,#000_10%,transparent_100%)] ${
        isDark
          ? "bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)]"
          : "bg-[linear-gradient(rgba(99,102,241,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(99,102,241,0.06)_1px,transparent_1px)]"
      }`} />

      {elements.map((item, i) => (
        <motion.div
          key={i}
          className={`absolute ${item.color} ${item.blur}`}
          style={{ left: item.left, top: item.top }}
          animate={reduceMotion ? undefined : {
            y: [0, -36, 0],
            x: [0, 30, 0],
            rotate: [0, 45, -45, 0],
            opacity: isDark ? [0.3, 0.8, 0.3] : [0.4, 0.9, 0.4],
          }}
          transition={{
            duration: item.duration,
            repeat: Infinity,
            delay: item.delay,
            ease: "easeInOut",
          }}
        >
          <item.Icon size={item.size} strokeWidth={1.5} />
        </motion.div>
      ))}
    </div>
  );
}

function followPointer(event) {
  if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--spot-x", (event.clientX - rect.left) + "px");
  card.style.setProperty("--spot-y", (event.clientY - rect.top) + "px");
}

function DashboardPreview({ isDark, dialog }) {
  const source = isDark ? homeDark : homeLight;
  const description = "FStudy student home with courses, file counts and recent documents organized by semester";
  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 42 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="dashboard-stage"
      >
        <button
          type="button"
          aria-label="Enlarge student dashboard"
          aria-haspopup="dialog"
          className="dashboard-preview"
          onPointerMove={followPointer}
          onClick={() => dialog.current.showModal()}
        >
          <img src={source} alt={description} width="1264" height="634" />
          <span className="preview-expand"><Maximize2 size={18} /></span>
        </button>
      </motion.div>
      <dialog
        ref={dialog}
        className="dashboard-dialog"
        aria-label="Student dashboard preview"
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current.close();
        }}
      >
        <button type="button" aria-label="Close preview" onClick={() => dialog.current.close()}>
          <X size={20} />
        </button>
        <img src={source} alt={description} width="1264" height="634" />
      </dialog>
    </>
  );
}

function Hero({ isDark }) {
  const dialog = useRef(null);
  const reduceMotion = useReducedMotion();
  return (
    <section className="relative pt-12 md:pt-16 pb-14 px-5 lg:px-8 overflow-hidden isolate">
      {/* Background glowing orbs */}
      <div className={`absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full blur-[120px] -z-10 ${
        isDark ? "bg-indigo-600/30" : "bg-indigo-400/25"
      }`} />
      <div className={`absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full blur-[120px] -z-10 ${
        isDark ? "bg-fuchsia-600/30" : "bg-fuchsia-400/25"
      }`} />

      {/* Floating Knowledge Elements */}
      <FloatingBackground isDark={isDark} />

      <div className="max-w-7xl mx-auto text-center">
        <motion.div initial="hidden" animate="visible" variants={staggerContainer} className="max-w-5xl mx-auto">
          <motion.div
            variants={fadeInUp}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border font-semibold text-xs md:text-sm mb-6 backdrop-blur-md ${
              isDark
                ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                : "border-indigo-300 bg-indigo-50 text-indigo-700 shadow-sm"
            }`}
          >
            <Sparkles className={`w-4 h-4 ${isDark ? "text-indigo-400" : "text-indigo-600"}`} />
            <span>Powered by advanced AI technology</span>
          </motion.div>

          <div className="relative">
            <motion.div
              animate={reduceMotion ? { opacity: 0.1 } : { opacity: isDark ? [0.08, 0.18, 0.08] : [0.1, 0.2, 0.1], scale: [0.9, 1.1, 0.9] }}
              transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] h-[130%] blur-[80px] -z-10 rounded-full ${
                isDark
                  ? "bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500"
                  : "bg-gradient-to-r from-indigo-300 via-purple-300 to-fuchsia-300"
              }`}
            />

            <motion.h1
              variants={fadeInUp}
              className={`relative text-balance text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-tight mb-5 leading-[1.12] ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              The AI document assistant<br className="hidden md:block" /> for{" "}
              <motion.span
                animate={reduceMotion ? undefined : { backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
                transition={{ duration: 5, repeat: Infinity, ease: "linear" }}
                style={{ backgroundSize: "200% auto" }}
                className={`text-transparent bg-clip-text sm:inline-block ${
                  isDark
                    ? "bg-gradient-to-r from-indigo-400 via-fuchsia-300 to-indigo-400"
                    : "bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600"
                }`}
              >
                modern students
              </motion.span>
            </motion.h1>
          </div>

          <motion.p
            variants={fadeInUp}
            className={`text-base md:text-lg mb-7 max-w-2xl mx-auto leading-relaxed ${
              isDark ? "text-slate-300" : "text-slate-600"
            }`}
          >
            Organize your courses, ask questions about your notes, and turn your study materials into practice tests.
          </motion.p>

          <motion.div variants={fadeInUp} className="hero-actions flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/register"
              className={`w-full sm:w-auto px-7 py-3.5 rounded-2xl font-bold text-base transition-all hover:-translate-y-1 ${
                isDark
                  ? "bg-gradient-to-r from-indigo-600 to-fuchsia-700 text-white shadow-[0_0_40px_-10px_rgba(99,102,241,0.6)] hover:shadow-[0_0_60px_-10px_rgba(217,70,239,0.8)]"
                  : "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-[0_8px_30px_rgb(99,102,241,0.3)] hover:shadow-[0_12px_40px_rgb(168,85,247,0.4)]"
              }`}
            >
              Get Started for Free <ArrowRight className="ml-1 inline-block" size={18} />
            </Link>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => dialog.current.showModal()}
              className={`w-full sm:w-auto px-7 py-3.5 rounded-2xl font-bold text-base transition-all hover:-translate-y-1 backdrop-blur-md ${
                isDark
                  ? "bg-slate-800/50 text-white border-2 border-slate-700 hover:border-indigo-500/50 hover:bg-slate-800"
                  : "bg-white text-slate-800 border-2 border-slate-200 hover:border-indigo-400 hover:bg-slate-50 shadow-md"
              }`}
            >
              <Maximize2 size={16} className="mr-2 inline-block" />Preview dashboard
            </button>
          </motion.div>
        </motion.div>

        <DashboardPreview isDark={isDark} dialog={dialog} />
      </div>
    </section>
  );
}

// ── Feature Card Component (Theme Responsive) ──
function FeatureCard({ icon: Icon, title, description, tags, delay = 0, className = "", isDark, children }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-50px" }}
      variants={{
        hidden: { opacity: 0, y: 50 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.6, delay } },
      }}
      onPointerMove={followPointer}
      whileHover={{ y: -6, transition: { duration: 0.2 } }}
      className={`feature-spotlight relative backdrop-blur-md rounded-3xl p-8 border shadow-xl transition-colors overflow-hidden group ${className} ${
        isDark
          ? "bg-slate-900/50 border-slate-800 hover:shadow-[0_0_40px_-15px_rgba(99,102,241,0.5)] hover:border-indigo-500/50"
          : "bg-white/90 border-slate-200/80 hover:shadow-[0_20px_40px_-15px_rgba(99,102,241,0.2)] hover:border-indigo-400"
      }`}
    >
      <div className={`absolute inset-0 bg-gradient-to-br opacity-0 group-hover:opacity-100 transition-opacity ${
        isDark ? "from-indigo-500/10 to-transparent" : "from-indigo-500/5 to-transparent"
      }`} />

      <div className="relative z-10">
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300 ${
          isDark
            ? "bg-indigo-500/10 text-indigo-400"
            : "bg-indigo-50 text-indigo-600"
        }`}>
          <Icon className="w-7 h-7" />
        </div>
        <h3 className={`text-2xl font-bold mb-4 ${isDark ? "text-white" : "text-slate-900"}`}>{title}</h3>
        <p className={`leading-relaxed mb-6 ${isDark ? "text-slate-400" : "text-slate-600"}`}>{description}</p>

        {tags && (
          <div className="flex flex-wrap gap-2 mb-6">
            {tags.map((tag) => (
              <span
                key={tag}
                className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide border ${
                  isDark
                    ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/20"
                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {children}
      </div>
    </motion.div>
  );
}

// ── Features Section (Theme Responsive) ──
function Features({ isDark }) {
  return (
    <section className={`py-24 px-6 lg:px-8 ${isDark ? "bg-slate-950" : "bg-slate-50/70"}`}>
      <div className="max-w-7xl mx-auto relative isolate">
        {/* Glow */}
        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full blur-[120px] -z-10 pointer-events-none ${
          isDark ? "bg-indigo-900/20" : "bg-indigo-200/30"
        }`} />

        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeInUp} className="text-center mb-20">
          <h2 className={`text-4xl md:text-5xl font-extrabold mb-6 tracking-tight ${
            isDark ? "text-white" : "text-slate-900"
          }`}>
            Comprehensive <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-fuchsia-600 dark:from-indigo-300 dark:to-fuchsia-300">Academic Ecosystem</span>
          </h2>
          <p className={`text-xl max-w-2xl mx-auto ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            Core modules designed for efficiency, results, and transforming the way you study and research.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-6">
          <FeatureCard
            icon={MessageSquare}
            title="AI Chatbot Integration"
            description="Query your documents directly. Our intelligent assistant extracts key concepts, generates summaries, and answers specific questions from your library in real-time."
            tags={["#SmartQuery", "#AutoSummary"]}
            className="md:col-span-3"
            delay={0.1}
            isDark={isDark}
          >
            <div className={`mt-8 rounded-2xl p-4 border flex flex-col gap-3 ${
              isDark ? "bg-slate-800/50 border-slate-700" : "bg-slate-100/80 border-slate-200"
            }`}>
              <div className="self-end bg-indigo-600 text-white px-4 py-2 rounded-2xl rounded-tr-sm text-sm font-medium w-fit max-w-[80%] shadow-md">
                Summarize the main argument in chapter 3.
              </div>
              <div className={`self-start border px-4 py-3 rounded-2xl rounded-tl-sm text-sm font-medium w-fit max-w-[85%] shadow-md flex items-start gap-2 ${
                isDark
                  ? "bg-slate-700 border-slate-600 text-slate-200"
                  : "bg-white border-slate-200 text-slate-800"
              }`}>
                <Sparkles className="w-4 h-4 text-fuchsia-500 shrink-0 mt-0.5" />
                <span>Chapter 3 argues that cognitive load is reduced when information is grouped conceptually, rather than chronologically.</span>
              </div>
            </div>
          </FeatureCard>

          <FeatureCard
            icon={Lock}
            title="Identity & Access"
            description="Secure authentication and granular access controls. Keep your private research data protected with industry-standard encryption."
            className="md:col-span-2"
            delay={0.2}
            isDark={isDark}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
          <FeatureCard
            icon={BookOpen}
            title="Document Management"
            description="Organize PDF, DOCX, and slides with smart tagging and instant full-text search across your entire academic collection."
            className="md:col-span-2"
            delay={0.3}
            isDark={isDark}
          />

          <FeatureCard
            icon={CloudUpload}
            title="Cloud Storage & Preview"
            description="Access your library from any device. Seamless in-browser previews ensure you never need to download a file just to check its content. Real-time sync keeps you updated."
            className="md:col-span-3"
            delay={0.4}
            isDark={isDark}
          >
            <Link to="/guide" className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold hover:text-indigo-500 transition-colors mt-2">
              Explore Cloud Features <ArrowRight className="w-4 h-4" />
            </Link>
          </FeatureCard>
        </div>
      </div>
    </section>
  );
}

// ── CTA Banner (Theme Responsive) ──
function CTABanner({ isDark }) {
  const reduceMotion = useReducedMotion();
  return (
    <section className={`py-24 px-6 lg:px-8 ${isDark ? "bg-slate-950" : "bg-slate-50"}`}>
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={{
            hidden: { opacity: 0, scale: 0.95 },
            visible: { opacity: 1, scale: 1, transition: { duration: 0.8, ease: "easeOut" } },
          }}
          className={`relative rounded-[3rem] overflow-hidden py-20 px-8 text-center z-0 ${
            isDark
              ? "bg-gradient-to-br from-indigo-900 via-indigo-950 to-fuchsia-950 border border-slate-800 shadow-[0_0_80px_-20px_rgba(99,102,241,0.4)]"
              : "bg-gradient-to-br from-indigo-600 via-purple-600 to-fuchsia-600 border border-indigo-400 shadow-[0_20px_60px_-15px_rgba(99,102,241,0.4)] text-white"
          }`}
        >
          <motion.div
            animate={reduceMotion ? undefined : { scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
            transition={{ repeat: Infinity, duration: 8, ease: "easeInOut" }}
            className="absolute top-0 right-0 w-96 h-96 bg-fuchsia-400/30 rounded-full blur-[100px] -z-10 pointer-events-none"
          />
          <motion.div
            animate={reduceMotion ? undefined : { scale: [1, 1.5, 1], opacity: [0.2, 0.5, 0.2] }}
            transition={{ repeat: Infinity, duration: 10, ease: "easeInOut", delay: 1 }}
            className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-400/30 rounded-full blur-[100px] -z-10 pointer-events-none"
          />

          <h2 className="text-4xl md:text-5xl font-extrabold text-white mb-6 tracking-tight relative z-10">
            Elevate your learning experience today
          </h2>
          <p className="text-xl text-indigo-100 max-w-2xl mx-auto mb-10 font-medium relative z-10">
            Join thousands of students who are transforming how they manage knowledge and interact with their study materials.
          </p>

          <div className="flex flex-col sm:flex-row justify-center gap-4 relative z-10 mt-6">
            <Link
              to="/register"
              className={`px-10 py-4 rounded-2xl font-extrabold text-xl hover:scale-105 transition-transform inline-flex items-center justify-center tracking-wide ${
                isDark
                  ? "bg-gradient-to-r from-fuchsia-700 to-indigo-600 text-white shadow-[0_0_40px_-10px_rgba(217,70,239,0.8)]"
                  : "bg-white text-indigo-700 shadow-xl hover:bg-indigo-50"
              }`}
            >
              Start Free Trial
            </Link>
            <Link to="/pricing" className={`px-10 py-4 rounded-2xl font-bold text-xl transition-colors backdrop-blur-md ${
              isDark
                ? "bg-slate-900/80 border-2 border-indigo-400/50 text-indigo-100 hover:bg-slate-800 hover:border-indigo-400"
                : "bg-indigo-800/40 border-2 border-white/40 text-white hover:bg-indigo-800/60 hover:border-white"
            }`}>
              View pricing
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

// ── Main FeaturesPage Export ──
export default function FeaturesPage() {
  const { isDark } = useTheme();

  return (
    <MotionConfig reducedMotion="user">
      <div className={`features-page min-h-screen font-sans selection:bg-indigo-500/30 selection:text-indigo-200 transition-colors duration-300 ${
        isDark ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-800"
      }`}>
        <Navbar />
        <main>
          <Hero isDark={isDark} />
          <Features isDark={isDark} />
          <CTABanner isDark={isDark} />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}
