import { useEffect, useState } from 'react';
import { describeFailure, describeLosses } from '../../state/projectFile';
import { listProjects, type ProjectSummary, type StorageResult } from '../../state/projectStorage';
import { exportProjectFile, readProjectFromFile } from '../../state/projectTransfer';
import { currentDesign, useStore } from '../../state/store';

export interface Message {
  tone: 'ok' | 'warn' | 'error';
  text: string;
}

/**
 * Everything the Projects dialog can do, and what it says afterwards.
 *
 * Every action ends in a message, including the ones that half worked: a design
 * that opened without some of its plants has to say so, because silence there
 * would be the app quietly losing them.
 */
export function useProjectActions() {
  const projectName = useStore((s) => s.projectName);
  const [projects, setProjects] = useState<ProjectSummary[]>(() => listProjects());
  const [message, setMessage] = useState<Message | null>(null);
  const [nameDraft, setNameDraft] = useState(projectName);
  const refresh = () => setProjects(listProjects());

  useEffect(() => setNameDraft(projectName), [projectName]);

  /** Take up what has been typed as the name, if it differs and can be kept. */
  const takeName = (): StorageResult =>
    nameDraft.trim() === projectName
      ? { ok: true }
      : useStore.getState().renameProject(nameDraft);

  const commitName = () => {
    const result = takeName();
    if (result.ok) {
      refresh();
      return;
    }
    // The box goes back to the name the design still has. A blank one says
    // nothing more: leaving the box empty is a change of mind, not a failure.
    setNameDraft(projectName);
    if (nameDraft.trim().length > 0) setMessage({ tone: 'error', text: result.detail });
  };

  const save = () => {
    const named = takeName();
    if (!named.ok) {
      setMessage({ tone: 'error', text: named.detail });
      return;
    }
    const result = useStore.getState().saveProject();
    setMessage(
      result.ok
        ? { tone: 'ok', text: `Saved “${result.name}”.` }
        : { tone: 'error', text: result.detail },
    );
    refresh();
  };

  const saveCopy = () => {
    // Named after the design it is a copy of. A name typed and not yet taken up
    // belongs to neither: the original keeps the one it is saved under.
    const { projectId } = useStore.getState();
    const typed = nameDraft.trim();
    const original = projectId === null && typed.length > 0 ? typed : projectName;
    const result = useStore.getState().saveProjectAs(`Copy of ${original}`);
    setMessage(
      result.ok
        ? { tone: 'ok', text: `Saved a separate copy as “${result.name}”.` }
        : { tone: 'error', text: result.detail },
    );
    refresh();
  };

  const open = (id: string) => {
    const result = useStore.getState().openProject(id);
    refresh();
    if (!result.ok) setMessage({ tone: 'error', text: result.detail });
    else if (result.note === null) setMessage({ tone: 'ok', text: `Opened “${result.name}”.` });
    else setMessage({ tone: 'warn', text: `Opened “${result.name}”. ${result.note}` });
  };

  const remove = (id: string) => {
    const result = useStore.getState().deleteSavedProject(id);
    setMessage(
      result.ok ? { tone: 'ok', text: 'Deleted.' } : { tone: 'error', text: result.detail },
    );
    refresh();
  };

  const startNew = () => {
    useStore.getState().newProject();
    setMessage({ tone: 'ok', text: 'Started an empty garden.' });
  };

  const exportFile = async () => {
    const state = useStore.getState();
    // Exports whatever is on screen, saved or not — the file is a copy of the
    // design you are looking at, not of the last thing written to storage.
    const result = await exportProjectFile(state.projectName, currentDesign(state));
    setMessage(
      result.ok
        ? { tone: 'ok', text: `Exported as ${result.filename}.` }
        : // Cancelling is a choice, not a fault, so it is not shown in red.
          // Read from the reason rather than from the wording, so rephrasing
          // the message cannot turn a plain "no" into a red error.
          { tone: result.reason === 'cancelled' ? 'ok' : 'error', text: result.detail },
    );
  };

  const importFile = async (file: File) => {
    const result = await readProjectFromFile(file);
    if (!result.ok) {
      setMessage({ tone: 'error', text: describeFailure(result.failure) });
      return;
    }
    useStore.getState().importDesign(result.name, result.design);
    const lost = describeLosses(result);
    setMessage({
      tone: lost === null ? 'ok' : 'warn',
      text:
        `Imported “${result.name}”. It is not saved on this device yet — Save keeps it.` +
        (lost === null ? '' : ` ${lost}`),
    });
    refresh();
  };

  return {
    projects,
    message,
    nameDraft,
    setNameDraft,
    commitName,
    save,
    saveCopy,
    open,
    remove,
    startNew,
    exportFile,
    importFile,
  };
}

export type ProjectActions = ReturnType<typeof useProjectActions>;
