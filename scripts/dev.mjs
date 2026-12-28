// Sobe servidor e cliente juntos; encerrar um encerra o outro.
import { spawn } from 'node:child_process';

const processos = ['dev:server', 'dev:client'].map((script) =>
  spawn(`npm run ${script}`, { stdio: 'inherit', shell: true }),
);

for (const p of processos) {
  p.on('exit', (codigo) => {
    for (const outro of processos) if (outro !== p) outro.kill();
    process.exitCode = codigo ?? 0;
  });
}
