import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Sparkles,
  FileText,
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
    <div className="absolute inset-0 overflow-hidden pointer-events-none -z-10">
      <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.04]" />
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
          animate={{
            y: [0, -60, 0],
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

function RealAppMockup() {
  return (
    <div className="w-full h-full bg-slate-50 flex flex-col sm:flex-row text-slate-800 font-sans shadow-2xl rounded-2xl overflow-hidden border border-slate-300/60 dark:border-slate-700/50">
      <div className="w-48 bg-white border-r border-slate-200 hidden sm:flex flex-col p-4">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-6 h-6 bg-indigo-600 rounded-md"></div>
          <span className="font-bold text-lg text-slate-800 tracking-tight">FSTUDY</span>
        </div>
        <div className="space-y-1">
          <div className="px-3 py-2 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-semibold flex items-center gap-2">
            <span className="w-4 h-4 bg-indigo-200 rounded-sm"></span> Home
          </div>
          <div className="px-3 py-2 text-slate-500 rounded-lg text-sm font-medium flex items-center gap-2">
            <span className="w-4 h-4 bg-slate-200 rounded-sm"></span> Courses
          </div>
          <div className="px-3 py-2 text-slate-500 rounded-lg text-sm font-medium flex items-center gap-2">
            <span className="w-4 h-4 bg-slate-200 rounded-sm"></span> Library
          </div>
          <div className="px-3 py-2 text-slate-500 rounded-lg text-sm font-medium flex items-center gap-2">
            <span className="w-4 h-4 bg-slate-200 rounded-sm"></span> AI Tutor
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 flex flex-col bg-slate-50/50">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-xl font-black text-slate-800">Home</h3>
            <p className="text-xs text-slate-500">Browse all courses organized by semester</p>
          </div>
          <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-600 shadow-sm">
            All Semesters ▼
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl flex-1 flex flex-col overflow-hidden shadow-sm">
          <div className="grid grid-cols-[1fr_80px_80px_150px] px-4 py-2 bg-indigo-50/50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Semester & Courses</span>
            <span className="text-center">Courses</span>
            <span className="text-center">Files</span>
            <span>Recent</span>
          </div>

          {[1, 2, 3].map((i) => (
            <div key={i} className="grid grid-cols-[1fr_80px_80px_150px] px-4 py-3 border-b border-slate-100 items-center hover:bg-slate-50 transition-colors">
              <div className="flex gap-3 items-center">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${i === 1 ? 'bg-cyan-100 text-cyan-600' : i === 2 ? 'bg-orange-100 text-orange-500' : 'bg-green-100 text-green-600'}`}>
                  S{i}
                </div>
                <div>
                  <div className="text-sm font-bold text-indigo-600">Semester {i}</div>
                  <div className="flex gap-2 mt-1">
                    <span className="text-[10px] text-indigo-400 flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-indigo-200"></span> CS10{i}</span>
                    <span className="text-[10px] text-indigo-400 flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-indigo-200"></span> MA20{i}</span>
                  </div>
                </div>
              </div>
              <div className="text-center text-sm font-bold text-red-500">2</div>
              <div className="text-center text-sm font-bold text-red-500">{i * 12 + 5}</div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-indigo-100"></div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-indigo-600 truncate w-24">Lecture_Notes.pdf</span>
                  <span className="text-[9px] text-slate-400">Oct 2{i}, 2026</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RealChatMockup() {
  return (
    <div className="absolute bottom-6 right-6 w-72 h-56 bg-white/95 rounded-xl shadow-xl flex flex-col p-3 backdrop-blur-sm border border-slate-200">
      <div className="flex-1 overflow-y-auto text-xs text-slate-800 space-y-1">
        <p className="mb-1"><span className="font-medium text-indigo-600">AI:</span> How can I help you?</p>
        <p className="mb-1"><span className="font-medium text-indigo-600">You:</span> Show my recent notes.</p>
      </div>
      <input
        className="mt-2 w-full border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        placeholder="Type a message…"
      />
    </div>
  );
}

// ── Animated Hero Section (Both Themes) ──
function Hero({ isDark }) {
  return (
    <section className="relative pt-32 pb-20 px-6 lg:px-8 overflow-hidden isolate">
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
        <motion.div initial="hidden" animate="visible" variants={staggerContainer} className="max-w-3xl mx-auto">
          <motion.div
            variants={fadeInUp}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border font-semibold text-sm mb-8 backdrop-blur-md ${
              isDark
                ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                : "border-indigo-300 bg-indigo-50 text-indigo-700 shadow-sm"
            }`}
          >
            <Sparkles className={`w-4 h-4 ${isDark ? "text-indigo-400" : "text-indigo-600"}`} />
            <span>Powered by advanced AI technology</span>
          </motion.div>

          <div className="relative">
            {/* Bling Bling Glow directly behind text */}
            <motion.div
              animate={{ opacity: isDark ? [0.3, 0.8, 0.3] : [0.2, 0.5, 0.2], scale: [0.9, 1.1, 0.9] }}
              transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] h-[130%] blur-[80px] -z-10 rounded-full ${
                isDark
                  ? "bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500"
                  : "bg-gradient-to-r from-indigo-300 via-purple-300 to-fuchsia-300"
              }`}
            />

            <motion.h1
              variants={fadeInUp}
              className={`relative text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-tight mb-6 leading-[1.1] ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              FSTUDY: The AI Document Assistant for{" "}
              <motion.span
                animate={{ backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
                transition={{ duration: 5, repeat: Infinity, ease: "linear" }}
                style={{ backgroundSize: "200% auto" }}
                className={`text-transparent bg-clip-text inline-block ${
                  isDark
                    ? "bg-gradient-to-r from-indigo-400 via-fuchsia-400 to-indigo-400"
                    : "bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600"
                }`}
              >
                Modern Students
              </motion.span>
            </motion.h1>
          </div>

          <motion.p
            variants={fadeInUp}
            className={`text-lg md:text-xl mb-10 max-w-2xl mx-auto leading-relaxed ${
              isDark ? "text-slate-300" : "text-slate-600"
            }`}
          >
            Store, manage, and extract insights from your study materials with the power of artificial intelligence. Turn any document into an interactive tutor.
          </motion.p>

          <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/register"
              className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-bold text-lg transition-all hover:-translate-y-1 ${
                isDark
                  ? "bg-gradient-to-r from-indigo-500 to-fuchsia-600 text-white shadow-[0_0_40px_-10px_rgba(99,102,241,0.6)] hover:shadow-[0_0_60px_-10px_rgba(217,70,239,0.8)]"
                  : "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-[0_8px_30px_rgb(99,102,241,0.3)] hover:shadow-[0_12px_40px_rgb(168,85,247,0.4)]"
              }`}
            >
              Get Started for Free
            </Link>
            <button
              className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-bold text-lg transition-all hover:-translate-y-1 backdrop-blur-md ${
                isDark
                  ? "bg-slate-800/50 text-white border-2 border-slate-700 hover:border-indigo-500/50 hover:bg-slate-800"
                  : "bg-white text-slate-800 border-2 border-slate-200 hover:border-indigo-400 hover:bg-slate-50 shadow-md"
              }`}
            >
              Watch Demo
            </button>
          </motion.div>
        </motion.div>

        {/* Hero Image & Floating Cards */}
        <motion.div
          initial={{ opacity: 0, y: 100 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.4, ease: "easeOut" }}
          className="relative max-w-5xl mx-auto mt-20"
        >
          {/* Floating Card 1 */}
          <motion.div
            animate={{ y: [0, -15, 0] }}
            transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
            className={`absolute -top-10 -left-10 lg:-left-20 z-20 backdrop-blur-xl p-4 rounded-2xl shadow-2xl border flex items-center gap-4 hidden sm:flex ${
              isDark
                ? "bg-slate-900/80 border-slate-700"
                : "bg-white/90 border-slate-200/80 shadow-indigo-100"
            }`}
          >
            <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
              isDark ? "bg-indigo-500/20 text-indigo-400" : "bg-indigo-100 text-indigo-600"
            }`}>
              <FileText className="w-6 h-6" />
            </div>
            <div className="text-left">
              <p className={`text-xs font-semibold uppercase tracking-wider ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}>Summary Ready</p>
              <p className={`text-sm font-bold ${
                isDark ? "text-slate-100" : "text-slate-800"
              }`}>Philosophy_Notes.pdf</p>
            </div>
          </motion.div>

          {/* Floating Card 2 */}
          <motion.div
            animate={{ y: [0, 15, 0] }}
            transition={{ repeat: Infinity, duration: 5, ease: "easeInOut", delay: 1 }}
            className="absolute -bottom-10 -right-10 lg:-right-16 z-20 bg-gradient-to-r from-indigo-600 to-fuchsia-600 p-4 rounded-2xl shadow-xl flex items-center gap-3 hidden sm:flex text-white font-semibold"
          >
            <Sparkles className="w-5 h-5 text-fuchsia-200" />
            <span>Analyzing 50+ documents...</span>
          </motion.div>

          <div className={`relative rounded-3xl p-2 backdrop-blur-3xl border shadow-2xl mx-auto max-w-4xl h-[450px] ring-1 relative ${
            isDark
              ? "bg-slate-800/50 border-slate-700 shadow-[0_0_100px_rgba(0,0,0,0.8)] ring-white/10"
              : "bg-white/70 border-slate-200 shadow-[0_20px_70px_rgba(99,102,241,0.15)] ring-black/5"
          }`}>
            <RealAppMockup />
            <RealChatMockup />
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-white/10 to-transparent pointer-events-none" />
          </div>
        </motion.div>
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
      whileHover={{ y: -8, transition: { duration: 0.2 } }}
      className={`relative backdrop-blur-md rounded-3xl p-8 border shadow-xl transition-all overflow-hidden group ${className} ${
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
            Comprehensive <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-fuchsia-600">Academic Ecosystem</span>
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
            <Link to="/features" className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold hover:text-indigo-500 transition-colors mt-2">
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
            animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
            transition={{ repeat: Infinity, duration: 8, ease: "easeInOut" }}
            className="absolute top-0 right-0 w-96 h-96 bg-fuchsia-400/30 rounded-full blur-[100px] -z-10 pointer-events-none"
          />
          <motion.div
            animate={{ scale: [1, 1.5, 1], opacity: [0.2, 0.5, 0.2] }}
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
                  ? "bg-gradient-to-r from-fuchsia-500 to-indigo-500 text-white shadow-[0_0_40px_-10px_rgba(217,70,239,0.8)]"
                  : "bg-white text-indigo-700 shadow-xl hover:bg-indigo-50"
              }`}
            >
              Start Free Trial
            </Link>
            <button className={`px-10 py-4 rounded-2xl font-bold text-xl transition-colors backdrop-blur-md ${
              isDark
                ? "bg-slate-900/80 border-2 border-indigo-400/50 text-indigo-100 hover:bg-slate-800 hover:border-indigo-400"
                : "bg-indigo-800/40 border-2 border-white/40 text-white hover:bg-indigo-800/60 hover:border-white"
            }`}>
              Contact Sales
            </button>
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
    <div className={`min-h-screen font-sans selection:bg-indigo-500/30 selection:text-indigo-200 transition-colors duration-300 ${
      isDark ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-800"
    }`}>
      <Navbar />
      <Hero isDark={isDark} />
      <Features isDark={isDark} />
      <CTABanner isDark={isDark} />
      <Footer />
    </div>
  );
}
