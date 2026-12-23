/** Split from userFeedbackDiagnostics.ts — behavior preserved; public API is re-exported by ./userFeedbackDiagnostics. */
import envContract from "../../server/feedback/app/context_env_contract.json";

export const ENV_LIMITS = envContract.limits;

export const MAX_ENV_JSON_BYTES = envContract.maxEnvJsonBytes;

export const MAX_RECENT_ERRORS = envContract.maxRecentErrors;

export const MAX_RECENT_ERROR_LENGTH = envContract.maxRecentErrorLength;

export const MAX_LAYOUT_AUDIT_ITEMS = envContract.maxLayoutAuditItems;

export const ENV_APPEARANCE_MAX_TEXT_LENGTH = envContract.appearanceMaxTextLength;

export const ENV_ALLOWED_KEYS = new Set<string>(envContract.allowedKeys);

export const ENV_APPEARANCE_KEYS = new Set<string>(envContract.appearanceKeys);

export const ENV_CSS_SUPPORTS_KEYS = new Set<string>(envContract.cssSupportsKeys);

export const ENV_LAYOUT_AUDIT_KEYS = new Set<string>(envContract.layoutAuditKeys);

export const MAX_LAYOUT_SCAN_ELEMENTS = 5000;

export const MAX_LAYOUT_ANCESTOR_DEPTH = 24;

export const MAX_LAYOUT_COMPUTED_STYLE_CALLS = 20000;
