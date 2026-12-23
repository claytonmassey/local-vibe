"use client";

import { useRef } from "react";
import { CorrectionForm } from "@/components/actions";
import { IconHelp } from "@/components/icons";

export function GroupHelp({
  groupId,
  history,
}: {
  groupId: string;
  history: { at: string; text: string }[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className="icon-btn" aria-label="Change history and corrections" onClick={() => dialog.current?.showModal()}>
        <IconHelp />
      </button>
      <dialog className="modal" ref={dialog} aria-labelledby="group-help-title">
        <div className="group-help">
          <header className="group-help-head">
            <div>
              <p className="eyebrow">Facebook groups</p>
              <h2 id="group-help-title">Change history</h2>
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
              ×
            </button>
          </header>
          {history.length === 0 ? <p className="muted">No buyer-visible changes yet.</p> : (
            <ul>{history.map((item) => <li key={item.at + item.text}>{item.at} — {item.text}</li>)}</ul>
          )}
          <CorrectionForm groupId={groupId} />
        </div>
      </dialog>
    </>
  );
}
