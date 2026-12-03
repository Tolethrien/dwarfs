import { serveWorker } from "@axiom/worker";
import type { RecordAmounts } from "@/core/debugger/modules/record/report";
import { generateZones, type ZonesInput } from "./balance";

serveWorker<ZonesInput, RecordAmounts[]>((input, report) => ({ result: generateZones(input, report) }));
