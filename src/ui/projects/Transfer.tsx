import { useRef } from 'react';
import type { ProjectActions } from './useProjectActions';

/** Taking a design to another device, as a file. */
export function Transfer({ actions }: { actions: ProjectActions }) {
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className="project-transfer">
      <h3>Move between devices</h3>
      <div className="project-actions">
        <button onClick={() => void actions.exportFile()}>Export file</button>
        <button onClick={() => fileInput.current?.click()}>Import file…</button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        // Hidden from the page but not from the accessibility tree, which
        // is the point — the button above opens it, and someone tabbing
        // through still arrives here and needs to be told what it is.
        className="visually-hidden"
        aria-label="Choose a garden file to import"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so choosing the same file twice in a row still fires.
          e.target.value = '';
          if (file !== undefined) void actions.importFile(file);
        }}
      />
    </div>
  );
}
