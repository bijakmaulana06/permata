import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssets from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Halaman statis dilayani dari berkas hasil build. Tidak ada halaman yang memakai ISR.
export default defineCloudflareConfig({ incrementalCache: staticAssets });
