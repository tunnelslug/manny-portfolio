import React, { useState } from 'react';
import { fabricNodes, fabricCompactReadout } from '../content/portfolio';
import { audit } from '../lib/audit';

/* The access fabric, sized for a phone. Same seven systems and the same
   briefs as the desktop graph, set as a wrapping row of buttons with a
   readout under it. Tap (or Enter / Space) pins a system and logs
   graph.inspected, exactly like the desktop nodes.

   Always in the markup so the prerendered phone hero is laid out before
   hydration; CSS shows it only under 769px. No pulses, no draw-in, no
   entrance motion: there is nothing here for reduced motion to switch off. */
const SystemsStrip = () => {
  const [pinned, setPinned] = useState(null);

  const toggle = (id) => {
    const next = pinned === id ? null : id;
    setPinned(next);
    if (next) audit('graph.inspected', id);
  };

  return (
    <div className="hero-systems" role="group" aria-label="Systems in scope">
      <div className="hero-systems-row">
        {fabricNodes.map((n) => (
          <button
            key={n.id}
            type="button"
            className="hero-system"
            aria-pressed={pinned === n.id}
            onClick={() => toggle(n.id)}
          >
            {n.label}
          </button>
        ))}
      </div>

      {/* Every readout shares one grid cell, so the block is always as tall
          as the longest brief and pinning never moves anything below it. */}
      <div className="hero-systems-readouts" aria-live="polite">
        <p className={`hero-systems-readout ${pinned ? '' : 'is-shown'}`} aria-hidden={Boolean(pinned)}>
          {fabricCompactReadout}
        </p>
        {fabricNodes.map((n) => (
          <p
            key={n.id}
            className={`hero-systems-readout is-detail ${pinned === n.id ? 'is-shown' : ''}`}
            aria-hidden={pinned !== n.id}
          >
            {n.detail}
          </p>
        ))}
      </div>
    </div>
  );
};

export default SystemsStrip;
