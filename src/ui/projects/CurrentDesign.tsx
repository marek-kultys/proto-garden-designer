import { isDirty, useStore } from '../../state/store';
import type { ProjectActions } from './useProjectActions';

/** The design on screen: what it is called, and whether it has been kept. */
export function CurrentDesign({
  actions,
  canSave,
}: {
  actions: ProjectActions;
  canSave: boolean;
}) {
  const projectId = useStore((s) => s.projectId);
  const dirty = useStore(isDirty);
  const plantCount = useStore((s) => s.plants.length);
  return (
    <div className="project-current">
      <label htmlFor="project-name">Current design</label>
      <input
        id="project-name"
        value={actions.nameDraft}
        onChange={(e) => actions.setNameDraft(e.target.value)}
        onBlur={actions.commitName}
        placeholder="Name this garden"
        aria-label="Project name"
      />
      <p className="project-meta">
        {plantCount === 0 ? 'Nothing planted' : `${plantCount} planted`}
        {dirty ? ' · unsaved changes' : projectId === null ? ' · never saved' : ' · saved'}
      </p>
      <div className="project-actions">
        <button onClick={actions.save} disabled={!canSave}>
          Save
        </button>
        {/* Pressing it must not take the focus out of the name box: leaving the
            box renames the design, and the original is to keep its name. */}
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={actions.saveCopy}
          disabled={!canSave}
        >
          Save as copy
        </button>
        <button onClick={actions.startNew}>New</button>
      </div>
    </div>
  );
}
