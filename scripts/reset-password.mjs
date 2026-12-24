// Set a new password when the only account's password is forgotten. Run it in a terminal:
//   bun run reset-password [username]
// The password is typed without echo and never appears in shell history.
import { all } from '../src/internal/shared/db.ts';
import { messageOf } from '../src/internal/shared/errors.ts';
import { resetPassword } from '../src/internal/modules/auth/service.ts';

const users = all('SELECT username FROM users ORDER BY id').map((row) => row.username);
const username = process.argv[2] ?? (users.length === 1 ? users[0] : null);
if (!username || !process.stdin.isTTY) {
  console.error(`Usage: bun run reset-password [username]. Existing users: ${users.join(', ') || '-'}`);
  process.exit(1);
}

/** Read one line from the terminal without echoing it. */
function ask(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const input = process.stdin;
    input.setRawMode(true);
    input.resume();
    let text = '';
    const onData = (chunk) => {
      for (const ch of chunk.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          input.setRawMode(false);
          input.pause();
          input.off('data', onData);
          process.stdout.write('\n');
          return resolve(text);
        }
        if (ch === '\u0003') process.exit(130);
        if (ch === '\u007f' || ch === '\b') text = text.slice(0, -1);
        else text += ch;
      }
    };
    input.on('data', onData);
  });
}

try {
  const password = await ask(`New password for ${username}: `);
  if ((await ask('Repeat password: ')) !== password) throw new Error('The passwords do not match.');
  resetPassword(username, password);
  console.log(`Password for ${username} changed. All old sessions are signed out; sign in again in the browser.`);
} catch (error) {
  console.error(messageOf(error));
  // Let the loop end on its own: exiting right after a raw-mode TTY read can stall in Bun.
  process.exitCode = 1;
}
