// Portuguese translations for server-side UI text, keyed by the English source string.
// Split by area so several people can edit without conflicts; merged here.
import { PT_SERVER_CORE } from './pt-core.js';
import { PT_SERVER_PIPELINE } from './pt-pipeline.js';

export const PT_SERVER: Record<string, string> = { ...PT_SERVER_CORE, ...PT_SERVER_PIPELINE };
