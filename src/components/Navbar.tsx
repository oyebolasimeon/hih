"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import BrandMark from "@/components/BrandMark";

const navLinks = [
  { href: "/house-hunting", label: "House hunting" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/property-management", label: "For landlords" },
  { href: "/listings", label: "Listings" },
  { href: "/stays", label: "Stays" },
  { href: "/pricing", label: "Pricing" },
  { href: "/waitlist", label: "Waitlist" },
  { href: "/about", label: "About" },
  { href: "/blog", label: "Stories" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const isHome = pathname === "/";
  const solid = !isHome || scrolled || mobileOpen;
  const reduce = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const mobileNav = (
    <AnimatePresence>
      {mobileOpen ? (
        <>
          <motion.button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-[80] bg-navy/70 backdrop-blur-sm lg:hidden"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            onClick={() => setMobileOpen(false)}
          />
          <motion.aside
            id="site-mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            className="fixed inset-y-0 left-0 z-[90] flex h-dvh w-[min(100%,20rem)] flex-col bg-navy border-r border-white/10 shadow-xl lg:hidden"
            initial={reduce ? false : { x: "-100%" }}
            animate={{ x: 0 }}
            exit={reduce ? undefined : { x: "-100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-5">
              <div>
                <BrandMark invert href="/" size="sm" showLabel />
                <p className="mt-2 text-xs text-sand/60">Menu</p>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-2 text-sand hover:bg-white/10"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-1">
              {navLinks.map((link, i) => (
                <motion.div
                  key={link.href}
                  initial={reduce ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.03 * i }}
                >
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                      pathname === link.href
                        ? "bg-white/10 text-teal"
                        : "text-sand/90 hover:bg-white/5 hover:text-sand"
                    }`}
                  >
                    {link.label}
                  </Link>
                </motion.div>
              ))}
            </nav>
            <div className="border-t border-white/10 p-4 flex flex-col gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="site-btn site-btn-ghost w-full"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="site-btn site-btn-teal w-full"
              >
                Get started
              </Link>
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-400 ${
        solid ? "site-nav-solid" : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center px-5 sm:px-6 lg:px-8">
        <button
          type="button"
          className="relative z-[60] lg:hidden p-2 -ml-2 text-sand shrink-0 rounded-md hover:bg-white/10 transition-colors"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="site-mobile-nav"
          onClick={() => setMobileOpen((o) => !o)}
        >
          <span className="flex h-5 w-6 flex-col justify-between pointer-events-none">
            <span
              className={`block h-0.5 w-full origin-center bg-current transition duration-300 ${
                mobileOpen ? "translate-y-[9px] rotate-45" : ""
              }`}
            />
            <span
              className={`block h-0.5 w-full bg-current transition duration-300 ${
                mobileOpen ? "opacity-0 scale-x-0" : ""
              }`}
            />
            <span
              className={`block h-0.5 w-full origin-center bg-current transition duration-300 ${
                mobileOpen ? "-translate-y-[9px] -rotate-45" : ""
              }`}
            />
          </span>
        </button>

        <div className="hidden lg:block shrink-0">
          <BrandMark invert />
        </div>

        <nav className="hidden lg:flex flex-1 items-center justify-center gap-8">
          {navLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative text-sm font-medium transition-colors ${
                  active ? "text-teal" : "text-sand/75 hover:text-sand"
                }`}
              >
                {link.label}
                {active && !reduce ? (
                  <motion.span
                    layoutId="site-nav-underline"
                    className="absolute -bottom-1 left-0 right-0 h-px bg-teal"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <Link
            href="/login"
            className="text-sm font-medium text-sand/80 hover:text-sand transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="site-btn site-btn-teal !py-2.5 !px-5 text-sm"
          >
            Get started
          </Link>
        </div>

        <div className="lg:hidden ml-auto shrink-0">
          <BrandMark invert size="sm" />
        </div>
      </div>

      {mounted ? createPortal(mobileNav, document.body) : null}
    </header>
  );
}
