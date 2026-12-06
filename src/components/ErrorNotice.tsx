"use client";

import { describeError, type CommerceError } from "../commerce";
import { CircleAlert, RotateCw } from "lucide-react";

export function ErrorNotice({
  error,
  onRetry,
  onDismiss,
  busy,
}: {
  error: CommerceError;
  onRetry?: () => void;
  onDismiss?: () => void;
  busy?: boolean;
}) {
  const { title, detail } = describeError(error);
  return (
    <div className={`notice notice-${error.retryable ? "retry" : "fatal"}`} role="alert" data-testid="cart-error" data-kind={error.kind}>
      <div className="notice-icon" aria-hidden>
        {error.retryable ? <RotateCw size={16} strokeWidth={2.5} /> : <CircleAlert size={16} strokeWidth={2.5} />}
      </div>
      <div className="notice-body">
        <strong data-testid="cart-error-title">{title}</strong>
        <p data-testid="cart-error-detail">{detail}</p>
        {error.kind === "contract_violation" && (
          <ul className="notice-issues">
            {error.issues.slice(0, 3).map((issue) => (
              <li key={issue}>
                <code>{issue}</code>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="notice-actions">
        {error.retryable && onRetry && (
          <button type="button" className="btn btn-small" onClick={onRetry} disabled={busy} data-testid="retry">
            {busy ? "Trying…" : "Try again"}
          </button>
        )}
        {onDismiss && (
          <button type="button" className="btn-link" onClick={onDismiss} aria-label="Dismiss">
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
