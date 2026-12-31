import { useStore } from '../../state/store';

/** Which of the two views is on show below the plan. */
export function StageTabs() {
  const stageView = useStore((s) => s.stageView);
  const setStageView = useStore((s) => s.setStageView);
  return (
    <div className="stage-tabs">
      <button
        className={stageView === 'elevation' ? 'on' : ''}
        onClick={() => setStageView('elevation')}
      >
        Elevation
      </button>
      <button
        className={stageView === 'panorama' ? 'on' : ''}
        onClick={() => setStageView('panorama')}
      >
        360° view
      </button>
    </div>
  );
}
