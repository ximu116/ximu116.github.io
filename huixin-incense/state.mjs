export const STAGES = ['observe', 'choose', 'smoke'];
export function createState() { return { stage: 'observe', selected: 0, lit: false }; }
export function reduce(state, action) {
  switch (action.type) {
    case 'select':
      return Number.isInteger(action.index) && action.index >= 0 && action.index < 6
        ? { ...state, selected: action.index, stage: 'choose', lit: false } : state;
    case 'stage':
      return STAGES.includes(action.stage)
        ? { ...state, stage: action.stage, lit: action.stage === 'smoke' } : state;
    case 'ignite': return { ...state, stage: 'smoke', lit: true };
    case 'reset': return { ...state, stage: 'observe', lit: false };
    default: return state;
  }
}
