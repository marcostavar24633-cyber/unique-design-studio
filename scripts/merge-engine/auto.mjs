#!/usr/bin/env node
// Автоматическое слияние: не более трёх PR за запуск.
// Только PR из основного репозитория, созданные владельцем репозитория.
// Все обязательные проверки и локальные тесты/сборка повторно выполняются перед squash.
import { fileURLToPath } from 'node:url';
import { REPO } from '../../src/merge/rules.mjs';
import { createJournal, mergePr } from './engine.mjs';
import { createGitHub } from './github.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const owner = REPO.split('/')[0];
const AUTO_MERGE_LABEL = 'merge-engine:auto-merge';
// Метка-стоп: владелец ставит её, чтобы PR не сливался автоматически, даже если есть метка автослияния.
export const HOLD_LABEL = 'merge-engine:hold';
const gh = createGitHub({ repo: REPO });
const journal = createJournal(process.env.MERGE_ENGINE_STATE || `${root}/.merge-engine`);
const summaryFile = process.env.GITHUB_STEP_SUMMARY;

const writeSummary = async text => {
  console.log(text);
  if (summaryFile) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(summaryFile, text + '\n');
  }
};

async function main() {
  const started=Date.now();
  const maxMerges=3;
  let mergedCount=0;
  if (!gh.authenticated) throw new Error('GITHUB_TOKEN отсутствует: автоматическое слияние отключено.');
  const prs = await gh.listOpenPrs();
  // Не сливаем PR внешних авторов и PR из форков автоматически.
  const candidates = prs
    .filter(p => p.user?.login === owner
      && p.base?.ref === 'main'
      && p.base?.repo?.full_name === REPO
      && p.head?.repo?.full_name === REPO
      && !p.draft
      && (p.labels || []).some(label => label.name === AUTO_MERGE_LABEL)
      && !(p.labels || []).some(label => label.name === HOLD_LABEL))
    .sort((a, b) => Date.parse(b.updated_at || b.created_at || 0) - Date.parse(a.updated_at || a.created_at || 0) || a.number - b.number);

  await writeSummary(`## Автоматический Merge Engine\nОткрытых PR: ${prs.length}; PR с явной меткой ${AUTO_MERGE_LABEL}: ${candidates.length}. За один запуск будет слито не более ${maxMerges} PR.`);
  if (!candidates.length) {
    await writeSummary('Нет PR с явной меткой merge-engine:auto-merge, подходящих для автоматической проверки. Одной метки merge-engine: reviewed недостаточно; внешние PR автоматически не сливаются.');
    return;
  }

  for (const pr of candidates) {
    if(mergedCount>=maxMerges || Date.now()-started>=5*60*1000){
      await writeSummary(`Пакет завершён: слито ${mergedCount}; оставшиеся PR будут проверены следующим запуском.`);
      return;
    }
    const result = await mergePr(gh, pr.number, { cwd: root, journal, execute: true, runTests: true });
    const checks = result.inspection?.decision?.checks || [];
    await writeSummary(`### PR #${pr.number}: ${result.result}\n${checks.map(c => `- ${c.ok ? '✓' : '✗'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`).join('\n')}`);
    if (result.result === 'merged') {
      await writeSummary(`Слияние: ${result.mergeSha}. Публикация Pages: ${result.verify?.deploy || 'не подтверждена'}. Запуск Worker: ${result.verify?.workerDeployDispatched ? 'отправлен' : 'не подтверждён'}.`);
      mergedCount++;
      if(result.verify?.deploy!=='deployed' || !result.verify?.mainMatches) return;
      continue;
    }
    if (result.result === 'locked') throw new Error(result.message);
    // Заблокированный PR не останавливает проверку следующих собственных PR.
  }
  await writeSummary(`Проверка очереди завершена. Слито PR: ${mergedCount}.`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
