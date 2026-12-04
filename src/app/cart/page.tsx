"use client";

import { CartView } from "../../components/CartView";
import { useCommerce } from "../../query/provider-context";

export default function CartPage() {
  const { info } = useCommerce();
  return (
    <div className="page">
      <div className="section-head">
        <h1>Your cart</h1>
        <p className="muted">
          Served by <strong className={`ink-${info.accent}`}>{info.label}</strong>. Quantity changes go through the same contract, and stock errors read the same on
          both backends.
        </p>
      </div>
      <CartView />
    </div>
  );
}
