import { useEffect, type ReactNode } from 'react';
import { installBagGhost, installWindowGhosts } from './ghosts';
import { useWorkspace } from '../../state/store';
import type { Win } from '../../state/types';
import { FloatingWindow } from './FloatingWindow';
import { BareObject } from './BareObject';
import { TOOLS } from '../../data/tools';
import { ClockItem } from '../../items/ClockItem';
import { CalculatorTool } from '../tools/CalculatorTool';
import { ScratchpadTool } from '../tools/ScratchpadTool';
import { StickyNoteTool, stickyPaper } from '../tools/StickyNoteTool';
import { ReferenceTool } from '../tools/ReferenceTool';
import { TimerTool } from '../tools/TimerTool';
import { RulerTool } from '../tools/RulerTool';
import { FeedbackTool } from '../tools/FeedbackTool';
import { isKitType } from '../../kits/meta';
import { ToolBoundary } from '../ui/Boundary';
import { later } from '../ui/later';

// Loaded the first time one opens (later.tsx). The calculator, paper and the smaller solvers come with the desk.
const KitTool = later(() => import('../../kits/KitTool').then((m) => m.KitTool));
const TripOnDaShip = later(() => import('../../game/TripOnDaShip').then((m) => m.TripOnDaShip));
const LuckyRiver = later(() => import('../../game/LuckyRiver').then((m) => m.LuckyRiver));
const StandardToSlopeTool = later(() => import('../tools/StandardToSlopeTool').then((m) => m.StandardToSlopeTool));
const SlopeFromPointsTool = later(() => import('../tools/SlopeFromPointsTool').then((m) => m.SlopeFromPointsTool));
const PointSlopeTool = later(() => import('../tools/PointSlopeTool').then((m) => m.PointSlopeTool));
const SystemsTool = later(() => import('../tools/SystemsTool').then((m) => m.SystemsTool));
const QuadraticTool = later(() => import('../tools/QuadraticTool').then((m) => m.QuadraticTool));
const FactoringTool = later(() => import('../tools/FactoringTool').then((m) => m.FactoringTool));
const PythagTool = later(() => import('../tools/PythagTool').then((m) => m.PythagTool));
const AreaTool = later(() => import('../tools/AreaTool').then((m) => m.AreaTool));
const TrigTool = later(() => import('../tools/TrigTool').then((m) => m.TrigTool));
const MidsegmentTool = later(() => import('../tools/MidsegmentTool').then((m) => m.MidsegmentTool));
const IsoscelesTool = later(() => import('../tools/IsoscelesTool').then((m) => m.IsoscelesTool));
const LinearEqTool = later(() => import('../tools/LinearEqTool').then((m) => m.LinearEqTool));
const TriangleAnglesTool = later(() => import('../tools/TriangleAnglesTool').then((m) => m.TriangleAnglesTool));
const CentroidTool = later(() => import('../tools/CentroidTool').then((m) => m.CentroidTool));
const StatsTool = later(() => import('../tools/StatsTool').then((m) => m.StatsTool));
const SequencesTool = later(() => import('../tools/SequencesTool').then((m) => m.SequencesTool));
const PeriodicTableTool = later(() => import('../../science/PeriodicTableTool').then((m) => m.PeriodicTableTool));
const NuclearDecayTool = later(() => import('../../science/NuclearDecayTool').then((m) => m.NuclearDecayTool));
const ElectronConfigTool = later(() => import('../../science/ElectronConfigTool').then((m) => m.ElectronConfigTool));
const AtomModelTool = later(() => import('../../science/AtomModelTool').then((m) => m.AtomModelTool));
const BondingTool = later(() => import('../../science/BondingTool').then((m) => m.BondingTool));
const FishbowlTool = later(() => import('../tools/FishbowlTool').then((m) => m.FishbowlTool));
const ChallengeTool = later(() => import('../tools/ChallengeTool').then((m) => m.ChallengeTool));
const FormulaTool = later(() => import('../tools/FormulaTool').then((m) => m.FormulaTool));
const Sandbox = later(() => import('../tools/sandbox/Sandbox').then((m) => m.Sandbox));
const KinematicsTool = later(() => import('../tools/KinematicsTool').then((m) => m.KinematicsTool));
const PhysicsTopicTool = later(() => import('../tools/PhysicsTopicTool').then((m) => m.PhysicsTopicTool));
const TerminalTool = later(() => import('../tools/TerminalTool').then((m) => m.TerminalTool));
const CustomizeTool = later(() => import('../tools/CustomizeTool').then((m) => m.CustomizeTool));
const GraphTool = later(() => import('../tools/GraphTool').then((m) => m.GraphTool));

function body(win: Win): ReactNode {
  if (isKitType(win.type))
    return <KitTool winId={win.id} type={win.type} />;
  switch (win.type) {
    case 'standardToSlope':
      return <StandardToSlopeTool winId={win.id} />;
    case 'slopeFromPoints':
      return <SlopeFromPointsTool winId={win.id} />;
    case 'calculator':
      return <CalculatorTool winId={win.id} />;
    case 'graph':
      return <GraphTool winId={win.id} />;
    case 'scratchpad':
      return <ScratchpadTool winId={win.id} />;
    case 'sticky':
      return <StickyNoteTool winId={win.id} />;
    case 'reference':
      return <ReferenceTool winId={win.id} />;
    case 'timer':
      return <TimerTool winId={win.id} />;
    case 'ruler':
      return <RulerTool winId={win.id} />;
    case 'fishbowl':
      return <FishbowlTool winId={win.id} />;
    case 'challenge':
      return <ChallengeTool winId={win.id} />;
    case 'tripOnDaShip':
      return <TripOnDaShip winId={win.id} />;
    case 'casino':
      return <LuckyRiver winId={win.id} />;
    case 'clock':
      return <ClockItem winId={win.id} />;
    case 'periodicTable':
      return <PeriodicTableTool winId={win.id} />;
    case 'nuclearDecay':
      return <NuclearDecayTool winId={win.id} />;
    case 'electronConfig':
      return <ElectronConfigTool winId={win.id} />;
    case 'atomModel':
      return <AtomModelTool winId={win.id} />;
    case 'bonding':
      return <BondingTool winId={win.id} />;
    case 'pointSlope':
      return <PointSlopeTool winId={win.id} />;
    case 'systems':
      return <SystemsTool winId={win.id} />;
    case 'quadratic':
      return <QuadraticTool winId={win.id} />;
    case 'factoring':
      return <FactoringTool winId={win.id} />;
    case 'pythag':
      return <PythagTool winId={win.id} />;
    case 'area':
      return <AreaTool winId={win.id} />;
    case 'trig':
      return <TrigTool winId={win.id} />;
    case 'midsegment':
      return <MidsegmentTool winId={win.id} />;
    case 'isosceles':
      return <IsoscelesTool winId={win.id} />;
    case 'linearEq':
      return <LinearEqTool winId={win.id} />;
    case 'triangleAngles':
      return <TriangleAnglesTool winId={win.id} />;
    case 'centroid':
      return <CentroidTool winId={win.id} />;
    case 'stats':
      return <StatsTool winId={win.id} />;
    case 'sequences':
      return <SequencesTool winId={win.id} />;
    case 'kinematics':
      return <KinematicsTool winId={win.id} />;
    case 'forces':
    case 'energy':
    case 'momentum':
    case 'circular':
    case 'rotation':
    case 'oscillations':
    case 'fluids':
      return <PhysicsTopicTool winId={win.id} type={win.type} />;
    case 'formula':
      return <FormulaTool winId={win.id} />;
    case 'simulation':
      return <Sandbox winId={win.id} />;
    case 'terminal':
      return <TerminalTool winId={win.id} />;
    case 'customize':
      return <CustomizeTool winId={win.id} />;
    // BETA ONLY
    case 'feedback':
      return <FeedbackTool />;
  }
}

export function WindowLayer({ compact }: { compact: boolean }) {
  const windows = useWorkspace((s) => s.windows);
  // Closing, minimizing and maximizing animate (ghosts.ts).
  useEffect(() => installWindowGhosts(), []);
  useEffect(() => installBagGhost(), []);
  const list = Object.values(windows).sort((a, b) => a.id.localeCompare(b.id));
  // On small screens one window is in front at a time; the backpack lists them all.
  const front = compact ? Object.values(windows).filter((w) => !w.minimized && TOOLS[w.type].chrome !== 'bare').sort((a, b) => b.z - a.z)[0]?.id : undefined;

  return (
    <div className="window-layer">
      {list.map((w) =>
        TOOLS[w.type].chrome === 'bare' ? (
          // Frameless desk objects float even on small screens.
          <BareObject key={w.id} win={w} label={TOOLS[w.type].title}>
            <ToolBoundary win={w}>{body(w)}</ToolBoundary>
          </BareObject>
        ) : (
        <FloatingWindow
          key={w.id}
          win={w}
          compact={compact}
          compactHidden={compact && w.id !== front}
          headerStyle={w.type === 'sticky' ? { background: stickyPaper(w.data.color) } : undefined}
        >
          <ToolBoundary win={w}>{body(w)}</ToolBoundary>
        </FloatingWindow>
        ),
      )}
    </div>
  );
}
