"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SHOP_NAME } from "../fixtures/seed";
import { useCart } from "../query/hooks";
import { Switchboard } from "./Switchboard";

const nav = [
  { href: "/", label: "Shop" },
  { href: "/how-it-works/", label: "How it works" },
  { href: "/case-study/", label: "Case study" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const cart = useCart();
  const count = cart.data?.itemCount ?? 0;
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label={`${SHOP_NAME} home`}>
          <span className="brand-mark" aria-hidden>
            <svg viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" fill="var(--brass)" />
              <path d="M6 19c3-4 6-4 10 0s7 4 10 0" stroke="var(--walnut)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              <path d="M6 13c3-4 6-4 10 0s7 4 10 0" stroke="var(--walnut)" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity=".55" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name">Tidewater</span>
            <span className="brand-sub">Supply Co.</span>
          </span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        <Switchboard compact />
        <Link href="/cart/" className="cart-link" data-testid="cart-link">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M5 8h14l-1.4 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span className="sr-only">Cart, </span>
          <span className="cart-count" data-testid="cart-count">
            {count}
          </span>
        </Link>
      </div>
    </header>
  );
}
