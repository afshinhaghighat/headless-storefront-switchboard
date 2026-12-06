"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Product, Variant } from "../commerce";
import { useCart, useProduct } from "../query/hooks";
import { useCommerce } from "../query/provider-context";
import { Artwork } from "./Artwork";
import { ErrorNotice } from "./ErrorNotice";
import { Price } from "./Price";
import { StockBadge } from "./StockBadge";
import { colorFor, swatch } from "./swatches";
import { ArrowLeft, ArrowRight, Minus, Plus } from "lucide-react";

type Selection = Record<string, string>;

function matches(variant: Variant, selection: Selection) {
  return Object.entries(selection).every(([name, value]) => variant.options[name] === value);
}

function initialSelection(product: Product): Selection {
  const first = product.variants.find((variant) => variant.purchasable) ?? product.variants[0];
  return { ...first.options };
}

type ValueState = "available" | "sold_out" | "not_offered";

/**
 * Picking a value that isn't made with the current choices jumps to the
 * closest variant that has it, preferring one you can buy.
 */
function selectValue(product: Product, selection: Selection, option: string, value: string): Selection {
  const next = { ...selection, [option]: value };
  if (product.variants.some((variant) => matches(variant, next))) return next;
  const withValue = product.variants.filter((variant) => variant.options[option] === value);
  const best = withValue.find((variant) => variant.purchasable) ?? withValue[0];
  return best ? { ...best.options } : next;
}

function valueState(product: Product, selection: Selection, option: string, value: string): ValueState {
  const candidate = product.variants.find((variant) => matches(variant, { ...selection, [option]: value }));
  if (candidate) return candidate.purchasable ? "available" : "sold_out";
  return "not_offered";
}

export function ProductView({ handle }: { handle: string }) {
  const { info } = useCommerce();
  const product = useProduct(handle);
  const cart = useCart();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const data = product.data;
  useEffect(() => {
    if (data && (!selection || !Object.keys(selection).every((key) => data.options.some((option) => option.name === key)))) {
      setSelection(initialSelection(data));
    }
  }, [data, selection]);

  const variant = useMemo(
    () => (data && selection ? (data.variants.find((candidate) => matches(candidate, selection)) ?? null) : null),
    [data, selection],
  );

  useEffect(() => setAdded(false), [variant?.id, info.id]);

  if (product.status === "error" && !data) {
    return (
      <div className="page-narrow">
        <ErrorNotice error={product.error} onRetry={product.refetch} />
        <Link href="/" className="btn-link">
          <ArrowLeft size={16} aria-hidden /> Back to the shop
        </Link>
      </div>
    );
  }

  if (!data || !selection) {
    return (
      <div className="product-layout" aria-busy>
        <div className="product-stage skeleton" />
        <div className="product-info">
          <span className="skeleton-line short" />
          <span className="skeleton-line tall" />
          <span className="skeleton-line" />
          <span className="skeleton-line" />
        </div>
      </div>
    );
  }

  const addToCart = async () => {
    if (!variant) return;
    setAdded(false);
    const ok = await cart.run({ type: "add", variantId: variant.id, quantity, label: `${data.title} · ${variant.title}` });
    if (ok) setAdded(true);
  };

  const busy = cart.pending?.type === "add";
  const cartFailure = cart.failure?.action.type === "add" ? cart.failure : null;

  return (
    <article className="product-layout" data-testid="product-view" data-provider={info.id}>
      <div className="product-stage">
        <Artwork
          kind={data.artwork}
          color={colorFor(variant?.options ?? selection, data.artwork)}
          pattern={selection.Ruling}
          className="product-art"
          title={`${data.title}${variant ? `, ${variant.title}` : ""}`}
        />
        <span className={`stage-provider stage-${info.accent}`}>via {info.label}</span>
      </div>
      <div className="product-info">
        <Link href="/" className="crumb">
          <ArrowLeft size={14} aria-hidden /> All goods
        </Link>
        <span className="product-vendor">{data.vendor}</span>
        <h1 className="product-title" data-testid="product-title">
          {data.title}
        </h1>
        <div className="product-price-row">
          {variant ? <Price price={variant.price} compareAt={variant.compareAtPrice} size="lg" /> : <span className="muted">Not available</span>}
          {variant && <StockBadge stock={variant.stock} />}
        </div>
        <p className="product-desc">{data.description}</p>

        {data.options.map((option) => (
          <fieldset key={option.name} className="option-group">
            <legend>
              {option.name}: <strong>{selection[option.name]}</strong>
            </legend>
            <div className="option-values">
              {option.values.map((value) => {
                const state = valueState(data, selection, option.name, value);
                const selected = selection[option.name] === value;
                const color = swatch[value];
                return (
                  <button
                    key={value}
                    type="button"
                    className={`option-value state-${state}${selected ? " selected" : ""}${color && option.name !== "Ruling" ? " has-swatch" : ""}`}
                    aria-pressed={selected}
                    title={state === "not_offered" ? "Not offered with your other choices" : state === "sold_out" ? "Sold out" : undefined}
                    onClick={() => setSelection(selectValue(data, selection, option.name, value))}
                    data-testid={`option-${option.name}-${value}`}
                  >
                    {color && option.name !== "Ruling" && <span className="option-swatch" style={{ background: color }} aria-hidden />}
                    <span>{value}</span>
                    {state === "not_offered" && <span className="sr-only"> (not offered)</span>}
                    {state === "sold_out" && <span className="sr-only"> (sold out)</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}

        {!variant && (
          <p className="hint" data-testid="not-offered">
            This combination isn&apos;t made. Pick another {data.options.at(-1)?.name.toLowerCase()}.
          </p>
        )}

        <div className="buy-row">
          <div className="stepper" aria-label="Quantity">
            <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Decrease quantity" disabled={quantity <= 1}>
              <Minus size={16} aria-hidden />
            </button>
            <output data-testid="qty">{quantity}</output>
            <button type="button" onClick={() => setQuantity((q) => Math.min(10, q + 1))} aria-label="Increase quantity" disabled={quantity >= 10}>
              <Plus size={16} aria-hidden />
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={addToCart}
            disabled={!variant || !variant.purchasable || busy}
            data-testid="add-to-cart"
          >
            {busy
              ? "Adding…"
              : !variant
                ? "Unavailable"
                : !variant.purchasable
                  ? "Sold out"
                  : variant.stock.status === "backorder"
                    ? "Pre-order"
                    : "Add to cart"}
          </button>
        </div>

        {cartFailure && (
          <ErrorNotice error={cartFailure.error} onRetry={() => void cart.retry().then((ok) => ok && setAdded(true))} onDismiss={cart.dismiss} busy={busy} />
        )}
        {added && !cartFailure && (
          <div className="toast" role="status" data-testid="added">
            <span>Added to your {info.label} cart.</span>
            <Link href="/cart/">
              View cart <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        )}

        <dl className="spec">
          <div>
            <dt>SKU</dt>
            <dd>{variant?.sku ?? "–"}</dd>
          </div>
          <div>
            <dt>{info.label} variant id</dt>
            <dd>
              <code>{variant?.id ?? "–"}</code>
            </dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
