// Import before constructing schemas on pages that forbid dynamic code.
import { z } from "zod";
z.config({ jitless: true });
