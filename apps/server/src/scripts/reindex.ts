import { es } from "../lib/elastic";
import { prisma } from "../lib/prisma";
import { reindexAll } from "../modules/search/search.service";

async function main() {
  try {
    const n = await reindexAll();
    console.log(`Reindexed ${n} emails from Postgres into Elasticsearch`);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    // Close connections before exiting; on Windows, Node can crash at exit with open sockets.
    await prisma.$disconnect();
    await es.close();
  }
}
main();
