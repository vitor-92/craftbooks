// Portuguese translations for the web UI, keyed by the English source string.
// Split by area so several people can edit without conflicts; merged here.
import { PT_CORE } from './pt-core';
import { PT_PROJECT } from './pt-project';
import { PT_PUBLISH } from './pt-publish';

export const PT: Record<string, string> = { ...PT_CORE, ...PT_PROJECT, ...PT_PUBLISH };
