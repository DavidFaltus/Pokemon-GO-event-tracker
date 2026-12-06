import '../loadEnv';
import { syncContestsFromProduction } from '../services/contestService';

async function main() {
  const overwriteLocal = process.argv.includes('--overwrite');
  console.log(
    `[sync:contests] Stahuji veřejné soutěže z produkce (overwriteLocal=${overwriteLocal})...`
  );

  const result = await syncContestsFromProduction({ overwriteLocal });

  console.log(`[sync:contests] Zdroj: ${result.sourceUrl}`);
  console.log(
    `[sync:contests] Synchronizováno: ${result.syncedCount} soutěží (+${result.addedCount} nových, ${result.updatedCount} aktualizovaných, celkem v lokální cache: ${result.totalContests})`
  );

  if (result.syncedTitles.length > 0) {
    console.log('[sync:contests] Stažené soutěže:');
    result.syncedTitles.forEach((title, idx) => {
      console.log(`  ${idx + 1}. ${title}`);
    });
  } else {
    console.log('[sync:contests] Produkce nevrátila žádné veřejné soutěže.');
  }
}

main().catch((err: any) => {
  console.error(`[sync:contests] Chyba synchronizace: ${err?.message || err}`);
  process.exit(1);
});
