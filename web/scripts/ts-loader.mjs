import { registerHooks } from "node:module";
// Lets Node resolve the extensionless "./file" imports used by Next.js.
registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c) });
