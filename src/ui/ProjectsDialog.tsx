import { useEffect, useState } from 'react';
import { storageAvailable } from '../state/projectStorage';
import { CurrentDesign } from './projects/CurrentDesign';
import { SavedProjects } from './projects/SavedProjects';
import { Transfer } from './projects/Transfer';
import { useProjectActions } from './projects/useProjectActions';

/**
 * Saving, naming and reopening a design.
 *
 * A dialog rather than a fourth side panel: the app's grid is three columns on a
 * desktop and a stack of sheets on a phone, and a centred dialog is the one
 * shape that needs no special case in either.
 */
export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const [available] = useState(storageAvailable);
  const actions = useProjectActions();
  const { message } = actions;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <button className="menu-shield dialog-shield" onClick={onClose} aria-label="Close" />
      <div className="project-dialog" role="dialog" aria-modal="true" aria-label="Projects">
        <div className="project-dialog-head">
          <h2>Projects</h2>
          <button onClick={onClose} aria-label="Close">
            Done
          </button>
        </div>

        {!available && (
          <p className="project-note error">
            This browser is not allowing saved data, so designs cannot be kept. A private window
            usually does this.
          </p>
        )}

        <CurrentDesign actions={actions} canSave={available} />
        {message !== null && <p className={`project-note ${message.tone}`}>{message.text}</p>}
        <SavedProjects actions={actions} />
        <Transfer actions={actions} />

        <p className="project-footnote">
          Designs are kept in this browser on this device only. They are not sent anywhere, and
          clearing site data removes them.
        </p>
      </div>
    </>
  );
}
