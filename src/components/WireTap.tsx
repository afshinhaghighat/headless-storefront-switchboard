"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { onTrace, type WireTrace } from "../commerce";
import { getFaults, onFaultsChange, resetFaults, setFaults, type FaultFlags } from "../fixtures/faults";
import { useCommerce } from "../query/provider-context";

const MAX_TRACES = 40;

function useTraces(): WireTrace[] {
  const [traces, setTraces] = useState<WireTrace[]>([]);
  useEffect(() => onTrace((trace) => setTraces((current) => [trace, ...current].slice(0, MAX_TRACES))), []);
  return traces;
}

export function useFaults(provider: string): FaultFlags {
  return useSyncExternalStore(
    onFaultsChange,
    () => getFaults(provider),
    () => getFaults(provider),
  );
}

function Json({ value }: { value: unknown }) {
  const text = useMemo(() => JSON.stringify(value, null, 2) ?? "undefined", [value]);
  return <pre className="json">{text.length > 6000 ? `${text.slice(0, 6000)}\n…` : text}</pre>;
}

export function FaultPanel({ provider, label }: { provider: string; label: string }) {
  const faults = useFaults(provider);
  const toggles: { key: "stockConflictOnce" | "outageOnce" | "malformedOnce"; title: string; hint: string }[] = [
    { key: "stockConflictOnce", title: "Stock race", hint: "Next cart change hits the provider's own stock error" },
    {
      key: "outageOnce",
      title: provider === "ledger" ? "Throttle" : "Outage",
      hint: provider === "ledger" ? "Next call returns 200 + errors[THROTTLED]" : "Next call returns HTTP 503",
    },
    { key: "malformedOnce", title: "Bad payload", hint: "Next product response drops a price field" },
  ];
  return (
    <div className="faults" data-testid="fault-panel">
      <div className="faults-head">
        <strong>Fixture flags · {label}</strong>
        <button type="button" className="btn-link" onClick={() => resetFaults(provider)}>
          Reset
        </button>
      </div>
      {toggles.map((toggle) => (
        <label key={toggle.key} className="toggle">
          <input
            type="checkbox"
            checked={faults[toggle.key]}
            onChange={(event) => setFaults(provider, { [toggle.key]: event.target.checked })}
            data-testid={`fault-${toggle.key}`}
          />
          <span className="toggle-track" aria-hidden>
            <span className="toggle-thumb" />
          </span>
          <span className="toggle-text">
            <span>{toggle.title}</span>
            <small>{toggle.hint}</small>
          </span>
        </label>
      ))}
      <label className="slider">
        <span>
          Latency <output>{faults.latencyMs} ms</output>
        </span>
        <input
          type="range"
          min={0}
          max={1500}
          step={50}
          value={faults.latencyMs}
          onChange={(event) => setFaults(provider, { latencyMs: Number(event.target.value) })}
        />
      </label>
    </div>
  );
}

/**
 * The "wire tap": every adapter call, with the provider's raw response next
 * to the normalized value the storefront received. Plus the fixture flags.
 */
export function WireTap() {
  const { providerId, info } = useCommerce();
  const traces = useTraces();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const visible = traces.filter((trace) => trace.provider === providerId);
  const current = visible.find((trace) => trace.id === selected) ?? visible[0];
  const faults = useFaults(providerId);
  const armed = faults.stockConflictOnce || faults.outageOnce || faults.malformedOnce || faults.latencyMs > 0;

  return (
    <>
      <button
        type="button"
        className={`wiretap-toggle${open ? " open" : ""}${armed ? " armed" : ""}`}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="wiretap"
        data-testid="wiretap-toggle"
      >
        <span className="wiretap-led" aria-hidden />
        Wire tap
        <span className="wiretap-count">{visible.length}</span>
      </button>
      <aside id="wiretap" className={`wiretap${open ? " open" : ""}`} aria-label="Wire tap" hidden={!open}>
        <div className="wiretap-grid">
          <div className="wiretap-list">
            <div className="wiretap-title">
              <strong>Calls to {info.label}</strong>
              <span className="muted">{info.style}</span>
            </div>
            {visible.length === 0 && <p className="muted small">Browse the shop and the calls show up here.</p>}
            <ol>
              {visible.map((trace) => (
                <li key={trace.id}>
                  <button
                    type="button"
                    className={`trace${trace === current ? " active" : ""}${trace.ok ? "" : " failed"}`}
                    onClick={() => setSelected(trace.id)}
                  >
                    <span className="trace-op">{trace.operation}</span>
                    <span className="trace-meta">
                      {trace.response.status || "ERR"} · {trace.durationMs} ms
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className="wiretap-detail">
            {current ? (
              <div className="wiretap-cols">
                <section>
                  <h3>
                    Raw from {info.label} <span className="chip">HTTP {current.response.status || "–"}</span>
                  </h3>
                  <Json value={current.response.body} />
                </section>
                <section>
                  <h3>
                    Normalized <span className={`chip ${current.ok ? "chip-ok" : "chip-err"}`}>{current.ok ? "ok" : "error"}</span>
                  </h3>
                  <Json value={current.normalized} />
                </section>
              </div>
            ) : (
              <p className="muted small">Pick a call to compare the wire format with the contract.</p>
            )}
          </div>
          <FaultPanel provider={providerId} label={info.label} />
        </div>
      </aside>
    </>
  );
}
