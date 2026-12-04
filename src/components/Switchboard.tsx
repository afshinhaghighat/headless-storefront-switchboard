"use client";

import { useId } from "react";
import { providers } from "../adapters/registry";
import { useCommerce } from "../query/provider-context";

/**
 * The provider switch, drawn as an operator's patch panel: one jack per
 * backend and a cable that re-plugs when you switch.
 */
export function Switchboard({ compact = false }: { compact?: boolean }) {
  const { providerId, setProviderId } = useCommerce();
  const labelId = useId();
  const index = providers.findIndex((provider) => provider.id === providerId);

  return (
    <div className={`switchboard${compact ? " compact" : ""}`} data-provider={providerId}>
      <span className="switchboard-label" id={labelId}>
        Backend
      </span>
      <div className="switchboard-panel" role="radiogroup" aria-labelledby={labelId}>
        <svg className="switchboard-cable" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden>
          <path
            className="cable"
            d={index === 0 ? "M100 40 C 100 18, 50 30, 50 10" : "M100 40 C 100 18, 150 30, 150 10"}
          />
        </svg>
        {providers.map((provider) => {
          const active = provider.id === providerId;
          return (
            <button
              key={provider.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`jack jack-${provider.accent}${active ? " active" : ""}`}
              onClick={() => setProviderId(provider.id)}
              data-testid={`provider-${provider.id}`}
            >
              <span className="jack-socket" aria-hidden>
                <span className="jack-plug" />
              </span>
              <span className="jack-text">
                <span className="jack-name">{provider.label}</span>
                {!compact && <span className="jack-style">{provider.style}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
