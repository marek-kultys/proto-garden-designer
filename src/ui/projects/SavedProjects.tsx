import { useState } from 'react';
import type { ProjectSummary } from '../../state/projectStorage';
import { useStore } from '../../state/store';
import { formatSaved } from './formatSaved';
import type { ProjectActions } from './useProjectActions';

/** Every design kept on this device. */
export function SavedProjects({ actions }: { actions: ProjectActions }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  return (
    <div className="project-list">
      <h3>Saved on this device</h3>
      {actions.projects.length === 0 ? (
        <p className="project-empty">Nothing saved yet.</p>
      ) : (
        <ul>
          {actions.projects.map((p) => (
            <SavedProject
              key={p.id}
              project={p}
              confirming={confirming === p.id}
              onConfirm={(asked) => setConfirming(asked ? p.id : null)}
              actions={actions}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SavedProject({
  project,
  confirming,
  onConfirm,
  actions,
}: {
  project: ProjectSummary;
  /** Whether Delete has been pressed once and is waiting to be meant. */
  confirming: boolean;
  onConfirm: (asked: boolean) => void;
  actions: ProjectActions;
}) {
  const isOpen = useStore((s) => s.projectId === project.id);
  const remove = () => {
    onConfirm(false);
    actions.remove(project.id);
  };
  return (
    <li className={isOpen ? 'open' : ''}>
      <div className="project-row-text">
        <strong>{project.name}</strong>
        <span>{formatSaved(project.savedAt)}</span>
      </div>
      {confirming ? (
        <div className="project-row-buttons">
          <button className="danger" onClick={remove}>
            Really delete
          </button>
          <button onClick={() => onConfirm(false)}>Keep</button>
        </div>
      ) : (
        <div className="project-row-buttons">
          <button onClick={() => actions.open(project.id)}>Open</button>
          <button onClick={() => onConfirm(true)} aria-label={`Delete ${project.name}`}>
            Delete
          </button>
        </div>
      )}
    </li>
  );
}
