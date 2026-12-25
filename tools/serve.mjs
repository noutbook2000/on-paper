// The site on http://localhost:5197, for working on it: npm start
import { serve } from './browser.mjs';

console.log(await serve({ port: 5197 }));
