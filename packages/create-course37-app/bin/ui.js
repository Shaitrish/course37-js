import { createInterface } from 'node:readline';

const colorOn = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const style = (open, close) => (text) => (colorOn ? `\x1b[${open}m${text}\x1b[${close}m` : String(text));

/** Plain ANSI styles, off when NO_COLOR is set or stdout is not a terminal. */
export const c = {
  bold: style(1, 22),
  dim: style(2, 22),
  red: style(31, 39),
  green: style(32, 39),
  yellow: style(33, 39),
  cyan: style(36, 39),
};

/** Continuation lines line up under the text after the status mark. */
const hang = (text) => String(text).replace(/\n/g, '\n  ');

export const log = {
  line: (text = '') => console.log(text),
  info: (text) => console.log(`  ${hang(text)}`),
  done: (text) => console.log(`${c.green('✔')} ${hang(text)}`),
  warn: (text) => console.log(`${c.yellow('!')} ${hang(text)}`),
  error: (text) => console.error(`${c.red('✖')} ${hang(text)}`),
};

/** Text from a server, without control characters, so it cannot send escape codes to the terminal. */
export function clean(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .trim();
}

/** stdin ended before a question was answered. */
export class InputEnded extends Error {}

/**
 * Questions on stdin. Answers are queued as they arrive, so piped input (one
 * answer per line) works as well as a terminal. Ctrl+C at a prompt calls onCancel.
 */
export function createPrompter({ onCancel, input = process.stdin, output = process.stdout }) {
  const terminal = Boolean(input.isTTY && output.isTTY);
  const rl = createInterface({ input, output, terminal });
  const answers = [];
  let waiting = null;
  let ended = false;

  rl.on('line', (line) => {
    if (waiting) {
      const { resolve } = waiting;
      waiting = null;
      resolve(line);
    } else {
      answers.push(line);
    }
  });
  rl.on('close', () => {
    ended = true;
    if (waiting) {
      const { reject } = waiting;
      waiting = null;
      reject(new InputEnded());
    }
  });
  rl.on('SIGINT', onCancel);

  async function ask(question, fallback = '') {
    const prompt = `${c.cyan('?')} ${c.bold(question)}${fallback ? c.dim(` (${fallback})`) : ''} `;
    let answer;
    if (ended) {
      // Piped input already ended: use what is left of it.
      if (!answers.length) throw new InputEnded();
      output.write(prompt);
      answer = answers.shift();
    } else {
      rl.setPrompt(prompt);
      rl.prompt();
      answer = answers.length ? answers.shift() : await new Promise((resolve, reject) => (waiting = { resolve, reject }));
    }
    if (!terminal) output.write('\n');
    return answer.trim() || fallback;
  }

  return {
    ask,
    async confirm(question, yesByDefault = false) {
      const answer = (await ask(`${question} ${yesByDefault ? '(Y/n)' : '(y/N)'}`)).toLowerCase();
      return answer ? answer === 'y' || answer === 'yes' : yesByDefault;
    },
    close() {
      if (!ended) rl.close();
    },
  };
}
