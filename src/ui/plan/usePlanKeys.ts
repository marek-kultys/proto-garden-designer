import { useEffect } from 'react';
import { isDrawingTool, type AppState } from '../../state/store';
import { dialogIsOpen, isTyping } from '../shortcuts';

/** Finish or abandon an outline; duplicate or delete the selected plant. */
export function usePlanKeys(state: AppState, menuOpen: boolean, closeMenu: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || dialogIsOpen()) return;

      if (e.key === 'Escape') {
        if (menuOpen) closeMenu();
        else if (isDrawingTool(state.tool)) state.cancelDraft();
        else state.select(null);
      } else if ((e.key === 'd' || e.key === 'D') && (e.metaKey || e.ctrlKey) && state.selectedId) {
        e.preventDefault();
        state.duplicatePlant(state.selectedId);
      } else if (e.key === 'Enter' && isDrawingTool(state.tool)) {
        state.commitDraft();
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && state.selectedId) {
        e.preventDefault();
        state.removePlant(state.selectedId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, menuOpen, closeMenu]);
}
