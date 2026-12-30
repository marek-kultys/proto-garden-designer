import { useEffect, useState } from 'react';
import { describeFailure, describeLosses } from '../../state/projectFile';
import { listProjects, type ProjectSummary } from '../../state/projectStorage';
import { exportProjectFile, readProjectFromFile } from '../../state/projectTransfer';
import { currentDesign, useStore } from '../../state/store';

export interface Message {
  tone: 'ok' | 'warn' | 'error';
  text: string;
}

const NAMELESS: Message = { tone: 'error', text: 'A project needs a name.' };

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

  /** Take up what has been typed as the name. False when it is blank. */
  const takeName = (): boolean => {
    const trimmed = nameDraft.trim();
    if (trimmed.length === 0) return false;
    if (trimmed !== projectName) useStore.getState().renameProject(trimmed);
    return true;
  };

  const commitName = () => {
    if (takeName()) refresh();
    else setNameDraft(projectName);
  };

  const save = () => {
    if (!takeName()) {
      setMessage(NAMELESS);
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
    const base = nameDraft.trim().length > 0 ? nameDraft.trim() : projectName;
    const result = useStore.getState().saveProjectAs(`${base} copy`);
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
    useStore.getState().deleteSavedProject(id);
    setMessage({ tone: 'ok', text: 'Deleted.' });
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
