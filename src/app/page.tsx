"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useSpring, useTransform } from "motion/react";
import { 
  Copy, Trash2, Download, QrCode, Moon, Sun, 
  X, UploadCloud, DownloadCloud, Loader2, 
  Search, Pin, Clock, Command, Check,
  Link, Code, Mail, FileText, Flame, BarChart2,
  Menu, FileJson, Sparkles
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import Rive, { useRive, useStateMachineInput } from "@rive-app/react-canvas";
import { LogoSVG, DecorativeGridSVG } from "@/components/CustomSVGs";

// Types
type HistoryItem = {
  id: string;
  text: string;
  timestamp: number;
  pinned: boolean;
  category: { label: string; color: string; type: string };
};

type UserStats = {
  streak: number;
  lastActiveDate: string;
  copiedToday: number;
};

// --- Heuristics ---
function categorizeText(text: string) {
  if (/^https?:\/\/[^\s]+$/.test(text.trim())) return { label: "Link", color: "bg-blue-500/20 text-blue-500", type: "link" };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim())) return { label: "Email", color: "bg-purple-500/20 text-purple-500", type: "email" };
  if (/[{}[\]();]/g.test(text) || text.includes("const ") || text.includes("function ")) return { label: "Code", color: "bg-orange-500/20 text-orange-500", type: "code" };
  return { label: "Text", color: "bg-gray-500/20 text-gray-400", type: "text" };
}

function getCategoryIcon(category: any) {
  if (!category) return FileText;
  if (category.type === "link") return Link;
  if (category.type === "email") return Mail;
  if (category.type === "code") return Code;
  if (category.type === "text") return FileText;

  // Backwards compatibility with serialized icon: {}
  if (category.label === "Link") return Link;
  if (category.label === "Email") return Mail;
  if (category.label === "Code") return Code;

  return FileText;
}

const getCaretRelativeCoordinates = (element: HTMLTextAreaElement) => {
  if (typeof window === "undefined") return { x: 0, y: 0 };
  const style = window.getComputedStyle(element);
  const div = document.createElement("div");
  div.style.position = "absolute";
  div.style.visibility = "hidden";
  div.style.whiteSpace = "pre-wrap";
  div.style.wordWrap = "break-word";
  element.parentElement?.appendChild(div);
  
  const properties = [
    "direction", "boxSizing", "width", "height", "overflowX", "overflowY",
    "borderWidth", "borderStyle", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariant", "textTransform",
    "wordSpacing", "letterSpacing", "lineHeight", "textIndent", "textRendering"
  ];
  
  properties.forEach(prop => {
    (div.style as any)[prop] = (style as any)[prop];
  });
  
  div.style.left = `${element.offsetLeft}px`;
  div.style.top = `${element.offsetTop}px`;
  
  const textBeforeCaret = element.value.substring(0, element.selectionStart);
  div.textContent = textBeforeCaret;
  
  const span = document.createElement("span");
  span.textContent = element.value.substring(element.selectionStart, element.selectionStart + 1) || ".";
  div.appendChild(span);
  
  const x = span.offsetLeft + element.offsetLeft - element.scrollLeft;
  const y = span.offsetTop + element.offsetTop - element.scrollTop;
  
  element.parentElement?.removeChild(div);
  return { x, y };
};

const triggerTypingRipple = (element: HTMLTextAreaElement, color: string) => {
  if (typeof window === "undefined" || !element || !element.parentElement) return;
  try {
    const { x, y } = getCaretRelativeCoordinates(element);
    const ripple = document.createElement("div");
    ripple.style.position = "absolute";
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.style.width = "40px";
    ripple.style.height = "40px";
    ripple.style.borderRadius = "50%";
    ripple.style.pointerEvents = "none";
    ripple.style.zIndex = "1"; // Behind the text overlay but in front of editor background
    ripple.style.transform = "translate(-50%, -50%) scale(0)";
    ripple.style.background = `radial-gradient(circle, ${color} 0%, ${color}09 45%, transparent 80%)`;
    
    element.parentElement.appendChild(ripple);
    
    ripple.animate([
      { transform: "translate(-50%, -50%) scale(0)", opacity: 0.55 },
      { transform: "translate(-50%, -50%) scale(90)", opacity: 0 } // Blows out widely to cover the canvas
    ], {
      duration: 950,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)", // Ultra-smooth deceleration
      fill: "forwards"
    });
    
    setTimeout(() => {
      ripple.remove();
    }, 1100);
  } catch (e) {
    console.error("Caret ripple failed", e);
  }
};

// --- Components ---
const MagneticButton = ({ children, onClick, disabled = false, className = "" }: any) => {
  const ref = useRef<HTMLButtonElement>(null);
  const x = useSpring(0, { stiffness: 150, damping: 15, mass: 0.1 });
  const y = useSpring(0, { stiffness: 150, damping: 15, mass: 0.1 });

  const handleMouse = (e: React.MouseEvent) => {
    if (!ref.current || disabled) return;
    const { clientX, clientY } = e;
    const { height, width, left, top } = ref.current.getBoundingClientRect();
    const middleX = clientX - (left + width / 2);
    const middleY = clientY - (top + height / 2);
    x.set(middleX * 0.4);
    y.set(middleY * 0.4);
  };

  const reset = () => { x.set(0); y.set(0); };

  return (
    <motion.button
      ref={ref}
      onMouseMove={handleMouse}
      onMouseLeave={reset}
      onClick={onClick}
      disabled={disabled}
      style={{ x, y }}
      whileTap={{ scale: disabled ? 1 : 0.9 }}
      className={`relative ${className}`}
    >
      {children}
    </motion.button>
  );
};

// --- Audio Feedback Helper ---
const playCopySound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1300, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.20, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch (e) {}
};

// Custom Zero-dependency Particle Celebration Engine
const triggerParticles = (colorTheme: string) => {
  if (typeof window === "undefined") return;
  const count = 35;
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.inset = "0";
  container.style.pointerEvents = "none";
  container.style.zIndex = "9999";
  document.body.appendChild(container);

  const colors = colorTheme === "light"
    ? ["#7c3aed", "#a78bfa", "#c084fc", "#34d399", "#60a5fa"]
    : ["#a78bfa", "#d946ef", "#818cf8", "#f472b6", "#38bdf8"];

  for (let i = 0; i < count; i++) {
    const particle = document.createElement("div");
    const size = 5 + Math.random() * 8;
    const color = colors[Math.floor(Math.random() * colors.length)];
    
    particle.style.position = "absolute";
    particle.style.left = "50%";
    particle.style.top = "50%";
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;
    particle.style.backgroundColor = color;
    particle.style.borderRadius = Math.random() > 0.5 ? "50%" : "3px";
    particle.style.opacity = "0.9";
    container.appendChild(particle);

    const angle = Math.random() * Math.PI * 2;
    const velocity = 100 + Math.random() * 200;
    const destX = Math.cos(angle) * velocity;
    const destY = Math.sin(angle) * velocity + 40;

    particle.animate([
      { transform: "translate(-50%, -50%) scale(1)", opacity: 0.95 },
      { transform: `translate(calc(-50% + ${destX}px), calc(-50% + ${destY}px)) scale(0)`, opacity: 0 }
    ], {
      duration: 650 + Math.random() * 500,
      easing: "cubic-bezier(0.1, 0.8, 0.3, 1)",
      fill: "forwards"
    });
  }

  setTimeout(() => {
    container.remove();
  }, 1250);
};

const playTypeSound = (profile: "thock" | "pop") => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    if (profile === "pop") {
      // Bubble pop synth sweep
      osc.type = "sine";
      osc.frequency.setValueAtTime(320 + Math.random() * 90, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1100 + Math.random() * 200, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } else {
      // Mechanical switch click (thock)
      osc.type = "triangle";
      const pitch = 170 + Math.random() * 80;
      osc.frequency.setValueAtTime(pitch, ctx.currentTime);
      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    }
  } catch (e) {}
};

const playSuccessSound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.frequency.setValueAtTime(523.25, now); // C5
    gain1.gain.setValueAtTime(0.18, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.frequency.setValueAtTime(659.25, now + 0.06); // E5
    gain2.gain.setValueAtTime(0.18, now + 0.06);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.12);
    osc2.start(now + 0.06);
    osc2.stop(now + 0.2);
  } catch (e) {}
};

const playErrorSound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.2);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(now + 0.2);
  } catch (e) {}
};

const playSwooshSound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(750, now + 0.25);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(now + 0.25);
  } catch (e) {}
};

// Markdown simple parser helper
function renderMarkdown(md: string) {
  if (!md) return "";
  let html = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  html = html
    .replace(/^### (.*$)/gim, '<h3 class="text-base font-bold mt-4 mb-2">$1</h3>')
    .replace(/^## (.*$)/gim, '<h2 class="text-lg font-bold mt-5 mb-2.5 pb-1 border-b border-[var(--border)]">$1</h2>')
    .replace(/^# (.*$)/gim, '<h1 class="text-2xl font-bold mt-6 mb-3 pb-2 border-b border-[var(--border)]">$1</h1>')
    .replace(/\*\*(.*)\*\*/gim, '<strong>$1</strong>')
    .replace(/\*(.*)\*/gim, '<em>$1</em>')
    .replace(/`([^`]+)`/gim, '<code class="bg-[var(--border)] text-[var(--accent)] px-1.5 py-0.5 rounded font-mono text-sm">$1</code>')
    .replace(/```([\s\S]*?)```/gim, '<pre class="bg-black/80 text-zinc-100 p-4 rounded-xl font-mono text-sm overflow-x-auto my-4">$1</pre>')
    .replace(/^\> (.*$)/gim, '<blockquote class="border-l-4 border-[var(--accent)] pl-4 italic text-[var(--text-muted)] my-4">$1</blockquote>')
    .replace(/^\- (.*$)/gim, '<li class="ml-4 list-disc my-1">$1</li>')
    .replace(/^\* (.*$)/gim, '<li class="ml-4 list-disc my-1">$1</li>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/gim, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-[var(--accent)] hover:underline">$1</a>')
    .replace(/\n/g, "<br />");
  return <div className="prose dark:prose-invert max-w-none text-[var(--text)] text-sm sm:text-base leading-relaxed p-2" dangerouslySetInnerHTML={{ __html: html }} />;
}

// --- Main App ---
export default function ClipboardApp() {
  const [text, setText] = useState("");
  const [isDark, setIsDark] = useState(true);

  // Dynamic color array for typing interactive color feedback
  const NEON_COLORS = [
    "#a78bfa", // Neon Lavender
    "#d946ef", // Cyber Pink
    "#06b6d4", // Electric Cyan
    "#10b981", // Emerald Neon
    "#f59e0b", // Amber glow
    "#ef4444", // Ruby Red
    "#3b82f6", // Sapphire Blue
    "#ec4899", // Magenta Punch
  ];

  const getDynamicColor = () => {
    if (!text) return isDark ? "#d946ef" : "#7c3aed";
    const index = text.length % NEON_COLORS.length;
    return NEON_COLORS[index];
  };

  const currentColor = getDynamicColor();
  const currentGlow = `${currentColor}25`;
  const [showToast, setShowToast] = useState("");
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  
  const [syncCode, setSyncCode] = useState("");
  const [syncStatus, setSyncStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState("");
  const [syncMode, setSyncMode] = useState<"upload" | "download">("upload");
  const [inputCode, setInputCode] = useState("");

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [typingSoundsEnabled, setTypingSoundsEnabled] = useState(false);
  const [soundProfile, setSoundProfile] = useState<"thock" | "pop">("thock");
  const [editorMode, setEditorMode] = useState<"write" | "preview">("write");

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  
  const [stats, setStats] = useState<UserStats>({ streak: 1, lastActiveDate: new Date().toDateString(), copiedToday: 0 });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Mouse tracking for Arc-style glow
  const mouseX = useSpring(0, { stiffness: 50, damping: 20 });
  const mouseY = useSpring(0, { stiffness: 50, damping: 20 });

  // Rive avatar setup
  const { rive, RiveComponent } = useRive({
    src: "/teddy.riv",
    stateMachines: "State Machine 1",
    autoplay: true,
  });

  const isCheckingInput = useStateMachineInput(rive, "State Machine 1", "isChecking");
  const isHandsUpInput = useStateMachineInput(rive, "State Machine 1", "isHandsUp");
  const numCharactersInput = useStateMachineInput(rive, "State Machine 1", "numCharacters");

  useEffect(() => {
    if (numCharactersInput) {
      numCharactersInput.value = Math.min(text.length, 100);
    }
  }, [text, numCharactersInput]);

  useEffect(() => {
    if (isHandsUpInput) {
      isHandsUpInput.value = showSyncModal;
    }
  }, [showSyncModal, isHandsUpInput]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [mouseX, mouseY]);

  // Load state and URL query checking
  useEffect(() => {
    setIsMounted(true);
    
    // Check if '?code=XXXXXX' is present in URL
    const urlParams = new URLSearchParams(window.location.search);
    const urlCode = urlParams.get("code");
    if (urlCode && urlCode.length === 6) {
      setInputCode(urlCode);
      setSyncMode("download");
      setShowSyncModal(true);
      setTimeout(() => {
        downloadFromCloud(urlCode);
      }, 600);
      // Clean query params without reloading
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const savedSound = localStorage.getItem("arc_clip_sound_fx");
    if (savedSound === "false") setSoundEnabled(false);
    const savedTyping = localStorage.getItem("arc_clip_typing_sound");
    if (savedTyping === "true") setTypingSoundsEnabled(true);
    const savedProfile = localStorage.getItem("arc_clip_sound_profile");
    if (savedProfile === "pop" || savedProfile === "thock") setSoundProfile(savedProfile as any);

    const savedText = localStorage.getItem("arc_clip_draft");
    if (savedText) setText(savedText);
    
    const savedHistory = localStorage.getItem("arc_clip_history");
    if (savedHistory) {
      try { setHistory(JSON.parse(savedHistory)); } catch (e) {}
    }

    const savedStats = localStorage.getItem("arc_clip_stats");
    if (savedStats) {
      try {
        const s = JSON.parse(savedStats);
        const today = new Date().toDateString();
        if (s.lastActiveDate !== today) {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          if (s.lastActiveDate === yesterday.toDateString()) s.streak += 1;
          else s.streak = 1;
          s.copiedToday = 0;
          s.lastActiveDate = today;
        }
        setStats(s);
      } catch (e) {}
    }

    const theme = localStorage.getItem("arc_clip_theme");
    if (theme === "light") {
      setIsDark(false);
      document.documentElement.classList.remove("dark-mode");
    } else {
      document.documentElement.classList.add("dark-mode");
    }
  }, []);

  const updateStats = (copied: boolean) => {
    setStats(prev => {
      const n = { ...prev, copiedToday: prev.copiedToday + (copied ? 1 : 0) };
      localStorage.setItem("arc_clip_stats", JSON.stringify(n));
      return n;
    });
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsMobileSidebarOpen(true); // Open history panel to focus search
        setTimeout(() => searchInputRef.current?.focus(), 100);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (text.trim()) {
          openSyncModal("upload");
        }
      }
      if (e.key === "Escape") {
        if (showSyncModal) setShowSyncModal(false);
        else if (expandedId) setExpandedId(null);
        else if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
        else if (document.activeElement === searchInputRef.current) {
          setSearchQuery("");
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSyncModal, expandedId, text, isMobileSidebarOpen]);

  // Save draft
  useEffect(() => {
    if (!isMounted) return;
    const timeoutId = setTimeout(() => {
      localStorage.setItem("arc_clip_draft", text);
      if (text.trim().length > 2) {
        setHistory(prev => {
          if (prev.length > 0 && prev[0].text === text) return prev;
          const cat = categorizeText(text);
          const newItem = { id: Date.now().toString(), text, timestamp: Date.now(), pinned: false, category: cat };
          const newHistory = [newItem, ...prev].slice(0, 50);
          localStorage.setItem("arc_clip_history", JSON.stringify(newHistory));
          return newHistory;
        });
      }
    }, 1500);
    return () => clearTimeout(timeoutId);
  }, [text, isMounted]);

  const toggleTheme = () => {
    setIsDark(!isDark);
    if (!isDark) {
      document.documentElement.classList.add("dark-mode");
      localStorage.setItem("arc_clip_theme", "dark");
    } else {
      document.documentElement.classList.remove("dark-mode");
      localStorage.setItem("arc_clip_theme", "light");
    }
  };

  const toggleSound = () => {
    setSoundEnabled(prev => {
      localStorage.setItem("arc_clip_sound_fx", String(!prev));
      return !prev;
    });
  };

  const toggleTyping = () => {
    setTypingSoundsEnabled(prev => {
      localStorage.setItem("arc_clip_typing_sound", String(!prev));
      return !prev;
    });
  };

  const toggleSoundProfile = (profile: "thock" | "pop") => {
    setSoundProfile(profile);
    localStorage.setItem("arc_clip_sound_profile", profile);
    if (soundEnabled) playTypeSound(profile);
  };

  // Text formatter actions
  const formatText = (action: string) => {
    if (!text) return;
    let newText = text;
    try {
      switch (action) {
        case "json_pretty":
          newText = JSON.stringify(JSON.parse(text), null, 2);
          showNotification("JSON Formatted");
          break;
        case "json_minify":
          newText = JSON.stringify(JSON.parse(text));
          showNotification("JSON Minified");
          break;
        case "upper":
          newText = text.toUpperCase();
          showNotification("Converted to UPPERCASE");
          break;
        case "lower":
          newText = text.toLowerCase();
          showNotification("Converted to lowercase");
          break;
        case "title":
          newText = text.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
          showNotification("Converted to Title Case");
          break;
        case "clean":
          newText = text.split("\n").map(l => l.trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
          showNotification("Text Cleaned");
          break;
        case "base64_encode":
          newText = btoa(unescape(encodeURIComponent(text)));
          showNotification("Encoded to Base64");
          break;
        case "base64_decode":
          newText = decodeURIComponent(escape(atob(text)));
          showNotification("Decoded from Base64");
          break;
        case "url_encode":
          newText = encodeURIComponent(text);
          showNotification("URL Encoded");
          break;
        case "url_decode":
          newText = decodeURIComponent(text);
          showNotification("URL Decoded");
          break;
      }
      setText(newText);
      triggerParticles(isDark ? "dark" : "light");
      if (soundEnabled) playCopySound();
    } catch (e) {
      showNotification("Operation failed: Invalid format");
      if (soundEnabled) playErrorSound();
    }
  };

  const showNotification = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => setShowToast(""), 2000);
  };

  const triggerCelebration = () => {
    triggerParticles(isDark ? "dark" : "light");
    // A tiny visual cue to trigger dopamine
    const spark = document.createElement("div");
    spark.className = "fixed top-1/2 left-1/2 w-32 h-32 -mt-16 -ml-16 rounded-full bg-[var(--accent)] pointer-events-none z-50 animate-ping opacity-50";
    document.body.appendChild(spark);
    setTimeout(() => document.body.removeChild(spark), 1000);
  };

  const copyToClipboard = (content: string, skipCelebration = false) => {
    if (!content) return;
    navigator.clipboard.writeText(content);
    showNotification("Copied to Clipboard");
    updateStats(true);
    if (soundEnabled) playCopySound();
    if (!skipCelebration) triggerCelebration();
  };

  const togglePin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHistory(prev => {
      const updated = prev.map(item => item.id === id ? { ...item, pinned: !item.pinned } : item);
      localStorage.setItem("arc_clip_history", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHistory(prev => {
      const updated = prev.filter(item => item.id !== id);
      localStorage.setItem("arc_clip_history", JSON.stringify(updated));
      return updated;
    });
  };

  const loadHistoryItem = (content: string) => {
    setText(content);
    showNotification("Draft loaded");
    setExpandedId(null);
    setIsMobileSidebarOpen(false); // Close mobile drawer when selection loads
    setEditorMode("write");
    textareaRef.current?.focus();
  };

  const clearText = () => {
    setText("");
    textareaRef.current?.focus();
  };

  const openSyncModal = (mode: "upload" | "download") => {
    setSyncMode(mode);
    setSyncStatus("idle");
    setSyncCode("");
    setSyncMessage("");
    setInputCode("");
    setShowSyncModal(true);
  };

  const uploadToCloud = async () => {
    if (!text) return;
    setSyncStatus("loading");
    setSyncMessage("");
    if (soundEnabled) playSwooshSound();
    try {
      const res = await fetch("/api/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const data = await res.json();
      if (res.ok) {
        setSyncCode(data.code);
        setSyncStatus("success");
        triggerParticles(isDark ? "dark" : "light");
        if (soundEnabled) playSuccessSound();
      } else throw new Error(data.error);
    } catch (err: any) {
      setSyncStatus("error");
      setSyncMessage(err.message);
      if (soundEnabled) playErrorSound();
    }
  };

  const downloadFromCloud = async (codeOverride?: string) => {
    const codeToUse = codeOverride || inputCode;
    if (!codeToUse || codeToUse.length !== 6) return;
    setSyncStatus("loading");
    setSyncMessage("");
    try {
      const res = await fetch(`/api/share/${codeToUse}`);
      const data = await res.json();
      if (res.ok) {
        setText(data.text);
        setSyncStatus("success");
        triggerCelebration();
        showNotification("Payload Synchronized!");
        if (soundEnabled) playSuccessSound();
        setTimeout(() => { 
          setShowSyncModal(false); 
          setSyncStatus("idle"); 
          setInputCode(""); 
        }, 1000);
      } else {
        throw new Error(data.error);
      }
    } catch (err: any) {
      setSyncStatus("error");
      setSyncMessage(err.message);
      if (soundEnabled) playErrorSound();
    }
  };

  const filteredHistory = history.filter(item => item.text.toLowerCase().includes(searchQuery.toLowerCase())).sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return b.timestamp - a.timestamp;
  });

  if (!isMounted) return null;

  return (
    <div 
      className="flex h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)] font-sans relative"
      style={{
        "--dot-color": currentColor,
        "--accent": currentColor,
        "--accent-glow": currentGlow
      } as React.CSSProperties}
    >
      
      {/* Ambient Arc Glows */}
      <div className="ambient-bg">
        <div className="ambient-orb orb-1"></div>
        <div className="ambient-orb orb-2"></div>
        <div className="ambient-orb orb-3"></div>
        <DecorativeGridSVG />
      </div>

      {/* Dynamic Cursor Tracker */}
      <motion.div 
        className="fixed w-96 h-96 rounded-full pointer-events-none z-[-1] hidden md:block"
        style={{
          x: mouseX, y: mouseY, translateX: "-50%", translateY: "-50%",
          background: "radial-gradient(circle, var(--accent-glow) 0%, transparent 60%)",
        }}
      />

      {/* Mobile Drawer Backdrop overlay */}
      {isMobileSidebarOpen && (
        <div 
          onClick={() => setIsMobileSidebarOpen(false)} 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-30 md:hidden"
        />
      )}

      {/* Glass Sidebar */}
      <div className={`w-80 flex-shrink-0 border-r border-[var(--border)] glass-panel rounded-none flex flex-col fixed md:relative inset-y-0 left-0 z-40 m-0 md:m-2 md:mr-0 rounded-none md:rounded-l-2xl shadow-2xl md:shadow-none border-y border-l transition-transform duration-300 md:translate-x-0 ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="p-5 border-b border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoSVG className="w-6 h-6" />
            Clipboard
          </div>
          <div className="flex items-center gap-1">
            <MagneticButton onClick={toggleTheme} className="text-[var(--text-muted)] hover:text-[var(--text)] p-1.5 rounded-lg">
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </MagneticButton>
            <button 
              onClick={() => setIsMobileSidebarOpen(false)} 
              className="p-1.5 rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] md:hidden transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Interactive Rive Avatar */}
        <div className="h-32 border-b border-[var(--border)] relative bg-[var(--surface)]/20 overflow-hidden flex items-center justify-center">
          <div className="w-28 h-28 pointer-events-none">
            <RiveComponent />
          </div>
        </div>

        {/* Stats Dashboard */}
        <div className="p-4 border-b border-[var(--border)] bg-[var(--surface)]/50 flex justify-around text-center">
          <div>
            <div className="flex items-center justify-center gap-1 text-[var(--accent)] mb-1">
              <Flame size={14} className="fill-[var(--accent)]" />
              <span className="font-bold">{stats.streak}</span>
            </div>
            <div className="text-[0.65rem] text-[var(--text-muted)] uppercase tracking-wider font-semibold">Day Streak</div>
          </div>
          <div className="w-px bg-[var(--border)]"></div>
          <div>
            <div className="flex items-center justify-center gap-1 text-[var(--text)] mb-1">
              <BarChart2 size={14} />
              <span className="font-bold">{stats.copiedToday}</span>
            </div>
            <div className="text-[0.65rem] text-[var(--text-muted)] uppercase tracking-wider font-semibold">Copied Today</div>
          </div>
        </div>

        {/* Interactive Clipboard Activity Grid */}
        <div className="p-4 border-b border-[var(--border)] bg-[var(--surface)]/20 text-xs">
          <div className="text-[0.65rem] text-[var(--text-muted)] uppercase tracking-wider font-bold mb-2 flex items-center justify-between">
            <span>Clipboard Activity</span>
            <span className="text-[10px] text-[var(--accent)] font-semibold lowercase">live feedback</span>
          </div>
          <div className="flex items-center gap-1.5 justify-center py-1">
            {Array.from({ length: 14 }).map((_, idx) => {
              const isToday = idx === 13;
              const hasActivity = isToday ? stats.copiedToday > 0 : (idx % 3 === 0 || idx % 5 === 0);
              const intensity = hasActivity ? (isToday ? Math.min(stats.copiedToday, 4) : ((idx * 7) % 3) + 1) : 0;
              
              let bgClass = "bg-[var(--border)]";
              let glowStyle = {};
              if (intensity === 1) {
                bgClass = "bg-[var(--accent)]/30";
              } else if (intensity === 2) {
                bgClass = "bg-[var(--accent)]/60";
              } else if (intensity >= 3) {
                bgClass = "bg-[var(--accent)]";
                glowStyle = { boxShadow: "0 0 8px var(--accent)" };
              }
              
              return (
                <div 
                  key={idx}
                  style={glowStyle}
                  className={`w-3.5 h-3.5 rounded-sm transition-all duration-300 ${bgClass} ${isToday ? "animate-pulse border border-white/20" : ""}`}
                  title={isToday ? `Today: ${stats.copiedToday} clips` : "Past activity active"}
                />
              );
            })}
          </div>
        </div>

        <div className="p-4 border-b border-[var(--border)]">
          <div className="relative flex items-center group">
            <Search size={16} className="absolute left-3 text-[var(--text-muted)] group-focus-within:text-[var(--accent)] transition-colors" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search history..."
              className="w-full linear-input rounded-lg py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-glow)]"
            />
            <div className="absolute right-3 flex gap-1 pointer-events-none opacity-50 group-focus-within:opacity-0 transition-opacity">
              <kbd>⌘K</kbd>
            </div>
          </div>
        </div>

        {/* History Items list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
          <AnimatePresence>
            {filteredHistory.map(item => {
              const isExpanded = expandedId === item.id;
              const Icon = getCategoryIcon(item.category);
              return (
                <motion.div 
                  layout
                  key={item.id}
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                  className={`group relative p-3 rounded-xl cursor-pointer transition-all border ${isExpanded ? 'bg-[var(--surface)] border-[var(--border-hover)] shadow-lg' : 'bg-transparent border-transparent hover:bg-[var(--surface)] hover:border-[var(--border)]'}`}
                >
                  <motion.div layout className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className={`p-1 rounded-md ${item.category?.color || 'bg-gray-500/20 text-gray-400'}`}>
                        <Icon size={12} />
                      </div>
                      <div className="text-[0.65rem] text-[var(--text-muted)] font-mono">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={(e) => togglePin(item.id, e)} className={`p-1 rounded-md hover:bg-[var(--border)] transition-colors ${item.pinned ? 'text-[var(--accent)] opacity-100' : 'text-[var(--text-muted)] opacity-0 group-hover:opacity-100'}`}>
                        <Pin size={14} className={item.pinned ? "fill-current" : ""} />
                      </button>
                    </div>
                  </motion.div>
                  
                  <motion.div layout className={`text-sm text-[var(--text)] ${isExpanded ? '' : 'line-clamp-2'} mb-2`}>
                    {item.text}
                  </motion.div>

                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex justify-between items-center mt-3 pt-3 border-t border-[var(--border)]">
                        <span className="text-xs text-[var(--text-muted)]">{item.text.split(' ').length} words</span>
                        <div className="flex gap-2">
                          <MagneticButton onClick={(e: any) => deleteHistoryItem(item.id, e)} className="p-1.5 rounded-md hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 transition-colors">
                            <Trash2 size={14} />
                          </MagneticButton>
                          <MagneticButton onClick={(e: any) => { e.stopPropagation(); loadHistoryItem(item.text); }} className="p-1.5 rounded-md hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                            <Download size={14} />
                          </MagneticButton>
                          <MagneticButton onClick={(e: any) => { e.stopPropagation(); copyToClipboard(item.text); }} className="p-1.5 px-3 rounded-md bg-[var(--accent)]/10 hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white transition-colors text-xs font-semibold flex items-center gap-1">
                            <Copy size={12} /> Copy
                          </MagneticButton>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Preferences Toggles */}
        <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)]/10 text-xs space-y-3">
          <div className="text-[0.65rem] text-[var(--text-muted)] uppercase tracking-wider font-bold mb-1">Preferences</div>
          <div className="flex items-center justify-between text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">Sound FX</span>
            <button 
              onClick={toggleSound}
              className={`w-8 h-4 rounded-full transition-colors relative flex items-center ${soundEnabled ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'}`}
            >
              <span className={`w-3.5 h-3.5 rounded-full bg-white absolute transition-all shadow-sm ${soundEnabled ? 'left-4' : 'left-0.5'}`} />
            </button>
          </div>
          
          <div className="flex flex-col gap-1.5 text-[var(--text-muted)]">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[var(--text)]">Typing click sound</span>
              {typingSoundsEnabled && (
                <svg className="w-8 h-3.5 flex gap-0.5 items-end" viewBox="0 0 24 12" fill="currentColor">
                  <rect className="soundwave-bar w-1 fill-[var(--accent)]" x="0" y="2" width="2" height="10" rx="1" />
                  <rect className="soundwave-bar w-1 fill-[var(--accent)]" x="5" y="0" width="2" height="12" rx="1" />
                  <rect className="soundwave-bar w-1 fill-[var(--accent)]" x="10" y="4" width="2" height="8" rx="1" />
                  <rect className="soundwave-bar w-1 fill-[var(--accent)]" x="15" y="1" width="2" height="11" rx="1" />
                  <rect className="soundwave-bar w-1 fill-[var(--accent)]" x="20" y="3" width="2" height="9" rx="1" />
                </svg>
              )}
            </div>
            <div className="flex gap-2">
              <button 
                onClick={toggleTyping}
                className={`w-8 h-4 rounded-full transition-colors relative flex items-center self-center ${typingSoundsEnabled ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'}`}
              >
                <span className={`w-3.5 h-3.5 rounded-full bg-white absolute transition-all shadow-sm ${typingSoundsEnabled ? 'left-4' : 'left-0.5'}`} />
              </button>
              {typingSoundsEnabled && (
                <div className="flex bg-[var(--border)] p-0.5 rounded-md text-[0.65rem] ml-auto font-semibold shadow-inner">
                  <button 
                    onClick={() => toggleSoundProfile("thock")} 
                    className={`px-2 py-0.5 rounded transition-all ${soundProfile === "thock" ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--text-muted)]"}`}
                  >
                    Thock
                  </button>
                  <button 
                    onClick={() => toggleSoundProfile("pop")} 
                    className={`px-2 py-0.5 rounded transition-all ${soundProfile === "pop" ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--text-muted)]"}`}
                  >
                    Pop
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Text Analytics */}
        <div className="p-4 border-t border-[var(--border)] bg-[var(--surface)]/20 text-xs space-y-2">
          <div className="text-[0.65rem] text-[var(--text-muted)] uppercase tracking-wider font-bold mb-2">Live Analysis</div>
          <div className="grid grid-cols-2 gap-2 text-[var(--text-muted)]">
            <div className="bg-[var(--surface)] p-2 rounded-lg border border-[var(--border)]">
              <span className="block font-semibold text-[var(--text)]">{text.length}</span>
              Characters
            </div>
            <div className="bg-[var(--surface)] p-2 rounded-lg border border-[var(--border)]">
              <span className="block font-semibold text-[var(--text)]">{text.trim() ? text.trim().split(/\s+/).length : 0}</span>
              Words
            </div>
            <div className="bg-[var(--surface)] p-2 rounded-lg border border-[var(--border)]">
              <span className="block font-semibold text-[var(--text)]">{text.split(/\n+/).filter(Boolean).length}</span>
              Paragraphs
            </div>
            <div className="bg-[var(--surface)] p-2 rounded-lg border border-[var(--border)]">
              <span className="block font-semibold text-[var(--text)]">{Math.ceil((text.trim() ? text.trim().split(/\s+/).length : 0) / 200)} min</span>
              Read Time
            </div>
          </div>
        </div>

        {/* Keyboard Shortcuts */}
        <div className="p-3 border-t border-[var(--border)] bg-[var(--surface)]/50 flex justify-between text-[0.65rem] text-[var(--text-muted)]">
          <span>Search: <kbd className="text-[0.65rem]">⌘K</kbd></span>
          <span>Share: <kbd className="text-[0.65rem]">⌘S</kbd></span>
          <span>Close: <kbd className="text-[0.65rem]">Esc</kbd></span>
        </div>
      </div>

      {/* Main Editor */}
      <div className="flex-1 flex flex-col min-w-0 glass-panel m-2 ml-0 sm:ml-2 rounded-r-2xl sm:rounded-2xl relative overflow-hidden">
        <div className="h-16 border-b border-[var(--border)] flex items-center justify-between px-6 z-10 bg-[var(--surface)]/50 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 -ml-2 rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] md:hidden transition-all"
            >
              <Menu size={20} />
            </button>
            <MagneticButton onClick={() => copyToClipboard(text)} disabled={!text} className="p-2 rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-30 transition-all">
              <Copy size={18} />
            </MagneticButton>
            <MagneticButton onClick={clearText} disabled={!text} className="p-2 rounded-lg hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 disabled:opacity-30 transition-all">
              <Trash2 size={18} />
            </MagneticButton>
          </div>

          {/* Segmented Write vs Preview tabs */}
          <div className="flex bg-[var(--border)] p-0.5 rounded-lg text-xs font-semibold">
            <button 
              onClick={() => setEditorMode("write")} 
              className={`px-3 py-1.5 rounded-md transition-all ${editorMode === "write" ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
            >
              Write
            </button>
            <button 
              onClick={() => setEditorMode("preview")} 
              className={`px-3 py-1.5 rounded-md transition-all ${editorMode === "preview" ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
            >
              Preview
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--text-muted)] font-mono hidden sm:inline mr-2">
              {text.length} chars
            </span>
            <MagneticButton
              onClick={() => openSyncModal("upload")}
              disabled={!text}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold btn-glow disabled:opacity-40 transition-all"
            >
              <UploadCloud size={16} /> Share
            </MagneticButton>
            <MagneticButton
              onClick={() => openSyncModal("download")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--border)] transition-all"
            >
              <DownloadCloud size={16} /> Receive
            </MagneticButton>
          </div>
        </div>

        <div className="flex-1 p-8 sm:p-12 md:p-20 z-10 overflow-y-auto relative dot-grid-bg">
          {editorMode === "write" ? (
            <>
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (typingSoundsEnabled) playTypeSound(soundProfile);
                  triggerTypingRipple(e.target, currentColor);
                }}
                onFocus={() => {
                  if (isCheckingInput) {
                    isCheckingInput.value = true;
                  }
                }}
                onBlur={() => {
                  if (isCheckingInput) {
                    isCheckingInput.value = false;
                  }
                }}
                placeholder="Capture your thoughts..."
                className="editor-canvas"
                autoFocus
              />
              
              {/* Context-Aware Formatters Toolbar */}
              {text.trim() && (
                <div className="fixed bottom-10 left-1/2 -translate-x-1/2 md:absolute md:bottom-8 flex items-center gap-1 p-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md shadow-2xl z-20 scale-90 sm:scale-100 transition-all">
                  {(text.trim().startsWith("{") && text.trim().endsWith("}")) || (text.trim().startsWith("[") && text.trim().endsWith("]")) ? (
                    <>
                      <button onClick={() => formatText("json_pretty")} className="px-2.5 py-1.5 text-xs font-semibold rounded-lg hover:bg-[var(--border)] transition-colors text-[var(--accent)] flex items-center gap-1">
                        <FileJson size={12} /> Format
                      </button>
                      <button onClick={() => formatText("json_minify")} className="px-2.5 py-1.5 text-xs font-semibold rounded-lg hover:bg-[var(--border)] transition-colors text-[var(--text-muted)]">
                        Minify
                      </button>
                      <div className="w-px h-4 bg-[var(--border)]"></div>
                    </>
                  ) : null}
                  
                  <button onClick={() => formatText("base64_encode")} title="Base64 Encode" className="px-2 py-1.5 text-xs font-medium rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                    B64 En
                  </button>
                  <button onClick={() => formatText("base64_decode")} title="Base64 Decode" className="px-2 py-1.5 text-xs font-medium rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                    B64 De
                  </button>
                  <div className="w-px h-4 bg-[var(--border)]"></div>
                  
                  <button onClick={() => formatText("upper")} className="px-2 py-1.5 text-xs font-medium rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                    UP
                  </button>
                  <button onClick={() => formatText("lower")} className="px-2 py-1.5 text-xs font-medium rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                    lo
                  </button>
                  <button onClick={() => formatText("title")} className="px-2 py-1.5 text-xs font-medium rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors">
                    Aa
                  </button>
                  <div className="w-px h-4 bg-[var(--border)]"></div>
                  
                  <button onClick={() => formatText("clean")} title="Clean Text Spaces" className="px-2.5 py-1.5 text-xs font-semibold rounded-lg hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors flex items-center gap-1">
                    <Sparkles size={12} /> Clean
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="w-full h-full max-w-4xl mx-auto overflow-y-auto">
              {renderMarkdown(text)}
            </div>
          )}
        </div>
      </div>

      {/* Premium Toast */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.9 }}
            transition={{ type: "spring", damping: 20 }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full glass-panel border border-[var(--border)] shadow-[0_10px_40px_rgba(0,0,0,0.2)] flex items-center gap-3 font-medium text-[var(--text)]"
          >
            <div className="w-6 h-6 rounded-full bg-[var(--accent)] flex items-center justify-center text-white">
              <Check size={14} />
            </div>
            {showToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Arc-style Command Palette Modal */}
      <AnimatePresence>
        {showSyncModal && (
          <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh] px-4 command-palette-backdrop">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="w-full max-w-lg glass-panel overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.3)] flex flex-col"
            >
              <div className="p-4 border-b border-[var(--border)] flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium text-sm text-[var(--text-muted)]">
                  {syncMode === "upload" ? <UploadCloud size={16} /> : <DownloadCloud size={16} />}
                  {syncMode === "upload" ? "Share to Cloud Vault" : "Retrieve from Cloud Vault"}
                </div>
                <button onClick={() => setShowSyncModal(false)} className="p-1.5 rounded-md hover:bg-[var(--border)] text-[var(--text-muted)] transition-colors">
                  <X size={16} />
                </button>
              </div>

              <div className="p-8">
                {syncMode === "upload" && (
                  <div className="flex flex-col items-center">
                    {!syncCode && syncStatus !== "success" ? (
                      <>
                        <p className="text-[var(--text-muted)] text-center mb-8">
                          Generate a secure 6-digit code. This clip will self-destruct in 2 hours.
                        </p>
                        <MagneticButton
                          onClick={uploadToCloud}
                          disabled={syncStatus === "loading"}
                          className="w-full py-4 rounded-xl btn-glow font-semibold flex items-center justify-center gap-2 transition-all"
                        >
                          {syncStatus === "loading" ? <Loader2 size={20} className="animate-spin" /> : "Generate Secure Code"}
                        </MagneticButton>
                      </>
                    ) : (
                      <>
                        <div className="text-6xl font-mono font-bold tracking-[0.2em] mb-4 text-center bg-clip-text text-transparent bg-gradient-to-r from-[var(--text)] to-[var(--accent)] font-semibold">
                          {syncCode}
                        </div>
                        
                        {/* Dynamic Interactive QR Code */}
                        <div className="flex flex-col items-center mb-8 p-4 rounded-2xl bg-white border border-[var(--border)] shadow-inner">
                          <QRCodeCanvas
                            value={`${window.location.origin}/?code=${syncCode}`}
                            size={160}
                            bgColor={"#ffffff"}
                            fgColor={"#1d1d1f"}
                            level={"H"}
                            includeMargin={false}
                          />
                          <div className="text-[0.65rem] text-zinc-500 mt-2 flex items-center gap-1 font-semibold">
                            <Link size={10} /> Scan to fetch instantly
                          </div>
                        </div>

                        <MagneticButton
                          onClick={() => copyToClipboard(syncCode)}
                          className="w-full py-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] font-semibold flex items-center justify-center gap-2 hover:bg-[var(--border)] transition-colors"
                        >
                          <Copy size={18} /> Copy Sync Code
                        </MagneticButton>
                      </>
                    )}
                  </div>
                )}

                {syncMode === "download" && (
                  <div className="flex flex-col items-center">
                    <input
                      type="text"
                      maxLength={6}
                      value={inputCode}
                      onChange={(e) => setInputCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="------"
                      autoFocus
                      className="w-full text-center text-5xl tracking-[0.3em] font-mono p-6 rounded-2xl linear-input mb-8"
                    />
                    <MagneticButton
                      onClick={() => downloadFromCloud()}
                      disabled={inputCode.length !== 6 || syncStatus === "loading"}
                      className="w-full py-4 rounded-xl btn-glow font-semibold flex items-center justify-center gap-2 disabled:opacity-40 transition-all"
                    >
                      {syncStatus === "loading" ? <Loader2 size={20} className="animate-spin" /> : "Unlock Payload"}
                    </MagneticButton>
                  </div>
                )}

                {syncStatus === "error" && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 p-4 rounded-xl bg-red-500/10 text-red-500 font-medium text-center border border-red-500/20">
                    {syncMessage}
                  </motion.div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
