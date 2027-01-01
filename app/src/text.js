// The interface's texts. They are English and are written where they are used:
// tr() only fills the {name} places of a text, e.g. tr('Talking to {name}', { name }).
export const LOCALE = 'en-US';

export function tr(text, vars) {
  return vars ? text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : text;
}

export const STATE_LABEL = (state) => ({ panic: 'ERROR!', down: 'offline' }[state] ?? state);
const SERVICE = { up: 'running', down: 'crashed', unhealthy: 'unhealthy', restarting: 'restarting', stopped: 'stopped', removed: 'removed' };
export const SERVICE_LABEL = (state) => SERVICE[state] ?? state;
