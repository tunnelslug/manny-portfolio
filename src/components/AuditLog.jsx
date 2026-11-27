import React, { useEffect, useId, useRef, useState } from 'react';
import { audit, auditExport, exportFilename, useAuditLog, formatTime } from '../lib/audit';

/* Save the session as a JSON file. The export is itself an event, logged
   first so the file includes it. Blob + anchor: nothing leaves the
   browser except to the visitor's own downloads folder. */
const downloadSession = () => {
  const filename = exportFilename();
  audit('log.exported', filename);
  const blob = new Blob([JSON.stringify(auditExport(), null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

/* "access logged" in the masthead, made literal. Opens a panel listing the
   visitor's own session events. Client-side only. */
const AuditLog = () => {
  const events = useAuditLog();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [open, events.length]);

  return (
    <div className="audit" ref={rootRef}>
      <button
        type="button"
        className={`audit-toggle ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
      >
        access logged<span className="audit-count tabular"> · {events.length}</span>
      </button>

      <div id={panelId} className={`audit-panel ${open ? 'is-open' : ''}`} hidden={!open}>
        <div className="audit-head">
          <span>audit log · this session</span>
          <button type="button" className="audit-close" onClick={() => setOpen(false)} aria-label="Close audit log">
            ✕
          </button>
        </div>
        <ol className="audit-list" ref={listRef} aria-label="Session events, oldest first">
          {events.map((e) => (
            <li key={e.id} className="audit-row">
              <time className="audit-time tabular" dateTime={e.at.toISOString()}>{formatTime(e.at)}</time>
              <span className="audit-action">{e.action}</span>
              <span className="audit-detail">{e.detail}</span>
            </li>
          ))}
        </ol>
        <div className="audit-foot">
          <span>kept in this tab only · nothing is sent anywhere</span>
          <button
            type="button"
            className="audit-export"
            onClick={downloadSession}
            title="Download this session's events as a JSON file"
          >
            export .json
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuditLog;
