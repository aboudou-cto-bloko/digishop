import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

// Identifiants en ASCII (contrainte Convex)
const crons = cronJobs();
crons.interval("abandon-ventes-en-attente", { minutes: 30 }, internal.sales.abandonStale, {});
crons.interval("relance-paniers-abandonnes", { minutes: 30 }, internal.recovery.tick, {});
crons.daily("catalogue-moneroo-et-taux", { hourUTC: 5, minuteUTC: 0 }, internal.catalog.syncAll, {});
// Taux de change : toutes les heures (les prix affichés dans la devise de l'acheteur suivent le taux du moment)
crons.hourly("taux-de-change", { minuteUTC: 7 }, internal.catalog.syncRates, {});
crons.daily("catalogue-saspay", { hourUTC: 5, minuteUTC: 10 }, internal.routing.syncSaspay, {});
crons.daily("purge-tracking-13-mois", { hourUTC: 3, minuteUTC: 30 }, internal.tracking.purge, {});
export default crons;
