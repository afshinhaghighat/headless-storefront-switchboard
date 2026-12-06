"use client";

import Link from "next/link";
import { formatMoney } from "../commerce";
import { useCart } from "../query/hooks";
import { useCommerce } from "../query/provider-context";
import { Artwork } from "./Artwork";
import { ErrorNotice } from "./ErrorNotice";
import { colorFor } from "./swatches";
import { Minus, Plus } from "lucide-react";

export function CartView() {
  const { info } = useCommerce();
  const cart = useCart();
  const data = cart.data;

  if (cart.status === "error" && !data) {
    return <ErrorNotice error={cart.error} onRetry={cart.refetch} />;
  }
  if (!data) {
    return (
      <div className="cart-layout" aria-busy>
        <div className="cart-lines">
          <div className="cart-line skeleton" />
          <div className="cart-line skeleton" />
        </div>
      </div>
    );
  }

  const busyLine = cart.pending && cart.pending.type !== "add" ? cart.pending.lineId : null;

  return (
    <div className="cart-layout" data-testid="cart-view" data-provider={info.id}>
      <div className="cart-lines">
        {cart.failure && (
          <ErrorNotice error={cart.failure.error} onRetry={() => void cart.retry()} onDismiss={cart.dismiss} busy={Boolean(cart.pending)} />
        )}
        {data.lines.length === 0 ? (
          <div className="empty" data-testid="cart-empty">
            <p className="empty-title">Your {info.label} cart is empty.</p>
            <p className="muted">Each backend keeps its own cart. Switch the cable to see the other one.</p>
            <Link href="/" className="btn btn-primary">
              Browse the goods
            </Link>
          </div>
        ) : (
          <ul className="lines">
            {data.lines.map((line) => (
              <li key={line.id} className={`cart-line${busyLine === line.id ? " busy" : ""}`} data-testid="cart-line">
                <Link href={`/products/${line.productHandle}/`} className="cart-line-art">
                  <Artwork kind={line.artwork} color={colorFor(line.options, line.artwork)} pattern={line.options.Ruling} title={line.productTitle} />
                </Link>
                <div className="cart-line-info">
                  <Link href={`/products/${line.productHandle}/`} className="cart-line-title">
                    {line.productTitle}
                  </Link>
                  <span className="muted">{line.variantTitle}</span>
                  <span className="muted small">{formatMoney(line.unitPrice)} each</span>
                </div>
                <div className="stepper" aria-label={`Quantity of ${line.productTitle}`}>
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      void cart.run(
                        line.quantity <= 1
                          ? { type: "remove", lineId: line.id, label: line.productTitle }
                          : { type: "update", lineId: line.id, quantity: line.quantity - 1, label: line.productTitle },
                      )
                    }
                    disabled={Boolean(cart.pending)}
                    data-testid="line-decrease"
                  >
                    <Minus size={16} aria-hidden />
                  </button>
                  <output data-testid="line-qty">{line.quantity}</output>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => void cart.run({ type: "update", lineId: line.id, quantity: line.quantity + 1, label: line.productTitle })}
                    disabled={Boolean(cart.pending) || line.quantity >= 99}
                    data-testid="line-increase"
                  >
                    <Plus size={16} aria-hidden />
                  </button>
                </div>
                <span className="cart-line-total" data-testid="line-total">
                  {formatMoney(line.lineTotal)}
                </span>
                <button
                  type="button"
                  className="btn-link remove"
                  onClick={() => void cart.run({ type: "remove", lineId: line.id, label: line.productTitle })}
                  disabled={Boolean(cart.pending)}
                  data-testid="line-remove"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside className="cart-summary">
        <h2>Summary</h2>
        <dl>
          <div>
            <dt>Items</dt>
            <dd data-testid="cart-items">{data.itemCount}</dd>
          </div>
          <div className="total">
            <dt>Subtotal</dt>
            <dd data-testid="cart-subtotal">{formatMoney(data.subtotal)}</dd>
          </div>
        </dl>
        <button type="button" className="btn btn-primary btn-block" disabled title="Checkout is out of scope for this demo">
          Checkout (demo)
        </button>
        <p className="muted small">
          Cart <code>{data.id}</code> lives on <strong>{info.label}</strong>.
        </p>
      </aside>
    </div>
  );
}
